# Frameclear
Private, client-side WhatsApp video optimizer. The server only serves static application assets. All video conversion and splitting takes place locally in FFmpeg.wasm.

## Run in development
```sh
npm ci
npm run dev
```
## Deploy with Docker Compose
```sh
docker compose up -d --build
```
Open http://localhost:8088 on the server. In Cloudflare Tunnel, configure your chosen public hostname to point at http://YOUR_SERVER_IP:8088 (or http://frameclear:80 on a shared Docker network). HTTPS enables the native share API and service workers. Keep direct port 8088 restricted to the host or trusted LAN; if cloudflared runs on the host, bind the port to 127.0.0.1 instead. Consider Cloudflare Access for family-only use.

## Workflow
Choose a video, select 1080p or 720p, optionally split into 30-second parts, convert, download or share individual clips. Download All creates a ZIP. The 1080p preset matches the observed PureStatus x264 settings (medium, CRF 20, maxrate 3800k, bufsize 5700k, high profile level 4.0). 720p uses CRF 20 and 1500k maxrate. No video is sent to Cloudflare or the origin.

Segment boundaries align to forced keyframes near 30 seconds; sample-level timing may differ slightly. WhatsApp may still recompress videos. Keep the page foregrounded. Browser RAM varies; the app caps file size at 250 MB on mobile and 750 MB on desktop. Smaller inputs are advisable, especially on iOS. HDR10/PQ and HLG are detected from video metadata and automatically tone-mapped to BT.709 SDR using zscale and Mobius. Compatible Dolby Vision base layers can be processed; profile 5 is rejected. Untagged HDR and log footage require separate handling. First use downloads the self-hosted WASM engine; subsequent cache availability depends on the browser. Multithreading is used on compatible devices with cross-origin isolation; iOS defaults to single-thread.

The app uses @ffmpeg/ffmpeg and @ffmpeg/core/core-mt, which bundle FFmpeg and libx264; review their applicable redistribution license obligations before public distribution.
