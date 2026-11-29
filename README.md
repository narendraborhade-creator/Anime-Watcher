# ANIME WATCHER v2.0.0

A fresh Next.js 16 App Router interface for browsing anime and watching episodes with a **Sub / Dub** mode toggle, Watchlist persistence, and GitHub Pages static deployment powered by **AniList GraphQL** (with **Kitsu** & **Jikan v4** fallbacks).

**Live GitHub Pages:** [https://narendraborhade-creator.github.io/Anime-Watcher/](https://narendraborhade-creator.github.io/Anime-Watcher/)

## Features

- **Resilient Catalog API**: Uses AniList GraphQL as the primary fast data source (<1s) with automatic Kitsu REST and Jikan v4 fallbacks.
- **Fresh Dark Cinema UI**: Responsive Tailwind CSS v4 layout with a featured `#1 Trending Airing` spotlight, shimmer loading skeletons, and hover cards.
- **Sub & Dub Studio Player**: Toggle between `SUB · JP` and `DUB · EN` modes, filter episodes by number or title, track watched progress (`localStorage`), and navigate with Prev/Next episode controls.
- **Watchlist**: Save and manage favorite anime locally in `localStorage`.
- **Static Export Ready**: Configured with `output: "export"` and deployed to GitHub Pages (`gh-pages`).

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Optional Custom Stream Backend

Set `NEXT_PUBLIC_ANIME_STREAM_API_URL` at build time (e.g. in `.env.local`) to connect a self-hosted Sub/Dub stream provider (such as `@consumet/extensions` or `aniwatch-api`) exposing `/api/stream?malId=<id>&ep=<n>&mode=sub|dub`.
