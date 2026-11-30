"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import brandLogo from "@/assets/logo.jpg";
import { AnimeCard } from "@/components/AnimeCard";
import { HudBrackets, HudSectionLabel } from "@/components/HudPrimitives";
import { PlayerStudio } from "@/components/PlayerStudio";
import { SceneFinderPanel } from "@/components/SceneFinderPanel";
import {
  AnimeFilter,
  AnimeSeasonItem,
  AnimeSummary,
  AudioMode,
  EpisodeItem,
  fetchAnimeCatalog,
  fetchAnimeDetailAndEpisodes,
  fetchAnimeSeasonsChain,
  resolveEpisodeStream,
  SearchSource,
  seasonItemToSummary,
  StreamServer,
  StreamSourceResponse,
} from "@/lib/jikan";
import {
  AnimeQuote,
  fetchRandomAnimeQuote,
  SceneMatch,
} from "@/lib/publicApis";

const FILTERS: Array<{ id: AnimeFilter; label: string; code: string }> = [
  { id: "airing", label: "Airing Now", code: "01" },
  { id: "popular", label: "Most Popular", code: "02" },
  { id: "upcoming", label: "Upcoming", code: "03" },
  { id: "top", label: "Top Rated", code: "04" },
  { id: "ghibli", label: "Studio Ghibli", code: "05" },
];

const SEARCH_SOURCES: Array<{ id: SearchSource; label: string }> = [
  { id: "all", label: "ALL NODES" },
  { id: "hianime", label: "HIANIME (ANI-CLI)" },
  { id: "anilist", label: "ANILIST" },
  { id: "kitsu", label: "KITSU" },
  { id: "jikan", label: "JIKAN (MAL)" },
];

const WATCHLIST_KEY = "anime-watcher:watchlist";
const WATCHED_KEY = "anime-watcher:watched";

export default function HomePage() {
  const [animeList, setAnimeList] = useState<AnimeSummary[]>([]);
  const [activeFilter, setActiveFilter] = useState<AnimeFilter | "watchlist">(
    "airing"
  );
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [searchSource, setSearchSource] = useState<SearchSource>("all");
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedAnime, setSelectedAnime] = useState<AnimeSummary | null>(null);
  const [seasons, setSeasons] = useState<AnimeSeasonItem[]>([]);
  const [loadingSeasons, setLoadingSeasons] = useState(false);
  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [usingFallbackEpisodes, setUsingFallbackEpisodes] = useState(false);
  const [selectedEpisode, setSelectedEpisode] = useState<EpisodeItem | null>(
    null
  );
  const [audioMode, setAudioMode] = useState<AudioMode>("sub");
  const [streamServer, setStreamServer] = useState<StreamServer>("");
  const [streamSource, setStreamSource] = useState<StreamSourceResponse | null>(
    null
  );
  const [loadingStream, setLoadingStream] = useState(false);
  const selectionSeqRef = useRef(0);

  const [watchlist, setWatchlist] = useState<AnimeSummary[]>([]);
  const [watchedMap, setWatchedMap] = useState<Record<number, number[]>>({});
  const [showSceneFinder, setShowSceneFinder] = useState(false);
  const [quote, setQuote] = useState<AnimeQuote | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Hydrate persisted watchlist and watched progress from localStorage after mount
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const savedList = localStorage.getItem(WATCHLIST_KEY);
        if (savedList) setWatchlist(JSON.parse(savedList) as AnimeSummary[]);
        const savedWatched = localStorage.getItem(WATCHED_KEY);
        if (savedWatched)
          setWatchedMap(JSON.parse(savedWatched) as Record<number, number[]>);
      } catch {
        // Ignore malformed storage entries
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchRandomAnimeQuote().then((q) => {
      if (active && q) setQuote(q);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadCatalog = useCallback(
    async (
      filter: AnimeFilter,
      query: string,
      pageNum: number,
      append: boolean,
      source: SearchSource,
      isCancelled?: () => boolean
    ) => {
      await Promise.resolve();
      if (isCancelled?.()) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const result = await fetchAnimeCatalog(filter, query, pageNum, source);

        if (isCancelled?.()) return;
        setAnimeList((prev) =>
          append ? [...prev, ...result.data] : result.data
        );
        setHasNextPage(result.hasNextPage);
      } catch (err) {
        if (isCancelled?.()) return;
        const msg =
          err instanceof Error ? err.message : "Failed to load anime catalog";
        setErrorMsg(msg);
      } finally {
        if (!isCancelled?.()) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (activeFilter === "watchlist") return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadCatalog(
          activeFilter,
          activeSearch,
          1,
          false,
          searchSource,
          () => cancelled
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeFilter, activeSearch, searchSource, loadCatalog]);

  const resolveStream = useCallback(
    async (
      anime: AnimeSummary,
      ep: EpisodeItem,
      mode: AudioMode,
      preferredServerId?: StreamServer
    ) => {
      setLoadingStream(true);
      try {
        const data = await resolveEpisodeStream(
          anime,
          ep.mal_id,
          mode,
          preferredServerId || undefined,
          ep.hianime_ep_id
        );
        setStreamSource(data);
        setStreamServer(data.server);
        if (mode === "dub" && !data.dubAvailable) {
          showToast(
            `English Dub unavailable for Ep ${ep.mal_id}; playing SUB on ${data.serverName}.`
          );
        }
      } catch {
        showToast("Could not resolve episode stream.");
      } finally {
        setLoadingStream(false);
      }
    },
    [showToast]
  );

  const markWatched = (animeId: number, epNum: number) => {
    setWatchedMap((prev) => {
      const existing = prev[animeId] ?? [];
      if (existing.includes(epNum)) return prev;
      const updated = { ...prev, [animeId]: [...existing, epNum] };
      try {
        localStorage.setItem(WATCHED_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage quota errors
      }
      return updated;
    });
  };

  const handleSelectAnime = async (
    anime: AnimeSummary,
    targetEpisodeNumber?: number,
    preserveSeasons?: AnimeSeasonItem[]
  ) => {
    const seq = ++selectionSeqRef.current;
    setSelectedAnime(anime);
    setEpisodes([]);
    setSelectedEpisode(null);
    setStreamSource(null);
    setStreamServer("");
    setLoadingEpisodes(true);

    if (preserveSeasons && preserveSeasons.length > 0) {
      setSeasons(preserveSeasons);
      setLoadingSeasons(false);
    } else {
      setSeasons([]);
      setLoadingSeasons(true);
      void fetchAnimeSeasonsChain(anime)
        .then((chain) => {
          if (selectionSeqRef.current !== seq) return;
          setSeasons(chain);
          if (chain.length > 1) {
            setSelectedAnime((prev) =>
              prev && prev.mal_id === anime.mal_id
                ? {
                    ...prev,
                    has_seasons: true,
                    season_count: chain.length,
                  }
                : prev
            );
          }
        })
        .catch(() => {
          if (selectionSeqRef.current === seq) setSeasons([]);
        })
        .finally(() => {
          if (selectionSeqRef.current === seq) setLoadingSeasons(false);
        });
    }

    setTimeout(() => {
      document
        .getElementById("watch-studio")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);

    try {
      const json = await fetchAnimeDetailAndEpisodes(anime);
      if (selectionSeqRef.current !== seq) return;
      const fetchedAnime = json.anime ?? anime;
      setSelectedAnime((prev) => ({
        ...fetchedAnime,
        has_seasons: prev?.has_seasons ?? fetchedAnime.has_seasons,
        season_count: prev?.season_count ?? fetchedAnime.season_count,
      }));
      const eps = json.episodes ?? [];
      setEpisodes(eps);
      setUsingFallbackEpisodes(json.usingFallbackEpisodes);
      if (eps.length > 0) {
        const chosen =
          (targetEpisodeNumber
            ? eps.find((e) => e.mal_id === targetEpisodeNumber)
            : undefined) ?? eps[0];
        setSelectedEpisode(chosen);
        markWatched(fetchedAnime.mal_id, chosen.mal_id);
        void resolveStream(fetchedAnime, chosen, audioMode);
      }
    } catch {
      if (selectionSeqRef.current === seq) {
        showToast("Failed to load episode list.");
      }
    } finally {
      if (selectionSeqRef.current === seq) {
        setLoadingEpisodes(false);
      }
    }
  };

  const handleSelectSeason = async (
    season: AnimeSeasonItem,
    startEpisode = 1
  ) => {
    const summary = seasonItemToSummary(
      season,
      selectedAnime?.images?.jpg?.large_image_url
    );
    await handleSelectAnime(summary, startEpisode, seasons);
  };

  const handleWatchSceneMatch = (match: SceneMatch) => {
    setShowSceneFinder(false);
    const matchedAnime: AnimeSummary = {
      mal_id: match.malId ?? match.anilistId,
      anilist_id: match.anilistId,
      has_mal_id: Boolean(match.malId),
      source: "anilist",
      title: match.title,
      title_english: match.title,
      synopsis: null,
      score: null,
      type: "TV",
      episodes: match.episode,
      aired_episodes: match.episode,
      status: null,
      year: null,
      rating: null,
      url: `https://anilist.co/anime/${match.anilistId}`,
      images: {
        jpg: {
          image_url: match.previewImage ?? "",
          large_image_url: match.previewImage ?? "",
        },
      },
      genres: [],
      studios: [],
    };
    void handleSelectAnime(matchedAnime, match.episode);
  };

  const handleSelectEpisode = (ep: EpisodeItem) => {
    if (!selectedAnime) return;
    setSelectedEpisode(ep);
    markWatched(selectedAnime.mal_id, ep.mal_id);
    void resolveStream(selectedAnime, ep, audioMode);
  };

  const handleChangeAudioMode = (nextMode: AudioMode) => {
    setAudioMode(nextMode);
    setStreamServer("");
    showToast(`AUDIO CHANNEL >> ${nextMode.toUpperCase()}`);
    if (selectedAnime && selectedEpisode) {
      void resolveStream(selectedAnime, selectedEpisode, nextMode);
    }
  };

  const handleChangeStreamServer = (nextServer: StreamServer) => {
    setStreamServer(nextServer);
    const label =
      streamSource?.servers.find((s) => s.id === nextServer)?.name ?? nextServer;
    showToast(`STREAM NODE >> ${label}`);
    if (selectedAnime && selectedEpisode) {
      void resolveStream(selectedAnime, selectedEpisode, audioMode, nextServer);
    }
  };

  const handleToggleBookmark = (anime: AnimeSummary) => {
    setWatchlist((prev) => {
      const exists = prev.some((item) => item.mal_id === anime.mal_id);
      const next = exists
        ? prev.filter((item) => item.mal_id !== anime.mal_id)
        : [anime, ...prev];
      try {
        localStorage.setItem(WATCHLIST_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      showToast(
        exists
          ? `QUEUE // REMOVED "${anime.title}"`
          : `QUEUE // SAVED "${anime.title}"`
      );
      return next;
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    if (activeFilter === "watchlist") {
      setActiveFilter("airing");
    }
    setActiveSearch(searchInput.trim());
  };

  const displayedAnime = useMemo(() => {
    if (activeFilter === "watchlist") return watchlist;
    return animeList;
  }, [activeFilter, animeList, watchlist]);

  const featuredAnime =
    !selectedAnime &&
    !activeSearch &&
    activeFilter === "airing" &&
    displayedAnime.length > 0
      ? displayedAnime[0]
      : null;

  const bookmarkedIds = useMemo(
    () => new Set(watchlist.map((a) => a.mal_id)),
    [watchlist]
  );

  const activeSourceLabel =
    SEARCH_SOURCES.find((src) => src.id === searchSource)?.label ?? "ALL NODES";

  return (
    <div className="min-h-screen text-[#e6f9ff]">
      {/* Tactical HUD Header */}
      <header className="sticky top-0 z-40 border-b border-cyan-500/30 bg-[#05070f]/92 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => {
              setSelectedAnime(null);
              setSearchInput("");
              setActiveSearch("");
              setActiveFilter("airing");
              setPage(1);
            }}
            className="group flex items-center gap-3 text-left"
          >
            <span className="hud-chamfer-sm relative block h-10 w-16 shrink-0 overflow-hidden border border-cyan-400/70 bg-[#0a0e17] shadow-[0_0_14px_rgba(5,217,232,0.3)] transition group-hover:border-cyan-300">
              <Image
                src={brandLogo}
                alt="ANIME // WATCHER Logo"
                fill
                sizes="64px"
                priority
                className="object-cover object-center transition-transform duration-300 group-hover:scale-105"
              />
            </span>
            <div>
              <span className="cyber-glitch-text block text-base font-bold uppercase tracking-[0.16em] text-white">
                ANIME // WATCHER
              </span>
              <span className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-cyan-300/80">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                HUD.DECK // SUB &amp; DUB
              </span>
            </div>
          </button>

          <form
            onSubmit={handleSearchSubmit}
            className="order-3 flex w-full min-w-0 items-center border border-cyan-500/30 bg-[#0a0e17]/95 focus-within:border-cyan-400 focus-within:shadow-[0_0_14px_rgba(5,217,232,0.22)] lg:order-none lg:max-w-lg lg:flex-1"
          >
            <select
              aria-label="Search Server"
              value={searchSource}
              onChange={(e) => {
                setSearchSource(e.target.value as SearchSource);
                setPage(1);
              }}
              className="border-r border-cyan-500/25 bg-[#05070f] px-2.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-200 focus:outline-none"
            >
              {SEARCH_SOURCES.map((src) => (
                <option key={src.id} value={src.id}>
                  {src.label}
                </option>
              ))}
            </select>
            <span
              aria-hidden="true"
              className="pl-2.5 font-mono text-xs font-bold text-cyan-400/80"
            >
              &gt;_
            </span>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Query title across HiAnime, AniList, Kitsu, MAL..."
              className="w-full bg-transparent px-2.5 py-2 font-mono text-xs text-[#e6f9ff] placeholder:text-[#56708c] focus:outline-none"
            />
            {activeSearch && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setActiveSearch("");
                  setPage(1);
                }}
                className="px-2 font-mono text-[10px] uppercase tracking-wider text-rose-400 hover:text-rose-300"
              >
                CLR
              </button>
            )}
            <button
              type="submit"
              className="hud-chamfer-sm mr-1 bg-cyan-400 px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-widest text-[#05070f] transition hover:bg-cyan-300"
            >
              SCAN
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex border border-cyan-500/30 bg-[#0a0e17] p-0.5 font-mono"
              role="group"
              aria-label="Global Audio Mode"
            >
              {(["sub", "dub"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleChangeAudioMode(mode)}
                  className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition ${
                    audioMode === mode
                      ? mode === "sub"
                        ? "bg-cyan-400 text-[#05070f]"
                        : "bg-rose-500 text-white"
                      : "text-[#8aa8c4] hover:text-white"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowSceneFinder((prev) => !prev)}
              className={`hud-chamfer-sm border px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition ${
                showSceneFinder
                  ? "border-amber-300 bg-amber-300/15 text-amber-300 shadow-[0_0_12px_rgba(249,240,2,0.2)]"
                  : "border-cyan-500/30 bg-[#0a0e17] text-cyan-200 hover:border-cyan-400"
              }`}
            >
              + Find Scene
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedAnime(null);
                setActiveFilter((f) =>
                  f === "watchlist" ? "airing" : "watchlist"
                );
              }}
              className={`hud-chamfer-sm border px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition ${
                activeFilter === "watchlist"
                  ? "border-rose-500 bg-rose-500/20 text-rose-300 shadow-[0_0_12px_rgba(255,42,109,0.25)]"
                  : "border-cyan-500/30 bg-[#0a0e17] text-cyan-200 hover:border-cyan-400"
              }`}
            >
              Queue [{watchlist.length}]
            </button>
          </div>
        </div>

        {/* Sub-Header Telemetry Strip */}
        <div className="hidden border-t border-cyan-500/15 bg-[#05070f]/80 px-4 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#6d8ba8] sm:block sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl items-center justify-between">
            <span>
              SECTOR //{" "}
              <strong className="text-cyan-300">
                {activeFilter.toUpperCase()}
              </strong>
              {activeSearch ? ` · QUERY "${activeSearch}"` : ""}
            </span>
            <span className="flex items-center gap-4">
              <span>
                NODE: <strong className="text-cyan-200">{activeSourceLabel}</strong>
              </span>
              <span>
                CH:{" "}
                <strong
                  className={
                    audioMode === "sub" ? "text-cyan-300" : "text-rose-400"
                  }
                >
                  {audioMode.toUpperCase()}
                </strong>
              </span>
              <span>
                SAVED: <strong className="text-amber-300">{watchlist.length}</strong>
              </span>
            </span>
          </div>
        </div>
      </header>

      {/* Trace.moe Optical Scene Finder */}
      {showSceneFinder && (
        <SceneFinderPanel
          onClose={() => setShowSceneFinder(false)}
          onWatchMatch={handleWatchSceneMatch}
        />
      )}

      {/* Active Player Studio */}
      {selectedAnime && (
        <PlayerStudio
          anime={selectedAnime}
          seasons={seasons}
          loadingSeasons={loadingSeasons}
          episodes={episodes}
          loadingEpisodes={loadingEpisodes}
          usingFallbackEpisodes={usingFallbackEpisodes}
          selectedEpisode={selectedEpisode}
          audioMode={audioMode}
          streamServer={streamServer}
          streamSource={streamSource}
          loadingStream={loadingStream}
          watchedEpisodes={watchedMap[selectedAnime.mal_id] ?? []}
          isBookmarked={bookmarkedIds.has(selectedAnime.mal_id)}
          onClose={() => setSelectedAnime(null)}
          onSelectEpisode={handleSelectEpisode}
          onSelectSeason={(season, startEp) =>
            void handleSelectSeason(season, startEp)
          }
          onChangeAudioMode={handleChangeAudioMode}
          onChangeStreamServer={handleChangeStreamServer}
          onToggleBookmark={handleToggleBookmark}
        />
      )}

      {/* Featured Cyber-HUD Spotlight */}
      {featuredAnime && (
        <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
          <div className="hud-panel relative overflow-hidden p-6 sm:p-8">
            <HudBrackets tone="cyan" />
            <div
              aria-hidden="true"
              className="hud-scanlines pointer-events-none absolute inset-0 opacity-45"
            />
            <div
              aria-hidden="true"
              className="hud-hazard-stripe pointer-events-none absolute left-0 top-0 h-1.5 w-full opacity-80"
            />

            <div className="relative z-10 grid items-center gap-6 md:grid-cols-12">
              <div className="space-y-4 md:col-span-8">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
                  <span className="border border-rose-500/60 bg-rose-500/20 px-2.5 py-0.5 font-bold text-rose-300">
                    #01 // PRIORITY BROADCAST
                  </span>
                  {featuredAnime.score && (
                    <span className="border border-amber-300/50 bg-amber-300/15 px-2.5 py-0.5 font-bold tabular-nums text-amber-300">
                      SCORE ★ {featuredAnime.score.toFixed(1)}
                    </span>
                  )}
                  <span className="border border-cyan-500/35 bg-[#05070f]/80 px-2.5 py-0.5 text-cyan-200">
                    CHANNEL: {audioMode.toUpperCase()}
                  </span>
                </div>

                <h1 className="cyber-glitch-text text-3xl font-bold uppercase tracking-wide text-white sm:text-5xl">
                  {featuredAnime.title_english || featuredAnime.title}
                </h1>

                {featuredAnime.synopsis && (
                  <p className="line-clamp-3 max-w-2xl text-sm leading-relaxed text-[#9bb8d3]">
                    {featuredAnime.synopsis}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleSelectAnime(featuredAnime)}
                    className="hud-chamfer bg-amber-300 px-6 py-2.5 font-mono text-xs font-bold uppercase tracking-widest text-[#05070f] shadow-[0_0_20px_rgba(249,240,2,0.35)] transition hover:bg-cyan-300 hover:shadow-[0_0_22px_rgba(5,217,232,0.5)]"
                  >
                    ▶ Launch Ep 01 ({audioMode.toUpperCase()})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleBookmark(featuredAnime)}
                    className="hud-chamfer-sm border border-cyan-500/45 bg-[#05070f]/85 px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-cyan-200 transition hover:border-cyan-300 hover:text-white"
                  >
                    {bookmarkedIds.has(featuredAnime.mal_id)
                      ? "✓ Saved in Queue"
                      : "+ Add to Queue"}
                  </button>
                </div>
              </div>

              <div className="hidden justify-end md:col-span-4 md:flex">
                <div className="relative border border-cyan-400/50 bg-[#05070f] p-1.5 shadow-[0_0_26px_rgba(5,217,232,0.18)]">
                  <HudBrackets size="sm" tone="amber" />
                  <div className="relative h-64 w-44 overflow-hidden">
                    <Image
                      src={
                        featuredAnime.images?.jpg?.large_image_url ||
                        featuredAnime.images?.jpg?.image_url
                      }
                      alt={featuredAnime.title}
                      fill
                      sizes="176px"
                      className="object-cover"
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between px-1 font-mono text-[9px] uppercase tracking-widest text-cyan-300/80">
                    <span>SIG // LOCK</span>
                    <span>HD.FEED</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Catalog Matrix */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-cyan-500/20 pb-4">
          <div>
            <HudSectionLabel code="GRID.01" tone="cyan">
              CATALOG MATRIX
            </HudSectionLabel>
            <h2 className="mt-1 text-2xl font-bold uppercase tracking-wider text-white">
              {activeFilter === "watchlist"
                ? "Saved Watchlist Queue"
                : activeSearch
                  ? `Search Results // "${activeSearch}"`
                  : FILTERS.find((f) => f.id === activeFilter)?.label ??
                    "Discover Anime"}
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-[#6d8ba8]">
              LINKS: HiAnime (ani-cli) · AniList · Kitsu · Jikan · Studio Ghibli · Trace.moe
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono">
            {FILTERS.map((filter) => {
              const isActive = activeFilter === filter.id && !activeSearch;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => {
                    setActiveSearch("");
                    setSearchInput("");
                    setPage(1);
                    setActiveFilter(filter.id);
                  }}
                  className={`hud-chamfer-sm border px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition ${
                    isActive
                      ? "hud-glow-cyan border-cyan-300 bg-cyan-400 text-[#05070f]"
                      : "border-cyan-500/25 bg-[#0a0e17] text-[#8aa8c4] hover:border-cyan-400/60 hover:text-cyan-200"
                  }`}
                >
                  <span className="mr-1 opacity-60">{filter.code}</span>
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <div className="mb-6 flex items-center justify-between border border-rose-500/50 bg-rose-500/10 px-4 py-3 font-mono text-xs text-rose-200">
            <span>ERR_NET_LINK // Could not fetch anime: {errorMsg}</span>
            <button
              type="button"
              onClick={() => {
                if (activeFilter !== "watchlist") {
                  void loadCatalog(
                    activeFilter,
                    activeSearch,
                    page,
                    false,
                    searchSource
                  );
                }
              }}
              className="hud-chamfer-sm border border-rose-400/60 bg-rose-500/20 px-3 py-1 font-bold uppercase tracking-wider text-rose-200 hover:bg-rose-500/35"
            >
              Retry Link
            </button>
          </div>
        )}

        {loading && displayedAnime.length === 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden border border-cyan-500/20 bg-[#0a0e17]/80"
              >
                <div className="aspect-[2/3] animate-pulse bg-cyan-950/35" />
                <div className="space-y-2 border-t border-cyan-500/15 p-3">
                  <div className="h-3.5 w-4/5 animate-pulse bg-cyan-950/50" />
                  <div className="h-3 w-1/2 animate-pulse bg-cyan-950/40" />
                </div>
              </div>
            ))}
          </div>
        ) : displayedAnime.length === 0 ? (
          <div className="hud-panel relative px-6 py-16 text-center">
            <HudBrackets tone="magenta" />
            <p className="font-mono text-sm font-bold uppercase tracking-widest text-rose-300">
              {activeFilter === "watchlist"
                ? "QUEUE_EMPTY // NO SAVED TITLES"
                : "NO_TARGETS_MATCHED"}
            </p>
            <p className="mt-2 font-mono text-xs text-[#6d8ba8]">
              {activeFilter === "watchlist"
                ? "Click '+ LIST' on any anime card to lock it into your queue."
                : "Try another title or switch back to 01 Airing Now."}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {displayedAnime.map((anime, idx) => (
                <AnimeCard
                  key={`${anime.source ?? "meta"}-${anime.mal_id}-${anime.hianime_id ?? idx}`}
                  anime={anime}
                  isBookmarked={bookmarkedIds.has(anime.mal_id)}
                  onSelect={(item) => void handleSelectAnime(item)}
                  onToggleBookmark={handleToggleBookmark}
                />
              ))}
            </div>

            {activeFilter !== "watchlist" && hasNextPage && (
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    const nextPage = page + 1;
                    setPage(nextPage);
                    void loadCatalog(
                      activeFilter,
                      activeSearch,
                      nextPage,
                      true,
                      searchSource
                    );
                  }}
                  className="hud-chamfer border border-cyan-400/50 bg-[#0a0e17] px-7 py-2.5 font-mono text-xs font-bold uppercase tracking-widest text-cyan-300 transition hover:border-cyan-300 hover:bg-cyan-400/15 hover:text-white disabled:opacity-50"
                >
                  {loading ? "SYNCING_NODES..." : "Load More Nodes >>"}
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Intercepted Anime Quote Telemetry */}
      {quote && (
        <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
          <div className="hud-panel relative flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
            <HudBrackets size="sm" tone="cyan" />
            <div className="min-w-0 flex-1">
              <span className="mr-2 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-400">
                [COMMS_INTERCEPT]
              </span>
              <span className="italic text-[#e6f9ff]">
                &ldquo;{quote.content}&rdquo;
              </span>
              <span className="ml-2 font-mono text-[11px] text-[#8aa8c4]">
                — {quote.character},{" "}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAnime(null);
                    setSearchInput(quote.anime);
                    setActiveSearch(quote.anime);
                    setPage(1);
                    if (
                      activeFilter === "watchlist" ||
                      activeFilter === "ghibli"
                    ) {
                      setActiveFilter("airing");
                    }
                  }}
                  className="font-semibold text-amber-300 hover:underline"
                >
                  {quote.anime}
                </button>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                void fetchRandomAnimeQuote().then((q) => {
                  if (q) setQuote(q);
                });
              }}
              className="hud-chamfer-sm shrink-0 border border-cyan-500/35 bg-[#05070f] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300 hover:border-cyan-300"
            >
              Next Signal
            </button>
          </div>
        </section>
      )}

      <footer className="border-t border-cyan-500/20 bg-[#05070f]/90 py-6 text-center font-mono text-[11px] uppercase tracking-[0.18em] text-[#56708c]">
        ANIME // WATCHER · TELEMETRY APIS: ANILIST · KITSU · JIKAN · GHIBLI · TRACE.MOE · ANIMECHAN · ANISKIP
      </footer>

      {toast && (
        <div className="hud-glow-cyan fixed bottom-5 right-5 z-50 border border-cyan-400/70 border-l-4 border-l-amber-300 bg-[#05070f]/95 px-4 py-2.5 font-mono text-xs font-medium text-cyan-100 backdrop-blur">
          <span className="mr-2 text-amber-300">[SYS]</span>
          {toast}
        </div>
      )}
    </div>
  );
}
