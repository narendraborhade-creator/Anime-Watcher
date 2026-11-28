# ANIME WATCHER v2.0.0

A fresh Next.js 16 App Router interface for browsing anime and watching episodes with a **Sub / Dub** mode toggle, Watchlist persistence, and built-in Jikan v4 API routes.

## Features

- **Fresh Dark Cinema UI**: Responsive Tailwind CSS v4 layout with a featured `#1 Trending Airing` spotlight, shimmer loading skeletons, and hover cards.
- **Sub & Dub Studio Player**: Toggle between `SUB · JP` and `DUB · EN` modes, filter episodes by number or title, track watched progress (`localStorage`), and navigate with Prev/Next episode controls.
- **Watchlist**: Save and manage favorite anime locally in `localStorage`.
- **Built-in Next.js API Routes**:
  - `GET /api/anime?filter=airing|popular|upcoming|top&q=<query>&page=<n>` — Search and filter catalog via Jikan v4.
  - `GET /api/anime/[id]` — Fetch full anime details and episode list (with safe fallback list for upcoming/movie entries).
  - `GET /api/episodes/[id]/stream?ep=<n>&mode=sub|dub` — Resolves episode playback metadata and stream source (supports optional `ANIME_STREAM_API_URL` self-hosted streaming bridge, with built-in preview playback fallback).
  - `GET /api/health` — Service health check.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Optional Custom Stream Backend

Set `ANIME_STREAM_API_URL` in `.env.local` (or your Vercel project environment variables) to connect a self-hosted Sub/Dub stream provider (such as `@consumet/extensions` or `aniwatch-api`) exposing `/api/stream?malId=<id>&ep=<n>&mode=sub|dub`.
