"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Hls from "hls.js";
import { HudBrackets } from "@/components/HudPrimitives";
import {
  AnimeSeasonItem,
  AnimeSummary,
  AudioMode,
  EpisodeItem,
  StreamServer,
  StreamSourceResponse,
} from "@/lib/jikan";
import { EpisodeSkipTimes, fetchEpisodeSkipTimes } from "@/lib/publicApis";

function formatClock(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface PlayerStudioProps {
  anime: AnimeSummary;
  seasons: AnimeSeasonItem[];
  loadingSeasons: boolean;
  episodes: EpisodeItem[];
  loadingEpisodes: boolean;
  usingFallbackEpisodes: boolean;
  selectedEpisode: EpisodeItem | null;
  audioMode: AudioMode;
  streamServer: StreamServer;
  streamSource: StreamSourceResponse | null;
  loadingStream: boolean;
  watchedEpisodes: number[];
  isBookmarked: boolean;
  onClose: () => void;
  onSelectEpisode: (ep: EpisodeItem) => void;
  onSelectSeason: (season: AnimeSeasonItem, startEpisode?: number) => void;
  onChangeAudioMode: (mode: AudioMode) => void;
  onChangeStreamServer: (server: StreamServer) => void;
  onToggleBookmark: (anime: AnimeSummary) => void;
}

/**
 * Tactical Cyberpunk HUD stream deck with HLS/embed player, multi-season navigation,
 * Play Next auto-advance on episode completion, AniSkip OP/ED telemetry, and episode queue.
 */
export function PlayerStudio({
  anime,
  seasons,
  loadingSeasons,
  episodes,
  loadingEpisodes,
  usingFallbackEpisodes,
  selectedEpisode,
  audioMode,
  streamServer,
  streamSource,
  loadingStream,
  watchedEpisodes,
  isBookmarked,
  onClose,
  onSelectEpisode,
  onSelectSeason,
  onChangeAudioMode,
  onChangeStreamServer,
  onToggleBookmark,
}: PlayerStudioProps) {
  const [episodeFilter, setEpisodeFilter] = useState("");
  const [viewTab, setViewTab] = useState<"episode" | "trailer">("episode");
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [skipTimes, setSkipTimes] = useState<EpisodeSkipTimes | null>(null);
  const [autoPlayNext, setAutoPlayNext] = useState(true);
  const [endedKey, setEndedKey] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(5);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const currentPlayKey = `${anime.mal_id}-${anime.anilist_id ?? 0}-${selectedEpisode?.mal_id ?? 0}-${audioMode}`;

  useEffect(() => {
    let active = true;
    const malId = streamSource?.animeId ?? anime.mal_id;
    const ep = selectedEpisode?.mal_id;
    if (!malId || !ep) {
      void Promise.resolve().then(() => {
        if (active) setSkipTimes(null);
      });
      return () => {
        active = false;
      };
    }

    void fetchEpisodeSkipTimes(malId, ep).then((times) => {
      if (active) setSkipTimes(times);
    });
    return () => {
      active = false;
    };
  }, [streamSource?.animeId, anime.mal_id, selectedEpisode?.mal_id]);

  // Attach HLS.js or native <video> source whenever a direct video stream changes
  const attachStream = useCallback(
    (video: HTMLVideoElement, url: string, type: "hls" | "mp4") => {
      // Clean up previous HLS instance and reset native source cleanly
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.pause();
      video.removeAttribute("src");
      video.load();
      setPlayerError(null);

      if (type === "hls" || url.endsWith(".m3u8")) {
        // Prefer hls.js whenever MediaSource is supported to avoid Chromium native ORB errors
        if (Hls.isSupported()) {
          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: false,
          });
          hlsRef.current = hls;

          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (data.fatal) {
              switch (data.type) {
                case Hls.ErrorTypes.NETWORK_ERROR:
                  setPlayerError(
                    "Network error loading stream. Retrying..."
                  );
                  hls.startLoad();
                  break;
                case Hls.ErrorTypes.MEDIA_ERROR:
                  setPlayerError("Media error — attempting recovery...");
                  hls.recoverMediaError();
                  break;
                default:
                  setPlayerError(
                    "Fatal playback error. Try another episode or toggle Sub/Dub."
                  );
                  hls.destroy();
                  hlsRef.current = null;
                  break;
              }
            }
          });

          hls.loadSource(url);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            setPlayerError(null);
            video.play().catch(() => {});
          });
          return;
        }

        // Fallback to native HLS for browsers without MSE (e.g., iOS Safari)
        if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = url;
          video.play().catch(() => {});
        } else {
          setPlayerError(
            "Your browser does not support HLS playback. Try Safari or a Chromium browser."
          );
        }
      } else {
        // MP4 — direct assignment
        video.src = url;
        video.load();
        video.play().catch(() => {});
      }
    },
    []
  );

  // Attach direct stream whenever source changes or when switching back from trailer tab
  useEffect(() => {
    const video = videoRef.current;
    if (
      viewTab !== "episode" ||
      loadingStream ||
      !video ||
      !streamSource?.streamUrl ||
      streamSource.streamType === "embed"
    ) {
      return;
    }

    attachStream(video, streamSource.streamUrl, streamSource.streamType);

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [
    viewTab,
    loadingStream,
    streamSource?.streamUrl,
    streamSource?.streamType,
    streamSource?.animeId,
    streamSource?.episode,
    streamSource?.mode,
    attachStream,
  ]);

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

  const currentSeasonIndex = useMemo(() => {
    if (seasons.length === 0) return -1;
    return seasons.findIndex(
      (s) =>
        (anime.anilist_id && s.anilist_id === anime.anilist_id) ||
        (anime.hianime_id && s.hianime_id === anime.hianime_id) ||
        s.mal_id === anime.mal_id
    );
  }, [seasons, anime.anilist_id, anime.hianime_id, anime.mal_id]);

  const nextSeason =
    currentSeasonIndex >= 0 && currentSeasonIndex < seasons.length - 1
      ? seasons[currentSeasonIndex + 1]
      : null;

  const nextTarget = nextEpisode
    ? {
        kind: "episode" as const,
        episode: nextEpisode,
        buttonLabel: "Next Ep →",
        shortLabel: `EP.${String(nextEpisode.mal_id).padStart(2, "0")}`,
        title: nextEpisode.title || `Episode ${nextEpisode.mal_id}`,
      }
    : nextSeason
      ? {
          kind: "season" as const,
          season: nextSeason,
          buttonLabel: `Next Season (S${nextSeason.seasonNumber}) →`,
          shortLabel: `SEASON ${nextSeason.seasonNumber} · EP.01`,
          title: nextSeason.title_english || nextSeason.title,
        }
      : null;

  const handlePlayNext = useCallback(() => {
    setEndedKey(null);
    setViewTab("episode");
    if (nextEpisode) {
      onSelectEpisode(nextEpisode);
    } else if (nextSeason) {
      onSelectSeason(nextSeason, 1);
    }
  }, [nextEpisode, nextSeason, onSelectEpisode, onSelectSeason]);

  const showEndedOverlay = endedKey === currentPlayKey && Boolean(nextTarget);

  // Listen for episode completion signals from embedded ZokoAnime / MegaPlay iframes
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!selectedEpisode) return;
      let payload: Record<string, unknown> | null = null;
      if (event.data && typeof event.data === "object") {
        payload = event.data as Record<string, unknown>;
      } else if (typeof event.data === "string") {
        try {
          const parsed = JSON.parse(event.data) as unknown;
          if (parsed && typeof parsed === "object") {
            payload = parsed as Record<string, unknown>;
          }
        } catch {
          return;
        }
      }
      if (!payload) return;

      const isZokoEnded =
        payload.channel === "zokoanime" &&
        (payload.type === "ended" || payload.type === "complete");
      const isGenericEnded =
        payload.event === "complete" || payload.event === "ended";

      if (isZokoEnded || isGenericEnded) {
        setEndedKey(currentPlayKey);
        setCountdown(5);
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [currentPlayKey, selectedEpisode]);

  // Auto-advance countdown when episode has ended and Auto-Next is enabled
  useEffect(() => {
    if (!showEndedOverlay || !autoPlayNext) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          handlePlayNext();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [showEndedOverlay, autoPlayNext, handlePlayNext]);

  return (
    <section
      id="watch-studio"
      className="mx-auto max-w-7xl px-4 pb-8 pt-6 sm:px-6 lg:px-8"
    >
      <div className="hud-panel relative overflow-hidden">
        <HudBrackets tone="cyan" />

        {/* Top Deck Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/25 bg-[#05070f]/90 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="hud-chamfer-sm border border-cyan-500/35 bg-[#0a0e17] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-200 transition hover:border-cyan-300 hover:text-white"
            >
              ← Return Grid
            </button>
            <div>
              <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-rose-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
                DECK_ACTIVE // STREAM MONITOR
              </p>
              <h2 className="line-clamp-1 text-base font-bold uppercase tracking-wide text-white sm:text-lg">
                {anime.title_english || anime.title}
                {selectedEpisode
                  ? ` — EP.${String(selectedEpisode.mal_id).padStart(2, "0")}${selectedEpisode.title ? `: ${selectedEpisode.title}` : ""}`
                  : ""}
              </h2>
            </div>
          </div>

          {/* Sub / Dub Switcher + Trailer + Watchlist */}
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <div
              className="inline-flex border border-cyan-500/30 bg-[#0a0e17] p-0.5"
              role="group"
              aria-label="Audio Mode"
            >
              {(["sub", "dub"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeAudioMode(mode)}
                  className={`px-3 py-1 text-[11px] font-bold uppercase tracking-wider transition ${
                    audioMode === mode
                      ? mode === "sub"
                        ? "bg-cyan-400 text-[#05070f]"
                        : "bg-rose-500 text-white"
                      : "text-[#8aa8c4] hover:text-white"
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
                className={`hud-chamfer-sm border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition ${
                  viewTab === "trailer"
                    ? "border-amber-300 bg-amber-300/15 text-amber-300"
                    : "border-cyan-500/30 bg-[#0a0e17] text-cyan-200 hover:border-cyan-400"
                }`}
              >
                {viewTab === "trailer" ? "Episode Deck" : "Trailer Feed"}
              </button>
            )}

            <button
              type="button"
              onClick={() => setAutoPlayNext((v) => !v)}
              aria-pressed={autoPlayNext}
              className={`hud-chamfer-sm border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition ${
                autoPlayNext
                  ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
                  : "border-cyan-500/30 bg-[#0a0e17] text-[#8aa8c4] hover:text-cyan-200"
              }`}
            >
              Auto-Next: {autoPlayNext ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              onClick={() => onToggleBookmark(anime)}
              className={`hud-chamfer-sm border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition ${
                isBookmarked
                  ? "border-rose-500/60 bg-rose-500/20 text-rose-300"
                  : "border-cyan-500/30 bg-[#0a0e17] text-cyan-200 hover:border-cyan-400"
              }`}
            >
              {isBookmarked ? "✓ In Queue" : "+ Queue"}
            </button>
          </div>
        </div>

        {/* Main Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Video Player + Telemetry + Dossier */}
          <div className="flex flex-col border-b border-cyan-500/25 lg:col-span-8 lg:border-b-0 lg:border-r">
            <div className="relative aspect-video w-full bg-black">
              <div className="pointer-events-none absolute inset-2 z-10">
                <HudBrackets size="sm" tone="amber" />
              </div>

              {viewTab === "trailer" && anime.trailer?.embed_url ? (
                <iframe
                  src={anime.trailer.embed_url}
                  title={`${anime.title} Trailer`}
                  className="h-full w-full"
                  allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              ) : loadingStream ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 font-mono text-cyan-200">
                  <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyan-500/25 border-t-cyan-400 shadow-[0_0_16px_rgba(5,217,232,0.45)]" />
                  <p className="text-xs uppercase tracking-[0.18em]">
                    RESOLVING {audioMode.toUpperCase()} STREAM NODE...
                  </p>
                </div>
              ) : streamSource && selectedEpisode ? (
                streamSource.streamType === "embed" ? (
                  <iframe
                    key={streamSource.streamUrl}
                    src={streamSource.streamUrl}
                    title={`${anime.title_english || anime.title} Episode ${selectedEpisode.mal_id} (${audioMode.toUpperCase()})`}
                    className="h-full w-full border-0"
                    sandbox={
                      streamSource.streamUrl.includes("megaplay.buzz")
                        ? undefined
                        : "allow-scripts allow-same-origin allow-forms allow-presentation allow-orientation-lock allow-pointer-lock"
                    }
                    allow="autoplay; fullscreen; encrypted-media; picture-in-picture; screen-wake-lock"
                    allowFullScreen
                  />
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      controls
                      playsInline
                      className="h-full w-full"
                      onEnded={() => {
                        if (nextTarget) {
                          setEndedKey(currentPlayKey);
                          setCountdown(5);
                        }
                      }}
                      onError={(e) => {
                        if (
                          !hlsRef.current &&
                          e.currentTarget.getAttribute("src")
                        ) {
                          setPlayerError(
                            "Video playback failed. The stream source may be unavailable."
                          );
                        }
                      }}
                    />
                    {playerError && (
                      <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#05070f]/90 p-4">
                        <div className="hud-panel relative max-w-sm border-rose-500/60 p-6 text-center">
                          <HudBrackets size="sm" tone="magenta" />
                          <p className="font-mono text-xs font-bold uppercase tracking-widest text-rose-400">
                            SIGNAL_LOST
                          </p>
                          <p className="mt-2 text-sm font-medium text-rose-200">
                            {playerError}
                          </p>
                          <p className="mt-2 font-mono text-[11px] text-[#6d8ba8]">
                            Try switching Sub/Dub, changing server node, or picking another episode.
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                )
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <span className="hud-chamfer-sm flex h-14 w-14 items-center justify-center border border-cyan-400/50 bg-cyan-400/10 font-mono text-2xl text-cyan-300 shadow-[0_0_18px_rgba(5,217,232,0.25)]">
                    ▶
                  </span>
                  <p className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-200">
                    STANDBY // SELECT AN EPISODE TO INITIALIZE STREAM
                  </p>
                  <p className="font-mono text-[11px] text-[#6d8ba8]">
                    Toggle SUB · JP or DUB · EN anytime from the top deck bar.
                  </p>
                </div>
              )}

              {showEndedOverlay && nextTarget && (
                <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#05070f]/90 p-4 backdrop-blur-sm">
                  <div className="hud-panel relative w-full max-w-md border-cyan-400/60 p-6 text-center">
                    <HudBrackets size="sm" tone="cyan" />
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-amber-300">
                      EPISODE_COMPLETE // READY FOR NEXT
                    </p>
                    <p className="mt-2 font-mono text-xs uppercase tracking-wider text-cyan-300">
                      UP NEXT · {nextTarget.shortLabel}
                    </p>
                    <h3 className="mt-1 line-clamp-2 text-lg font-bold text-white">
                      {nextTarget.title}
                    </h3>
                    {autoPlayNext && (
                      <p className="mt-2 font-mono text-[11px] tabular-nums text-emerald-300">
                        AUTO-PLAYING IN {countdown}S...
                      </p>
                    )}
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 font-mono">
                      <button
                        type="button"
                        onClick={handlePlayNext}
                        className="hud-chamfer-sm bg-cyan-400 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#05070f] shadow-[0_0_18px_rgba(5,217,232,0.45)] transition hover:bg-cyan-300"
                      >
                        ▶ Play {nextTarget.kind === "season" ? `Season ${nextTarget.season.seasonNumber}` : "Next Episode"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEndedKey(null)}
                        className="hud-chamfer-sm border border-cyan-500/35 bg-[#0a0e17] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-cyan-200 transition hover:border-cyan-300"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Stream Telemetry & Episode Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-cyan-500/25 bg-[#05070f]/85 px-5 py-3 font-mono">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span
                  className={`border px-2.5 py-0.5 font-bold uppercase tracking-wider ${
                    audioMode === "dub" && streamSource?.dubAvailable === false
                      ? "border-amber-300/50 bg-amber-300/15 text-amber-300"
                      : "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {streamSource?.provider === "custom-stream-api"
                    ? "CUSTOM_API"
                    : streamSource?.provider === "hianime-mesh"
                      ? `ANI-CLI · ${streamSource.serverName}`
                      : streamSource?.serverName || "HD_STREAM"}
                </span>
                <span className="text-[#8aa8c4]">
                  {streamSource
                    ? streamSource.subtitleLabel
                    : `CH: ${audioMode.toUpperCase()}`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {streamSource && streamSource.servers.length > 0 && (
                  <div
                    className="inline-flex flex-wrap border border-cyan-500/25 bg-[#0a0e17] p-0.5"
                    role="group"
                    aria-label="Stream Server"
                  >
                    {streamSource.servers.map((srv) => {
                      const active =
                        (streamServer && streamServer === srv.id) ||
                        streamSource.server === srv.id;
                      return (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => onChangeStreamServer(srv.id)}
                          className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                            active
                              ? "bg-cyan-400/20 text-cyan-200 ring-1 ring-cyan-400/60"
                              : "text-[#6d8ba8] hover:text-cyan-200"
                          }`}
                        >
                          {srv.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  disabled={!prevEpisode}
                  onClick={() => prevEpisode && onSelectEpisode(prevEpisode)}
                  className="hud-chamfer-sm border border-cyan-500/30 bg-[#0a0e17] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-200 transition hover:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  ← Prev Ep
                </button>
                <button
                  type="button"
                  disabled={!nextTarget}
                  onClick={handlePlayNext}
                  className={`hud-chamfer-sm border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-35 ${
                    nextTarget?.kind === "season"
                      ? "border-amber-300/70 bg-amber-300/15 text-amber-200 hover:bg-amber-300/25"
                      : "border-cyan-500/30 bg-[#0a0e17] text-cyan-200 hover:border-cyan-400"
                  }`}
                >
                  {nextTarget ? nextTarget.buttonLabel : "Next Ep →"}
                </button>
              </div>
            </div>

            {(streamSource?.message || skipTimes) && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cyan-500/15 bg-[#05070f]/60 px-5 py-2 font-mono text-[11px] text-[#8aa8c4]">
                <span>{streamSource?.message}</span>
                {skipTimes && (
                  <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-wider">
                    {skipTimes.op && (
                      <span className="border border-amber-300/35 bg-amber-300/10 px-2 py-0.5 tabular-nums text-amber-300">
                        OP // {formatClock(skipTimes.op.start)}–
                        {formatClock(skipTimes.op.end)}
                      </span>
                    )}
                    {skipTimes.ed && (
                      <span className="border border-cyan-400/35 bg-cyan-400/10 px-2 py-0.5 tabular-nums text-cyan-300">
                        ED // {formatClock(skipTimes.ed.start)}–
                        {formatClock(skipTimes.ed.end)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Series Dossier */}
            <div className="space-y-3 bg-[#0a0e17]/75 p-5">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                {anime.score && (
                  <span className="border border-amber-300/45 bg-amber-300/15 px-2 py-0.5 font-bold tabular-nums text-amber-300">
                    ★ {anime.score.toFixed(1)}
                  </span>
                )}
                {anime.year && (
                  <span className="border border-cyan-500/25 bg-[#05070f] px-2 py-0.5 tabular-nums text-cyan-200">
                    {anime.year}
                  </span>
                )}
                {anime.status && (
                  <span className="border border-cyan-500/25 bg-[#05070f] px-2 py-0.5 text-cyan-200">
                    {anime.status}
                  </span>
                )}
                {anime.studios?.slice(0, 2).map((studio) => (
                  <span
                    key={studio.mal_id}
                    className="border border-cyan-500/25 bg-[#05070f] px-2 py-0.5 text-[#9bb8d3]"
                  >
                    {studio.name}
                  </span>
                ))}
                {anime.genres?.slice(0, 4).map((genre) => (
                  <span
                    key={genre.mal_id}
                    className="border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-rose-200"
                  >
                    {genre.name}
                  </span>
                ))}
              </div>

              {anime.synopsis && (
                <p className="line-clamp-4 text-sm leading-relaxed text-[#9bb8d3]">
                  {anime.synopsis}
                </p>
              )}

              {(loadingSeasons || seasons.length > 1) && (
                <div className="border-t border-cyan-500/20 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
                      SEASON_MATRIX //{" "}
                      {loadingSeasons
                        ? "SCANNING SEASONS..."
                        : `${seasons.length} SEASONS AVAILABLE`}
                    </span>
                    {nextSeason && !nextEpisode && (
                      <button
                        type="button"
                        onClick={() => onSelectSeason(nextSeason, 1)}
                        className="border border-amber-300/60 bg-amber-300/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200 transition hover:bg-amber-300/25"
                      >
                        ▶ Continue to Season {nextSeason.seasonNumber}
                      </button>
                    )}
                  </div>

                  {seasons.length > 1 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {seasons.map((season) => {
                        const isCurrent =
                          (anime.anilist_id &&
                            season.anilist_id === anime.anilist_id) ||
                          (anime.hianime_id &&
                            season.hianime_id === anime.hianime_id) ||
                          season.mal_id === anime.mal_id;
                        return (
                          <button
                            key={`${season.seasonNumber}-${season.mal_id}-${season.anilist_id ?? ""}`}
                            type="button"
                            onClick={() => {
                              if (!isCurrent) {
                                setViewTab("episode");
                                onSelectSeason(season, 1);
                              }
                            }}
                            className={`hud-chamfer-sm flex items-center gap-2 border px-3 py-1.5 text-left font-mono text-[11px] transition ${
                              isCurrent
                                ? "border-cyan-400 bg-cyan-400/20 text-white shadow-[0_0_12px_rgba(5,217,232,0.28)]"
                                : "border-cyan-500/25 bg-[#05070f] text-[#9bb8d3] hover:border-cyan-400/70 hover:text-white"
                            }`}
                          >
                            <span className="font-bold text-cyan-300">
                              S{season.seasonNumber}
                            </span>
                            <span className="max-w-[180px] truncate">
                              {season.title_english || season.title}
                            </span>
                            {(season.episodes || season.aired_episodes) && (
                              <span className="text-[10px] text-[#6d8ba8]">
                                ({season.episodes || season.aired_episodes} ep)
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Episode Queue */}
          <aside className="flex max-h-[620px] flex-col bg-[#070b14] lg:col-span-4">
            <div className="border-b border-cyan-500/25 bg-[#05070f]/80 p-4">
              <div className="flex items-center justify-between gap-2 font-mono">
                <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">
                  EPISODE_QUEUE ({episodes.length})
                </h3>
                {usingFallbackEpisodes && (
                  <span className="border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                    GENERATED
                  </span>
                )}
              </div>
              <div className="mt-3 flex items-center border border-cyan-500/30 bg-[#0a0e17] px-2.5 focus-within:border-cyan-400">
                <span
                  aria-hidden="true"
                  className="mr-2 font-mono text-xs font-bold text-cyan-400/80"
                >
                  &gt;_
                </span>
                <input
                  type="search"
                  value={episodeFilter}
                  onChange={(e) => setEpisodeFilter(e.target.value)}
                  placeholder="Filter episode # or title..."
                  className="w-full bg-transparent py-2 font-mono text-xs text-[#e6f9ff] placeholder:text-[#56708c] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 divide-y divide-cyan-500/15 overflow-y-auto">
              {loadingEpisodes ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 font-mono text-xs text-cyan-300">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-cyan-500/25 border-t-cyan-400" />
                  INDEXING EPISODES...
                </div>
              ) : filteredEpisodes.length === 0 ? (
                <div className="p-6 text-center font-mono text-xs text-[#6d8ba8]">
                  NO MATCHING EPISODES FOUND.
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
                          ? "border-l-2 border-cyan-400 bg-cyan-400/12"
                          : "hover:bg-cyan-500/5"
                      }`}
                    >
                      <span
                        className={`hud-chamfer-sm flex h-8 w-10 shrink-0 items-center justify-center font-mono text-xs font-bold tabular-nums ${
                          isActive
                            ? "bg-cyan-400 text-[#05070f]"
                            : isWatched
                              ? "border border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                              : "border border-cyan-500/25 bg-[#05070f] text-cyan-200"
                        }`}
                      >
                        {String(ep.mal_id).padStart(2, "0")}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold tracking-wide text-[#e6f9ff]">
                          {ep.title || ep.title_romanji || `Episode ${ep.mal_id}`}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] uppercase text-[#6d8ba8]">
                          <span>{audioMode.toUpperCase()}</span>
                          {ep.filler && (
                            <span className="border border-amber-300/40 bg-amber-300/10 px-1.5 text-amber-300">
                              Filler
                            </span>
                          )}
                          {ep.recap && (
                            <span className="border border-cyan-500/25 bg-[#05070f] px-1.5 text-[#8aa8c4]">
                              Recap
                            </span>
                          )}
                          {isWatched && !isActive && (
                            <span className="text-emerald-400">CLEARED</span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`font-mono text-xs ${
                          isActive ? "text-cyan-300" : "text-[#56708c]"
                        }`}
                      >
                        ▶
                      </span>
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
