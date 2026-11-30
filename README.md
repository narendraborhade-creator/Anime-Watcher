# ANIME // WATCHER

A Cyber-HUD Sub & Dub anime streaming and discovery deck built with **Next.js 16** (App Router, static export) and **Tailwind CSS v4**. Supports multi-server catalog search, authentic Sub/Dub switching, optical scene identification, OP/ED skip telemetry, and dual deployment to **GitHub Pages** and **Vercel**.

- **Live GitHub Pages:** [https://narendraborhade-creator.github.io/Anime-Watcher/](https://narendraborhade-creator.github.io/Anime-Watcher/)

## Features

- **Multi-Server Search (`All Servers`, `HiAnime (ani-cli)`, `AniList`, `Kitsu`, `Jikan`)**: Search across federated metadata and streaming providers simultaneously or target a specific upstream source.
- **Authentic Sub & Dub Switching**: Prioritizes HiAnime (`ani-cli` mesh) **`HD-1 (MegaPlay)`** for genuine English Dub streams alongside **ZokoStream**, **ZokoAnime**, and **HardSub** servers, plus `SUB` / `DUB` availability badges on catalog cards.
- **Cyber-HUD Stream Deck UI**: `Rajdhani` + `JetBrains Mono` typography, corner targeting brackets (`HudBrackets`), telemetry headers (`HudSectionLabel`), `#1 Trending Airing` spotlight, shimmer skeletons, and local `Watchlist` + watched episode tracking (`localStorage`).
- **public-apis Integrations**:
  - **Studio Ghibli** (`ghibliapi.vercel.app`) dedicated filter tab with automatic MAL ID resolution.
  - **Trace.moe** (`api.trace.moe`) optical frame scanner to identify anime, episode, and timestamp from a screenshot URL or uploaded image.
  - **AnimeChan** (`api.animechan.io`) live quote strip with one-click title search.
  - **AniSkip** (`api.aniskip.com`) Opening (`OP`) and Ending (`ED`) timestamp badges inside the player.
- **HLS + Embed Playback**: Uses `hls.js` for direct `.m3u8` streams (when `NEXT_PUBLIC_ANIME_STREAM_API_URL` is configured) and an interactive multi-server embed player for static hosting.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build & Deployment

```bash
npm run build
npm run typecheck
npm run lint
```

- **Vercel**: Configured via `vercel.json` (`outputDirectory: "out"`).
- **GitHub Pages**: Build with `NEXT_PUBLIC_BASE_PATH="/Anime-Watcher"` and deploy `out/` (with `.nojekyll`) to the `gh-pages` branch.

## Optional Custom Stream Backend

Set `NEXT_PUBLIC_ANIME_STREAM_API_URL` at build time (e.g. in `.env.local`) to connect a self-hosted Sub/Dub stream provider exposing `/api/stream?malId=<id>&ep=<n>&mode=sub|dub`.
