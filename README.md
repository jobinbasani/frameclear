# Frameclear
Private, client-side WhatsApp video optimizer. The server only serves static application assets. All video conversion and splitting takes place locally in FFmpeg.wasm.

## Run in development
```sh
npm ci
npm run dev
```
## Deploy with Docker Compose
The [GitHub Actions workflow](.github/workflows/publish-image.yml) builds and publishes `ghcr.io/jobinbasani/frameclear:latest` for Linux AMD64 and ARM64 on pushes to `main` (or a manual run on `main`). Each build also has an immutable-by-convention `sha-<full commit SHA>` tag that can be used to pin a deployment.

After the first successful workflow run, deploy or update the image:
```sh
docker compose pull
docker compose up -d
```
GHCR packages are private by default. For a private package, authenticate on the server first with `docker login ghcr.io -u jobinbasani` and use a classic personal access token with `read:packages` as the password. Public packages can be pulled without login; review the bundled software's redistribution requirements before making the package public.

To build and test locally instead of pulling from GHCR:
```sh
docker build -t frameclear:local .
docker run --rm -p 8088:80 frameclear:local
```
Open http://localhost:8088 on the server. In Cloudflare Tunnel, configure your chosen public hostname to point at http://YOUR_SERVER_IP:8088 (or http://frameclear:80 on a shared Docker network). HTTPS enables the native share API and service workers. Keep direct port 8088 restricted to the host or trusted LAN; if cloudflared runs on the host, bind the port to 127.0.0.1 instead. Consider Cloudflare Access for family-only use. The web manifest requests credentials so it can load behind Access. Keep Rocket Loader and any other unnecessary script injection disabled for the Frameclear hostname; the app deliberately blocks inline scripts with its Content Security Policy.

## Workflow
Choose a video, select 1080p or 720p, optionally split into 30-second parts, convert, download or share individual clips. Download All creates a ZIP. The 1080p preset matches the observed PureStatus x264 settings (medium, CRF 20, maxrate 3800k, bufsize 5700k, high profile level 4.0). 720p uses CRF 20 and 1500k maxrate. No video is sent to Cloudflare or the origin.

Segment boundaries align to forced keyframes near 30 seconds; sample-level timing may differ slightly. WhatsApp may still recompress videos. Keep the page foregrounded. Browser RAM varies; the app caps file size at 250 MB on mobile and 750 MB on desktop. Smaller inputs are advisable, especially on iOS. HDR10/PQ and HLG are detected from video metadata and automatically tone-mapped to BT.709 SDR using zscale and Mobius. Compatible Dolby Vision base layers can be processed; profile 5 is rejected. Untagged HDR and log footage require separate handling. First use downloads the self-hosted WASM engine; subsequent cache availability depends on the browser. Multithreading is used on compatible devices with cross-origin isolation; iOS defaults to single-thread.

The app uses @ffmpeg/ffmpeg and @ffmpeg/core/core-mt, which bundle FFmpeg and libx264; review their applicable redistribution license obligations before public distribution.
