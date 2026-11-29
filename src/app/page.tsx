"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimeCard } from "@/components/AnimeCard";
import { PlayerStudio } from "@/components/PlayerStudio";
import { SceneFinderPanel } from "@/components/SceneFinderPanel";
import {
  AnimeFilter,
  AnimeSummary,
  AudioMode,
  EpisodeItem,
  fetchAnimeCatalog,
  fetchAnimeDetailAndEpisodes,
  resolveEpisodeStream,
  SearchSource,
  StreamServer,
  StreamSourceResponse,
} from "@/lib/jikan";
import {
  AnimeQuote,
  fetchRandomAnimeQuote,
  SceneMatch,
} from "@/lib/publicApis";

const FILTERS: Array<{ id: AnimeFilter; label: string }> = [
  { id: "airing", label: "Airing Now" },
  { id: "popular", label: "Most Popular" },
  { id: "upcoming", label: "Upcoming" },
  { id: "top", label: "Top Rated" },
  { id: "ghibli", label: "Studio Ghibli" },
];

const SEARCH_SOURCES: Array<{ id: SearchSource; label: string }> = [
  { id: "all", label: "All Servers" },
  { id: "hianime", label: "HiAnime (ani-cli)" },
  { id: "anilist", label: "AniList" },
  { id: "kitsu", label: "Kitsu" },
  { id: "jikan", label: "Jikan (MAL)" },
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

  const handleSelectAnime = async (
    anime: AnimeSummary,
    targetEpisodeNumber?: number
  ) => {
    setSelectedAnime(anime);
    setEpisodes([]);
    setSelectedEpisode(null);
    setStreamSource(null);
    setStreamServer("");
    setLoadingEpisodes(true);

    setTimeout(() => {
      document
        .getElementById("watch-studio")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);

    try {
      const json = await fetchAnimeDetailAndEpisodes(anime);
      const activeAnime = json.anime ?? anime;
      setSelectedAnime(activeAnime);
      const eps = json.episodes ?? [];
      setEpisodes(eps);
      setUsingFallbackEpisodes(json.usingFallbackEpisodes);
      if (eps.length > 0) {
        const chosen =
          (targetEpisodeNumber
            ? eps.find((e) => e.mal_id === targetEpisodeNumber)
            : undefined) ?? eps[0];
        setSelectedEpisode(chosen);
        markWatched(activeAnime.mal_id, chosen.mal_id);
        void resolveStream(activeAnime, chosen, audioMode);
      }
    } catch {
      showToast("Failed to load episode list.");
    } finally {
      setLoadingEpisodes(false);
    }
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

  const handleSelectEpisode = (ep: EpisodeItem) => {
    if (!selectedAnime) return;
    setSelectedEpisode(ep);
    markWatched(selectedAnime.mal_id, ep.mal_id);
    void resolveStream(selectedAnime, ep, audioMode);
  };

  const handleChangeAudioMode = (nextMode: AudioMode) => {
    setAudioMode(nextMode);
    setStreamServer("");
    showToast(`Switched audio mode to ${nextMode.toUpperCase()}`);
    if (selectedAnime && selectedEpisode) {
      void resolveStream(selectedAnime, selectedEpisode, nextMode);
    }
  };

  const handleChangeStreamServer = (nextServer: StreamServer) => {
    setStreamServer(nextServer);
    const label =
      streamSource?.servers.find((s) => s.id === nextServer)?.name ?? nextServer;
    showToast(`Switched to server: ${label}`);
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
          ? `Removed "${anime.title}" from Watchlist`
          : `Saved "${anime.title}" to Watchlist`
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

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => {
              setSelectedAnime(null);
              setSearchInput("");
              setActiveSearch("");
              setActiveFilter("airing");
              setPage(1);
            }}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-sm font-black text-white shadow-lg shadow-orange-500/25">
              ▶
            </span>
            <div>
              <span className="block text-sm font-black tracking-wider text-white">
                ANIME WATCHER
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-widest text-zinc-400">
                Sub & Dub Studio
              </span>
            </div>
          </button>

          <form
            onSubmit={handleSearchSubmit}
            className="order-3 flex w-full min-w-0 items-center overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/90 focus-within:border-orange-500 lg:order-none lg:max-w-lg lg:flex-1"
          >
            <select
              aria-label="Search Server"
              value={searchSource}
              onChange={(e) => {
                setSearchSource(e.target.value as SearchSource);
                setPage(1);
              }}
              className="border-r border-zinc-800 bg-zinc-950/90 px-2.5 py-2 text-xs font-semibold text-zinc-300 focus:outline-none"
            >
              {SEARCH_SOURCES.map((src) => (
                <option key={src.id} value={src.id}>
                  {src.label}
                </option>
              ))}
            </select>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search anime across HiAnime, AniList, Kitsu, MAL..."
              className="w-full bg-transparent px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            {activeSearch && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setActiveSearch("");
                  setPage(1);
                }}
                className="px-2.5 text-xs text-zinc-400 hover:text-zinc-200"
              >
                Clear
              </button>
            )}
            <button
              type="submit"
              className="bg-orange-500 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white transition hover:bg-orange-400"
            >
              Search
            </button>
          </form>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900 p-1">
              {(["sub", "dub"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleChangeAudioMode(mode)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase transition ${
                    audioMode === mode
                      ? "bg-orange-500 text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowSceneFinder((prev) => !prev)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                showSceneFinder
                  ? "border-orange-500 bg-orange-500/15 text-orange-300"
                  : "border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-zinc-700"
              }`}
            >
              Find Scene
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedAnime(null);
                setActiveFilter((f) =>
                  f === "watchlist" ? "airing" : "watchlist"
                );
              }}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                activeFilter === "watchlist"
                  ? "border-orange-500 bg-orange-500/15 text-orange-300"
                  : "border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-zinc-700"
              }`}
            >
              Watchlist ({watchlist.length})
            </button>
          </div>
        </div>
      </header>

      {/* Trace.moe Scene Finder */}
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
          onChangeAudioMode={handleChangeAudioMode}
          onChangeStreamServer={handleChangeStreamServer}
          onToggleBookmark={handleToggleBookmark}
        />
      )}

      {/* Featured Spotlight */}
      {featuredAnime && (
        <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-r from-zinc-900 via-zinc-900/95 to-orange-950/30 p-6 sm:p-8">
            <div className="grid items-center gap-6 md:grid-cols-12">
              <div className="space-y-4 md:col-span-8">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-orange-500/15 px-3 py-1 font-semibold text-orange-300 ring-1 ring-orange-500/30">
                    #1 Trending Airing
                  </span>
                  {featuredAnime.score && (
                    <span className="rounded-full bg-amber-500/15 px-3 py-1 font-semibold text-amber-300">
                      ★ {featuredAnime.score.toFixed(1)}
                    </span>
                  )}
                  <span className="rounded-full bg-zinc-800 px-3 py-1 text-zinc-300">
                    Default Mode: {audioMode.toUpperCase()}
                  </span>
                </div>
                <h1 className="text-2xl font-black tracking-tight text-white sm:text-4xl">
                  {featuredAnime.title_english || featuredAnime.title}
                </h1>
                {featuredAnime.synopsis && (
                  <p className="line-clamp-3 max-w-2xl text-sm leading-relaxed text-zinc-300">
                    {featuredAnime.synopsis}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleSelectAnime(featuredAnime)}
                    className="rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition hover:bg-orange-400"
                  >
                    ▶ Watch Episode 1 ({audioMode.toUpperCase()})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleBookmark(featuredAnime)}
                    className="rounded-xl border border-zinc-700 bg-zinc-900/80 px-4 py-2.5 text-sm font-semibold text-zinc-200 transition hover:border-zinc-600"
                  >
                    {bookmarkedIds.has(featuredAnime.mal_id)
                      ? "✓ Saved in Watchlist"
                      : "+ Add to Watchlist"}
                  </button>
                </div>
              </div>

              <div className="hidden justify-end md:col-span-4 md:flex">
                <div className="relative h-64 w-44 overflow-hidden rounded-2xl border border-zinc-700/80 shadow-2xl">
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
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Catalog Section */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white">
              {activeFilter === "watchlist"
                ? "Your Saved Watchlist"
                : activeSearch
                  ? `Search Results for "${activeSearch}"`
                  : FILTERS.find((f) => f.id === activeFilter)?.label ??
                    "Discover Anime"}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Powered by HiAnime (ani-cli) · AniList · Kitsu · Jikan · Studio Ghibli · Trace.moe
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => {
                  setActiveSearch("");
                  setSearchInput("");
                  setPage(1);
                  setActiveFilter(filter.id);
                }}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  activeFilter === filter.id && !activeSearch
                    ? "bg-orange-500 text-white shadow shadow-orange-500/25"
                    : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="mb-6 flex items-center justify-between rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            <span>Could not fetch anime: {errorMsg}</span>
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
              className="rounded-lg bg-red-500/20 px-3 py-1 text-xs font-semibold hover:bg-red-500/30"
            >
              Retry
            </button>
          </div>
        )}

        {loading && displayedAnime.length === 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60"
              >
                <div className="aspect-[2/3] animate-pulse bg-zinc-800/80" />
                <div className="space-y-2 p-3">
                  <div className="h-3.5 w-4/5 animate-pulse rounded bg-zinc-800" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-800" />
                </div>
              </div>
            ))}
          </div>
        ) : displayedAnime.length === 0 ? (
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 px-6 py-16 text-center">
            <p className="text-base font-semibold text-zinc-200">
              {activeFilter === "watchlist"
                ? "Your watchlist is empty"
                : "No anime found"}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {activeFilter === "watchlist"
                ? "Click '+ List' on any anime card to save it here."
                : "Try another title or switch back to Airing Now."}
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
                  className="rounded-xl border border-zinc-800 bg-zinc-900 px-6 py-2.5 text-sm font-semibold text-zinc-200 transition hover:border-orange-500/60 hover:text-white disabled:opacity-50"
                >
                  {loading ? "Loading..." : "Load More Anime"}
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {quote && (
        <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-5 py-3.5 text-xs">
            <p className="flex-1 text-zinc-300">
              <span className="italic text-zinc-200">&ldquo;{quote.content}&rdquo;</span>
              <span className="ml-2 text-zinc-400">
                — {quote.character},{" "}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAnime(null);
                    setSearchInput(quote.anime);
                    setActiveSearch(quote.anime);
                    setPage(1);
                    if (activeFilter === "watchlist" || activeFilter === "ghibli") {
                      setActiveFilter("airing");
                    }
                  }}
                  className="font-semibold text-orange-400 hover:underline"
                >
                  {quote.anime}
                </button>
              </span>
            </p>
            <button
              type="button"
              onClick={() => {
                void fetchRandomAnimeQuote().then((q) => {
                  if (q) setQuote(q);
                });
              }}
              className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:border-zinc-700"
            >
              Next Quote
            </button>
          </div>
        </section>
      )}

      <footer className="border-t border-zinc-900 py-6 text-center text-xs text-zinc-500">
        ANIME WATCHER · public-apis: AniList · Kitsu · Jikan · Studio Ghibli · Trace.moe · AnimeChan · AniSkip
      </footer>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-zinc-700 bg-zinc-900/95 px-4 py-2.5 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}
    </div>
  );
}
