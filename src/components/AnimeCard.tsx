"use client";

import Image from "next/image";
import { AnimeSummary } from "@/lib/jikan";

interface AnimeCardProps {
  anime: AnimeSummary;
  isBookmarked: boolean;
  onSelect: (anime: AnimeSummary) => void;
  onToggleBookmark: (anime: AnimeSummary) => void;
}

export function AnimeCard({
  anime,
  isBookmarked,
  onSelect,
  onToggleBookmark,
}: AnimeCardProps) {
  const poster =
    anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url;
  const isAiring = anime.status?.toLowerCase().includes("airing");

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-zinc-800/80 bg-zinc-900/70 transition-all duration-200 hover:-translate-y-1 hover:border-orange-500/60 hover:shadow-xl hover:shadow-orange-500/10">
      <button
        type="button"
        onClick={() => onSelect(anime)}
        className="relative aspect-[2/3] w-full overflow-hidden bg-zinc-900 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
      >
        {poster ? (
          <Image
            src={poster}
            alt={anime.title}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 200px"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-4xl text-zinc-700">
            ▶
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/20 to-transparent opacity-80" />

        <div className="absolute left-2.5 top-2.5 flex flex-wrap items-center gap-1">
          <span className="rounded-md bg-zinc-950/85 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-200 backdrop-blur">
            {anime.type || "TV"}
          </span>
          {anime.has_sub && (
            <span className="rounded-md bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 ring-1 ring-sky-500/40 backdrop-blur">
              SUB
            </span>
          )}
          {anime.has_dub && (
            <span className="rounded-md bg-orange-500/25 px-1.5 py-0.5 text-[10px] font-bold text-orange-300 ring-1 ring-orange-500/40 backdrop-blur">
              DUB
            </span>
          )}
          {isAiring && (
            <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-500/40 backdrop-blur">
              Airing
            </span>
          )}
        </div>

        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-xs">
          <span className="rounded-md bg-zinc-950/85 px-2 py-0.5 font-semibold text-amber-300 backdrop-blur">
            ★ {anime.score ? anime.score.toFixed(1) : "N/A"}
          </span>
          <span className="rounded-md bg-zinc-950/85 px-2 py-0.5 text-zinc-300 backdrop-blur">
            {anime.episodes ? `${anime.episodes} ep` : "Ongoing"}
          </span>
        </div>

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-500 text-white shadow-lg shadow-orange-500/40">
            ▶
          </span>
        </div>
      </button>

      <div className="flex flex-1 items-start justify-between gap-2 p-3">
        <button
          type="button"
          onClick={() => onSelect(anime)}
          className="line-clamp-2 text-left text-sm font-semibold text-zinc-100 transition-colors hover:text-orange-400"
        >
          {anime.title_english || anime.title}
        </button>

        <button
          type="button"
          onClick={() => onToggleBookmark(anime)}
          aria-label={
            isBookmarked ? "Remove from watchlist" : "Save to watchlist"
          }
          title={isBookmarked ? "In Watchlist" : "Add to Watchlist"}
          className={`shrink-0 rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
            isBookmarked
              ? "border-orange-500/50 bg-orange-500/15 text-orange-300"
              : "border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
          }`}
        >
          {isBookmarked ? "Saved" : "+ List"}
        </button>
      </div>
    </article>
  );
}
