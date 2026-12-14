"use client";

import Image from "next/image";
import { AnimeSummary } from "@/lib/jikan";
import { HudBrackets } from "@/components/HudPrimitives";

interface AnimeCardProps {
  anime: AnimeSummary;
  isBookmarked: boolean;
  onSelect: (anime: AnimeSummary) => void;
  onToggleBookmark: (anime: AnimeSummary) => void;
}

/**
 * Cyberpunk HUD catalog card displaying anime poster, audio/status telemetry,
 * targeting reticle hover state, and watchlist toggle.
 */
export function AnimeCard({
  anime,
  isBookmarked,
  onSelect,
  onToggleBookmark,
}: AnimeCardProps) {
  const poster =
    anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url;
  const statusLower = anime.status?.toLowerCase() ?? "";
  const isAiring =
    statusLower === "currently airing" ||
    statusLower === "releasing" ||
    statusLower === "current";
  const epDisplay =
    anime.episodes && anime.episodes > 0
      ? anime.episodes
      : anime.aired_episodes && anime.aired_episodes > 0
        ? anime.aired_episodes
        : anime.sub_count && anime.sub_count > 0
          ? anime.sub_count
          : null;

  return (
    <article className="group relative flex flex-col border border-cyan-500/25 bg-[#0a0e17]/90 transition-all duration-200 hover:-translate-y-1 hover:border-cyan-400/80 hover:shadow-[0_0_18px_rgba(5,217,232,0.22)]">
      {/* Subtle corner brackets that sharpen on hover */}
      <div className="pointer-events-none absolute inset-0 z-20 opacity-45 transition-opacity duration-200 group-hover:opacity-100">
        <HudBrackets size="sm" tone="cyan" />
      </div>

      <button
        type="button"
        onClick={() => onSelect(anime)}
        className="relative aspect-[2/3] w-full overflow-hidden bg-[#05070f] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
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
          <div className="flex h-full w-full items-center justify-center font-mono text-3xl text-cyan-500/40">
            ▶
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#05070f] via-[#05070f]/25 to-transparent opacity-90" />

        {/* Top Telemetry Badges */}
        <div className="absolute left-2 top-2 right-2 flex flex-wrap items-center gap-1 font-mono">
          <span className="border border-cyan-400/30 bg-[#05070f]/85 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-200 backdrop-blur">
            {anime.type || "TV"}
          </span>
          {anime.has_sub && (
            <span className="border border-cyan-400/50 bg-cyan-400/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300 backdrop-blur">
              SUB
            </span>
          )}
          {anime.has_dub && (
            <span className="border border-rose-500/50 bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-300 backdrop-blur">
              DUB
            </span>
          )}
          {anime.has_seasons && (
            <span className="border border-amber-300/50 bg-amber-300/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300 backdrop-blur">
              {anime.season_count && anime.season_count > 1
                ? `${anime.season_count} SEASONS`
                : "SEASONS"}
            </span>
          )}
          {isAiring && (
            <span className="ml-auto flex items-center gap-1 border border-emerald-400/45 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-300 backdrop-blur">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              LIVE
            </span>
          )}
        </div>

        {/* Bottom Visor Telemetry Bar */}
        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between border-t border-cyan-500/25 bg-[#05070f]/85 px-2 py-1 font-mono text-[11px] backdrop-blur">
          <span className="font-bold tabular-nums text-amber-300">
            ★ {anime.score ? anime.score.toFixed(1) : "N/A"}
          </span>
          <span className="tabular-nums text-cyan-200/80">
            {epDisplay ? `${epDisplay} EP` : "ONGOING"}
          </span>
        </div>

        {/* Hover Targeting Reticle */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <span className="hud-chamfer-sm flex h-12 w-12 items-center justify-center border border-cyan-300 bg-[#05070f]/85 text-sm text-cyan-300 shadow-[0_0_20px_rgba(5,217,232,0.5)]">
            ▶
          </span>
        </div>
      </button>

      <div className="flex flex-1 items-start justify-between gap-2 border-t border-cyan-500/20 bg-[#0a0e17] p-2.5">
        <button
          type="button"
          onClick={() => onSelect(anime)}
          className="line-clamp-2 text-left text-sm font-bold leading-snug tracking-wide text-[#e6f9ff] transition-colors hover:text-cyan-300"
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
          className={`hud-chamfer-sm shrink-0 border px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors ${
            isBookmarked
              ? "border-rose-500/60 bg-rose-500/20 text-rose-300"
              : "border-cyan-500/30 bg-[#05070f] text-cyan-200/75 hover:border-cyan-400 hover:text-cyan-200"
          }`}
        >
          {isBookmarked ? "SAVED" : "+ LIST"}
        </button>
      </div>
    </article>
  );
}
