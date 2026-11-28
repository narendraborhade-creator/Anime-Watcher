"use client";

import { useMemo, useRef, useState } from "react";
import {
  AnimeSummary,
  AudioMode,
  EpisodeItem,
  StreamSourceResponse,
} from "@/lib/jikan";

interface PlayerStudioProps {
  anime: AnimeSummary;
  episodes: EpisodeItem[];
  loadingEpisodes: boolean;
  usingFallbackEpisodes: boolean;
  selectedEpisode: EpisodeItem | null;
  audioMode: AudioMode;
  streamSource: StreamSourceResponse | null;
  loadingStream: boolean;
  watchedEpisodes: number[];
  isBookmarked: boolean;
  onClose: () => void;
  onSelectEpisode: (ep: EpisodeItem) => void;
  onChangeAudioMode: (mode: AudioMode) => void;
  onToggleBookmark: (anime: AnimeSummary) => void;
}

export function PlayerStudio({
  anime,
  episodes,
  loadingEpisodes,
  usingFallbackEpisodes,
  selectedEpisode,
  audioMode,
  streamSource,
  loadingStream,
  watchedEpisodes,
  isBookmarked,
  onClose,
  onSelectEpisode,
  onChangeAudioMode,
  onToggleBookmark,
}: PlayerStudioProps) {
  const [episodeFilter, setEpisodeFilter] = useState("");
  const [viewTab, setViewTab] = useState<"episode" | "trailer">("episode");
  const videoRef = useRef<HTMLVideoElement>(null);

  const filteredEpisodes = useMemo(() => {
    const q = episodeFilter.trim().toLowerCase();
    if (!q) return episodes;
    return episodes.filter(
      (ep) =>
        String(ep.mal_id).includes(q) ||
        (ep.title ?? "").toLowerCase().includes(q) ||
        (ep.title_romanji ?? "").toLowerCase().includes(q)
    );
  }, [episodes, episodeFilter]);

  const currentIndex = selectedEpisode
    ? episodes.findIndex((e) => e.mal_id === selectedEpisode.mal_id)
    : -1;
  const prevEpisode = currentIndex > 0 ? episodes[currentIndex - 1] : null;
  const nextEpisode =
    currentIndex >= 0 && currentIndex < episodes.length - 1
      ? episodes[currentIndex + 1]
      : null;

  return (
    <section
      id="watch-studio"
      className="mx-auto max-w-7xl px-4 pb-8 pt-6 sm:px-6 lg:px-8"
    >
      <div className="overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/60 shadow-2xl shadow-black/60 backdrop-blur">
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-950/70 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800"
            >
              ← Back to Browse
            </button>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-400">
                Now Watching
              </p>
              <h2 className="line-clamp-1 text-sm font-bold text-white sm:text-base">
                {anime.title_english || anime.title}
                {selectedEpisode
                  ? ` — Ep ${selectedEpisode.mal_id}${selectedEpisode.title ? `: ${selectedEpisode.title}` : ""}`
                  : ""}
              </h2>
            </div>
          </div>

          {/* Sub / Dub Switcher + Trailer + Watchlist */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-xl border border-zinc-800 bg-zinc-950 p-1"
              role="group"
              aria-label="Audio Mode"
            >
              {(["sub", "dub"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeAudioMode(mode)}
                  className={`rounded-lg px-3 py-1 text-xs font-bold uppercase tracking-wide transition ${
                    audioMode === mode
                      ? "bg-orange-500 text-white shadow shadow-orange-500/30"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {mode === "sub" ? "SUB · JP" : "DUB · EN"}
                </button>
              ))}
            </div>

            {anime.trailer?.embed_url && (
              <button
                type="button"
                onClick={() =>
                  setViewTab((t) => (t === "episode" ? "trailer" : "episode"))
                }
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  viewTab === "trailer"
                    ? "border-orange-500/60 bg-orange-500/15 text-orange-300"
                    : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                {viewTab === "trailer" ? "Episode Player" : "Official Trailer"}
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleBookmark(anime)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                isBookmarked
                  ? "border-orange-500/50 bg-orange-500/15 text-orange-300"
                  : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700"
              }`}
            >
              {isBookmarked ? "✓ In Watchlist" : "+ Watchlist"}
            </button>
          </div>
        </div>

        {/* Main Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Video Player + Metadata */}
          <div className="flex flex-col border-b border-zinc-800 lg:col-span-8 lg:border-b-0 lg:border-r">
            <div className="relative aspect-video w-full bg-black">
              {viewTab === "trailer" && anime.trailer?.embed_url ? (
                <iframe
                  src={anime.trailer.embed_url}
                  title={`${anime.title} Trailer`}
                  className="h-full w-full"
                  allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              ) : loadingStream ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-zinc-400">
                  <div className="h-9 w-9 animate-spin rounded-full border-2 border-zinc-700 border-t-orange-500" />
                  <p className="text-sm">
                    Resolving {audioMode.toUpperCase()} episode stream...
                  </p>
                </div>
              ) : streamSource && selectedEpisode ? (
                <video
                  key={`${streamSource.animeId}-${streamSource.episode}-${streamSource.mode}`}
                  ref={videoRef}
                  src={streamSource.streamUrl}
                  controls
                  playsInline
                  className="h-full w-full"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-zinc-400">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-500/15 text-2xl text-orange-400 ring-1 ring-orange-500/30">
                    ▶
                  </span>
                  <p className="text-sm font-medium text-zinc-200">
                    Select an episode from the list to start watching
                  </p>
                  <p className="text-xs text-zinc-500">
                    Switch between SUB and DUB anytime using the toggle above.
                  </p>
                </div>
              )}
            </div>

            {/* Stream Status & Episode Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-950/60 px-5 py-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded-full px-2.5 py-0.5 font-semibold ${
                    streamSource?.provider === "custom-stream-api"
                      ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                      : "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
                  }`}
                >
                  {streamSource?.provider === "custom-stream-api"
                    ? "Custom Stream API"
                    : "Preview Player"}
                </span>
                <span className="text-zinc-400">
                  {streamSource
                    ? streamSource.subtitleLabel
                    : `Audio preference: ${audioMode.toUpperCase()}`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!prevEpisode}
                  onClick={() => prevEpisode && onSelectEpisode(prevEpisode)}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ← Prev Ep
                </button>
                <button
                  type="button"
                  disabled={!nextEpisode}
                  onClick={() => nextEpisode && onSelectEpisode(nextEpisode)}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next Ep →
                </button>
              </div>
            </div>

            {streamSource?.message && (
              <div className="border-t border-zinc-800/70 bg-zinc-950/40 px-5 py-2 text-xs text-zinc-400">
                {streamSource.message}
              </div>
            )}

            {/* Series Info */}
            <div className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {anime.score && (
                  <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-300">
                    ★ {anime.score.toFixed(1)}
                  </span>
                )}
                {anime.year && (
                  <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-zinc-300">
                    {anime.year}
                  </span>
                )}
                {anime.status && (
                  <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-zinc-300">
                    {anime.status}
                  </span>
                )}
                {anime.studios?.slice(0, 2).map((studio) => (
                  <span
                    key={studio.mal_id}
                    className="rounded-md bg-zinc-800 px-2 py-0.5 text-zinc-300"
                  >
                    {studio.name}
                  </span>
                ))}
                {anime.genres?.slice(0, 4).map((genre) => (
                  <span
                    key={genre.mal_id}
                    className="rounded-md border border-zinc-800 px-2 py-0.5 text-zinc-400"
                  >
                    {genre.name}
                  </span>
                ))}
              </div>

              {anime.synopsis && (
                <p className="line-clamp-4 text-sm leading-relaxed text-zinc-300">
                  {anime.synopsis}
                </p>
              )}
            </div>
          </div>

          {/* Right: Episode Selector */}
          <aside className="flex max-h-[620px] flex-col lg:col-span-4">
            <div className="border-b border-zinc-800 bg-zinc-950/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">
                  Episodes ({episodes.length})
                </h3>
                {usingFallbackEpisodes && (
                  <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-400">
                    Generated list
                  </span>
                )}
              </div>
              <input
                type="search"
                value={episodeFilter}
                onChange={(e) => setEpisodeFilter(e.target.value)}
                placeholder="Filter episodes by number or title..."
                className="mt-3 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div className="flex-1 divide-y divide-zinc-800/70 overflow-y-auto">
              {loadingEpisodes ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-xs text-zinc-400">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-700 border-t-orange-500" />
                  Loading episode catalog...
                </div>
              ) : filteredEpisodes.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  No matching episodes found.
                </div>
              ) : (
                filteredEpisodes.map((ep) => {
                  const isActive = selectedEpisode?.mal_id === ep.mal_id;
                  const isWatched = watchedEpisodes.includes(ep.mal_id);
                  return (
                    <button
                      key={ep.mal_id}
                      type="button"
                      onClick={() => {
                        setViewTab("episode");
                        onSelectEpisode(ep);
                      }}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition ${
                        isActive
                          ? "border-l-2 border-orange-500 bg-orange-500/15"
                          : "hover:bg-zinc-800/50"
                      }`}
                    >
                      <span
                        className={`flex h-8 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                          isActive
                            ? "bg-orange-500 text-white"
                            : isWatched
                              ? "bg-zinc-800 text-emerald-400"
                              : "bg-zinc-800/90 text-zinc-300"
                        }`}
                      >
                        {ep.mal_id}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-zinc-100">
                          {ep.title || ep.title_romanji || `Episode ${ep.mal_id}`}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-500">
                          <span>{audioMode.toUpperCase()}</span>
                          {ep.filler && (
                            <span className="rounded bg-amber-500/15 px-1.5 text-amber-300">
                              Filler
                            </span>
                          )}
                          {ep.recap && (
                            <span className="rounded bg-zinc-800 px-1.5 text-zinc-400">
                              Recap
                            </span>
                          )}
                          {isWatched && !isActive && (
                            <span className="text-emerald-400">Watched</span>
                          )}
                        </div>
                      </div>
                      <span className="text-xs text-zinc-500">▶</span>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
