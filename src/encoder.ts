import { FFmpeg } from "@ffmpeg/ffmpeg";

export type Quality = "1080" | "720";
export type Clip = {name: string; bytes: Uint8Array<ArrayBuffer>; file: File; url: string};
export type HDRTransfer = "smpte2084" | "arib-std-b67";
type VideoColor = {
  color_transfer?: string;
  color_primaries?: string;
  color_space?: string;
  color_range?: string;
  side_data_list?: Array<{dv_profile?: number}>;
};
export type EncodeOptions = {
  quality: Quality;
  split: boolean;
  onStage: (stage: "loading" | "encoding" | "preparing") => void;
  onProgress: (progress: number) => void;
  onHDR: (transfer: HDRTransfer | null) => void;
};

export function detectHDR(color: VideoColor): HDRTransfer | null {
  const transfer = color.color_transfer;
  return transfer === "smpte2084" || transfer === "arib-std-b67" ? transfer : null;
}

export function encodingArgs(input: string, quality: Quality, split: boolean, color: VideoColor = {}): string[] {
  const high = quality === "1080";
  const short = high ? 1080 : 720;
  const long = high ? 1920 : 1280;
  const scale = `scale=w='if(gte(iw,ih),min(iw,${long}),min(iw,${short}))':h='if(gte(iw,ih),min(ih,${short}),min(ih,${long}))':force_original_aspect_ratio=decrease:force_divisible_by=2`;
  const hdr = detectHDR(color);
  // Reduce dimensions first to limit the cost of floating-point tone mapping.
  // Only infer BT.2020 primaries/matrix when HDR metadata omits them.
  const missing = (value?: string) => !value || value === "unknown" || value === "unspecified";
  const hdrFilter = hdr ? [
    "zscale=transfer=linear:npl=100" +
      (missing(color.color_primaries) ? ":primariesin=bt2020" : "") +
      (missing(color.color_space) ? ":matrixin=2020_ncl" : "") +
      (missing(color.color_range) ? ":rangein=limited" : ""),
    "format=gbrpf32le",
    "zscale=primaries=bt709",
    "tonemap=tonemap=mobius:desat=2",
    "zscale=transfer=bt709:matrix=bt709:range=limited",
    "format=yuv420p",
  ].join(",") : null;
  return [
    "-i", input, "-map", "0:V:0", "-map", "0:a:0?",
    "-vf", hdrFilter ? scale + "," + hdrFilter : scale, "-c:v", "libx264", "-preset", high ? "medium" : "slow",
    "-crf", "20", ...(high ? ["-profile:v", "high", "-level:v", "4.0"] : []),
    "-maxrate", high ? "3800k" : "1500k", "-bufsize", high ? "5700k" : "3000k",
    "-fpsmax", "30", "-fps_mode", "cfr", "-pix_fmt", "yuv420p",
    ...(hdr ? ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"] : []),
    "-c:a", "aac", "-b:a", high ? "128k" : "96k", "-ar", "44100", "-ac", "2",
    "-map_metadata", "-1", "-map_chapters", "-1",
    ...(split ? [
      "-force_key_frames", "expr:gte(t,n_forced*30)",
      "-f", "segment", "-segment_time", "30", "-segment_time_delta", "0.05",
      "-reset_timestamps", "1", "-segment_format", "mp4",
      "-segment_format_options", "movflags=+faststart", "clip-%03d.mp4",
    ] : ["-movflags", "+faststart", "clip-000.mp4"]),
  ];
}

function isAppleTouch(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function shouldUseMulti(): boolean {
  const memory = (navigator as Navigator & {deviceMemory?: number}).deviceMemory;
  return crossOriginIsolated && typeof SharedArrayBuffer !== "undefined" &&
    !isAppleTouch() && navigator.hardwareConcurrency >= 6 && (memory ?? 8) >= 4;
}

export class LocalEncoder {
  private ffmpeg: FFmpeg | null = null;
  private cancelled = false;
  async encode(file: File, opts: EncodeOptions): Promise<Clip[]> {
    this.cancelled = false;
    const ensureActive = () => { if (this.cancelled) throw new Error("Conversion cancelled."); };
    const makeURL = (name: string) => new URL(name, location.origin).href;
    let engine = new FFmpeg();
    this.ffmpeg = engine;
    opts.onStage("loading");
    const load = async (multi: boolean) => {
      const root = multi ? "/ffmpeg/multi/" : "/ffmpeg/single/";
      await engine.load({
        coreURL: makeURL(root + "ffmpeg-core.js"),
        wasmURL: makeURL(root + "ffmpeg-core.wasm"),
        ...(multi ? {workerURL: makeURL(root + "ffmpeg-core.worker.js")} : {}),
      });
    };
    const results: Clip[] = [];
    try {
      if (shouldUseMulti()) {
        try { await load(true); } catch (error) {
          ensureActive();
          engine.terminate();
          engine = new FFmpeg();
          this.ffmpeg = engine;
          await load(false);
        }
      } else await load(false);
      ensureActive();
      const extension = file.name.match(/\.[a-zA-Z0-9]{1,8}$/)?.[0] || ".mp4";
      const input = "source" + extension;
      const logs: string[] = [];
      engine.on("log", ({message}) => { logs.push(message); if (logs.length > 35) logs.shift(); });
      engine.on("progress", ({progress}) => {
        if (Number.isFinite(progress)) opts.onProgress(Math.max(0, Math.min(0.99, progress)));
      });
      await engine.writeFile(input, new Uint8Array(await file.arrayBuffer()));
      ensureActive();
      // Probe the actual video stream in the local WASM filesystem.
      const probe = await engine.ffprobe(["-v", "error", "-select_streams", "V:0", "-show_streams", "-of", "json", input, "-o", "probe.json"]);
      ensureActive();
      // Some 0.12.x WASM cores report a nonzero return code even after
      // writing valid ffprobe JSON. Validate the data rather than the code.
      let color: VideoColor | undefined;
      try {
        const probeText = await engine.readFile("probe.json", "utf8");
        const probeData = JSON.parse(typeof probeText === "string" ? probeText : new TextDecoder().decode(probeText)) as {streams?: VideoColor[]};
        color = probeData.streams?.[0];
        await engine.deleteFile("probe.json");
      } catch {
        throw new Error("Could not inspect the video's color format. Try a different file. (Probe " + probe + ")");
      }
      if (!color) throw new Error("No video stream found.");
      if (color.side_data_list?.some(data => data.dv_profile === 5)) {
        throw new Error("This Dolby Vision profile requires a dedicated converter. Try exporting the video as HDR10, HLG or SDR first.");
      }
      opts.onHDR(detectHDR(color));
      opts.onStage("encoding");
      const exit = await engine.exec(encodingArgs(input, opts.quality, opts.split, color));
      ensureActive();
      if (exit !== 0) throw new Error("FFmpeg could not convert this video. Try a shorter clip or 720p. " + (logs.filter(l => /error|invalid|failed/i.test(l)).slice(-1)[0] || ""));
      opts.onStage("preparing");
      const entries = (await engine.listDir("/")).filter(x => /^clip-\d+\.mp4$/.test(x.name)).sort((a,b) => a.name.localeCompare(b.name));
      if (!entries.length) throw new Error("No output video was created.");
      const stem = file.name.replace(/\.[^.]+$/, "") || "video";
      for (const [index, entry] of entries.entries()) {
        ensureActive();
        const data = await engine.readFile(entry.name);
        if (typeof data === "string") throw new Error("Unexpected output format.");
        const bytes = new Uint8Array(data);
        const name = opts.split ? `${stem}_status_${String(index + 1).padStart(2, "0")}.mp4` : `${stem}_whatsapp_${opts.quality}p.mp4`;
        const output = new File([bytes], name, { type: "video/mp4" });
        results.push({name, bytes, file: output, url: URL.createObjectURL(output)});
        await engine.deleteFile(entry.name);
      }
      opts.onProgress(1);
      return results;
    } catch (error) {
      for (const result of results) URL.revokeObjectURL(result.url);
      throw error;
    } finally {
      engine.terminate();
      if (this.ffmpeg === engine) this.ffmpeg = null;
    }
  }
  cancel() {
    this.cancelled = true;
    this.ffmpeg?.terminate();
    this.ffmpeg = null;
  }
}
