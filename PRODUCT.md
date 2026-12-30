# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React and TypeScript with Vite; FFmpeg.wasm, static Nginx Docker hosting behind a Cloudflare Tunnel. Installable mobile-first PWA.

## Users

The owner and family, on Android, iPhone, and desktop, preparing personal videos for WhatsApp Status.

## Product Purpose

Choose an existing video, compress it using observed PureStatus-style parameters, optionally split it into 30-second clips, then preview, download or share the results. No media uploads or third-party video processing.

## Operating Context

The home server serves application code and WASM binaries; media is processed exclusively in browser memory. Target mobile browsers and a local server exposed through the owner's existing Cloudflare Tunnel.

## Capabilities and Constraints

- 1080p default and 720p smaller-file preset, matching the existing shell script. Preserve aspect ratio and avoid upscaling; cap frame rate at 30 FPS.
- Optional 30-second status splitting, disabled by default; never discard the remainder.
- Preview input and outputs; individual downloads and native file sharing where supported, plus Download All for split clips.
- No accounts, analytics, uploads or processing API. Show clear loading, progress, cancel, error and success states.
- Automatically tone-map tagged HDR10/PQ and HLG footage to BT.709 SDR. Preserve SDR without tone mapping; unsupported Dolby Vision and log footage require compatible input.
- Browser memory, codec and sharing support vary; no claim that WhatsApp will avoid recompression.
- Elegant, modern, polished and very simple; responsive and touch friendly.

## Product Principles

- Privacy through local processing.
- The primary task is always clear.
- Simple defaults, optional control.
- No hidden loss of video duration.
