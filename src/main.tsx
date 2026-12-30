import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowDownToLine, ArrowRight, Check, ChevronDown, CircleAlert, Film, FolderOpen, LockKeyhole, Plus, Scissors, Share2, Video, X } from "lucide-react";
import { zipSync } from "fflate";
import { LocalEncoder, type Clip, type Quality, type HDRTransfer } from "./encoder";
import "./styles.css";

type Stage = "idle" | "loading" | "encoding" | "preparing" | "done";
const formatSize = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
const formatTime = (seconds: number) => !Number.isFinite(seconds) ? "—" : `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
function canShare(file: File) {
  try { return typeof navigator.share === "function" && navigator.canShare?.({files: [file]}) === true; }
  catch { return false; }
}

function App() {
  const [source, setSource] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [details, setDetails] = useState<{duration: number; width: number; height: number} | null>(null);
  const [quality, setQuality] = useState<Quality>("1080");
  const [split, setSplit] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const [clips, setClips] = useState<Clip[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [hdr, setHDR] = useState<HDRTransfer | null>(null);
  const [dragging, setDragging] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const encoderRef = useRef<LocalEncoder | null>(null);
  const outputRef = useRef<HTMLElement>(null);
  const running = stage === "loading" || stage === "encoding" || stage === "preparing";
  const jobRef = useRef(0);

  useEffect(() => {
    if (!source) return;
    const url = URL.createObjectURL(source);
    setSourceUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [source]);
  useEffect(() => () => { clips.forEach(c => URL.revokeObjectURL(c.url)); }, [clips]);
  useEffect(() => () => encoderRef.current?.cancel(), []);

  function resetOutputs() {
    setClips([]); setStage("idle"); setProgress(0); setError(""); setNotice(""); setHDR(null);
  }
  function selectFile(file?: File) {
    if (!file || running) return;
    if (!file.type.startsWith("video/") && !/\.(mp4|mov|m4v|webm|mkv|avi|3gp|mts|m2ts)$/i.test(file.name)) {
      setError("Choose a video file such as MP4, MOV or WebM."); return;
    }
    if (!file.size) { setError("This file is empty. Select another video."); return; }
    const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const limit = (mobile ? 250 : 750) * 1024 * 1024;
    if (file.size > limit) { setError(`This video exceeds the ${mobile ? 250 : 750} MB browser safety limit. Trim it first to avoid running out of memory.`); return; }
    resetOutputs(); setDetails(null); setSource(file);
  }
  function removeFile() {
    if (running) return;
    resetOutputs(); setSource(null); setSourceUrl(""); setDetails(null);
    if (fileInput.current) fileInput.current.value = "";
  }
  async function convert() {
    if (!source || running) return;
    resetOutputs();
    const job = ++jobRef.current;
    const encoder = new LocalEncoder();
    encoderRef.current = encoder;
    setStage("loading");
    try {
      const results = await encoder.encode(source, {
        quality, split,
        onStage: next => { if (job === jobRef.current) setStage(next); },
        onProgress: p => { if (job === jobRef.current) setProgress(p); },
        onHDR: transfer => { if (job === jobRef.current) setHDR(transfer); },
      });
      if (job !== jobRef.current) { results.forEach(c => URL.revokeObjectURL(c.url)); return; }
      setClips(results); setStage("done");
      if (window.innerWidth < 760) requestAnimationFrame(() => outputRef.current?.scrollIntoView({behavior: "smooth", block: "start"}));
    } catch (e) {
      if (job !== jobRef.current) return;
      setStage("idle");
      setError(e instanceof Error ? e.message : "Conversion failed. Try a shorter video.");
    } finally {
      if (job === jobRef.current) encoderRef.current = null;
    }
  }
  function cancel() {
    ++jobRef.current;
    encoderRef.current?.cancel(); encoderRef.current = null;
    setStage("idle"); setProgress(0); setNotice("Conversion cancelled.");
  }
  async function shareClip(clip: Clip) {
    setNotice("");
    if (!canShare(clip.file)) { download(clip.file, clip.name); setNotice("File sharing isn't available here. The clip was downloaded instead."); return; }
    try { await navigator.share({files: [clip.file]}); }
    catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) setNotice("Sharing failed. You can download the video instead."); }
  }
  async function downloadAll() {
    if (clips.length === 1) { download(clips[0].file, clips[0].name); return; }
    setZipBusy(true);
    try {
      // MP4 is already compressed. Store the files in a ZIP without re-compressing.
      await new Promise(resolve => setTimeout(resolve, 0));
      const data = zipSync(Object.fromEntries(clips.map(c => [c.name, c.bytes])), {level: 0});
      download(new Blob([new Uint8Array(data)], {type: "application/zip"}), "frameclear-status-clips.zip");
    } catch { setNotice("Couldn't create the ZIP. Download each clip individually."); }
    finally { setZipBusy(false); }
  }
  const total = clips.reduce((sum, c) => sum + c.file.size, 0);
  const expectedClips = details ? Math.max(1, Math.ceil(details.duration / 30)) : null;
  const stageMessage = stage === "loading" ? "Loading video engine…" : stage === "preparing" ? "Preparing your clips…" : hdr ? "Converting HDR to SDR…" : "Converting your video…";

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><Film size={21} strokeWidth={2}/></span><span>Frameclear<span className="brand-dot">.</span></span></div>
        <div className="local-pill"><LockKeyhole size={14} strokeWidth={2.1}/><span>On-device processing</span></div>
      </header>
      <main className="main">
        <div className="intro"><h1>Prepare a video</h1><p>Share smarter. Keep the quality.</p></div>
        <div className="workspace">
          <section className="setup" aria-label="Video and conversion settings">
            <div className="section-head"><h2>Your video</h2>{source && <button className="text-button" onClick={removeFile} disabled={running}>Remove</button>}</div>
            <input type="file" accept="video/*,.mkv,.avi,.mts,.m2ts" ref={fileInput} className="visually-hidden" aria-label="Choose a video" onChange={e => { selectFile(e.target.files?.[0]); e.target.value = ""; }} disabled={running}/>
            {!source ? <button className={`drop-zone ${dragging ? "dragging" : ""}`} onClick={() => fileInput.current?.click()} onDragOver={e => {e.preventDefault();setDragging(true);}} onDragLeave={() => setDragging(false)} onDrop={e => {e.preventDefault();setDragging(false);selectFile(e.dataTransfer.files[0]);}}>
              <span className="picker-icon"><Video size={27} strokeWidth={1.65}/><span className="picker-plus"><Plus size={12} strokeWidth={3}/></span></span>
              <span className="drop-title">Choose a video</span>
              <span className="drop-copy">Tap to browse or drop a file here</span>
              <span className="file-types">MP4, MOV, WebM and more</span>
            </button> : <div className="source">
              <div className="source-preview"><video key={sourceUrl} src={sourceUrl} controls playsInline preload="metadata" onLoadedMetadata={e => {const v=e.currentTarget;setDetails({duration:v.duration,width:v.videoWidth,height:v.videoHeight});}} onError={() => setNotice("Preview unavailable for this format. You can still try converting it.")}/></div>
              <div className="source-info"><div className="source-names"><strong title={source.name}>{source.name}</strong><small>{formatSize(source.size)}{details && <> · {formatTime(details.duration)} · {details.width} × {details.height}</>}</small></div><button className="icon-button" aria-label="Choose another video" title="Choose another video" disabled={running} onClick={() => fileInput.current?.click()}><FolderOpen size={19}/></button></div>
            </div>}
            <div className="settings">
              <div className="section-head"><h2>Quality</h2></div>
              <div className="quality-options" role="group" aria-label="Video quality">
                {(["1080","720"] as const).map((q) => <button key={q} disabled={running} className={`quality-option ${quality === q ? "selected" : ""}`} aria-pressed={quality === q} onClick={() => {if (quality !== q) {setQuality(q);resetOutputs();}}}>
                  <span className="quality-title">{q}p {quality === q && <span className="selection-check"><Check size={13} strokeWidth={2.6}/></span>}</span>
                  <span>{q === "1080" ? "Best detail" : "Smaller file"}</span>
                </button>)}
              </div>
              <label className="split-row">
                <span className="split-icon"><Scissors size={21} strokeWidth={1.8}/></span>
                <span className="split-description"><strong>Split into 30-second clips</strong><small>{split && expectedClips !== null ? `About ${expectedClips} ${expectedClips === 1 ? "clip" : "clips"}` : "Ready for sequential Status posts"}</small></span>
                <span className="switch"><input type="checkbox" checked={split} disabled={running} onChange={e => {setSplit(e.target.checked);resetOutputs();}} aria-label="Split into 30-second clips"/><span className="switch-track"/></span>
              </label>
              {source && details && details.duration > 30 && !split && <p className="helper">Your video is longer than 30 seconds. Turn on splitting if you want shorter clips.</p>}
              {error && <div className="message error" role="alert"><CircleAlert size={19}/><span>{error}</span></div>}
              <button className="primary" disabled={!source || running} onClick={convert}>{running ? "Converting…" : "Convert video"}<ArrowRight size={19}/></button>
              <div className="private-note"><LockKeyhole size={13}/> Your original video never leaves this device.</div>
            </div>
          </section>
          <section className="output" ref={outputRef} aria-label="Converted videos">
            <div className="section-head output-heading"><div><h2>{clips.length ? "Ready to share" : "Your output"}</h2>{clips.length > 0 && <p>{clips.length} {clips.length === 1 ? "video" : "clips"} · {formatSize(total)}</p>}</div>{clips.length > 1 && <button className="secondary zip-button" disabled={zipBusy} onClick={downloadAll}><ArrowDownToLine size={16}/>{zipBusy ? "Preparing…" : "Download all"}</button>}</div>
            {running ? <div className="output-empty processing" aria-live="polite">
              <div className="processing-icon"><Film size={31} strokeWidth={1.7}/></div><h3>{stageMessage}</h3>
              <p>{stage === "loading" ? "The first conversion may take a moment while the engine downloads." : "Keep this screen open until your video is ready."}</p>
              <div className="progress-wrap"><div className={`progress-track ${stage === "loading" ? "indeterminate" : ""}`} role="progressbar" aria-label="Conversion progress" aria-valuenow={stage === "loading" ? undefined : Math.round(progress * 100)}><div style={{width: stage === "loading" ? undefined : `${progress * 100}%`}}/></div><span>{stage === "loading" ? "Loading" : `${Math.round(progress * 100)}%`}</span></div>
              <button className="text-button" onClick={cancel}><X size={16}/> Cancel conversion</button>
            </div> : clips.length ? <>
              <div className="result-summary"><Check size={17}/><span>{hdr ? "HDR converted to SDR" : "Conversion complete"}</span>{source && <span className="size-change">{formatSize(source.size)} → {formatSize(total)}</span>}</div>
              <div className="results">{clips.map((clip,i) => <ClipCard key={clip.url} clip={clip} index={i} total={clips.length} share={shareClip}/>)}</div>
              <p className="share-note">For best results, send to yourself in WhatsApp HD and forward to Status without editing. WhatsApp may still compress videos.</p>
            </> : <div className="output-empty">
              <div className="empty-icon"><Film size={32} strokeWidth={1.5}/></div>
              <h3>Your converted video will appear here</h3>
              <p>{source ? "Convert your video to preview, share or download it." : "Choose a video to start."}</p>
            </div>}
            {notice && <div className="message notice" role="status"><span>{notice}</span><button className="icon-button" aria-label="Dismiss message" onClick={() => setNotice("")}><X size={16}/></button></div>}
          </section>
        </div>
        <footer className="footer"><span>Private by design.</span><details><summary>How it works <ChevronDown size={14}/></summary><p>Frameclear encodes video using FFmpeg in your browser. The server delivers application files only; video content is not uploaded. Conversion uses your device’s CPU and memory. Keep the browser open, particularly on iPhone. Compatible HDR10 and HLG videos are automatically tone-mapped to SDR; regular SDR video is left unchanged.</p></details></footer>
      </main>
    </div>
  );
}
function ClipCard({clip,index,total,share}: {clip: Clip; index: number; total: number; share: (clip: Clip) => void}) {
  const [duration,setDuration] = useState<number | null>(null);
  return <article className="clip">
    <video src={clip.url} controls playsInline preload="metadata" aria-label={`Preview ${total > 1 ? "clip " + (index + 1) : "converted video"}`} onLoadedMetadata={e => setDuration(e.currentTarget.duration)}/>
    <div className="clip-info"><div><strong>{total > 1 ? `Clip ${String(index+1).padStart(2,"0")}` : "Converted video"}</strong><small>{duration !== null ? `${formatTime(duration)} · ` : ""}{formatSize(clip.file.size)}</small></div><div className="clip-actions"><button className="secondary" onClick={() => download(clip.file,clip.name)}><ArrowDownToLine size={17}/><span>Download</span></button><button className="share-button" onClick={() => share(clip)}><Share2 size={17}/><span>Share</span></button></div></div>
  </article>;
}
createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
