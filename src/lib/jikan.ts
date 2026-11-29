export type AudioMode = "sub" | "dub";

export type AnimeFilter = "airing" | "popular" | "upcoming" | "top";

export interface AnimeSummary {
  mal_id: number;
  title: string;
  title_english: string | null;
  synopsis: string | null;
  score: number | null;
  type: string | null;
  episodes: number | null;
  status: string | null;
  year: number | null;
  rating: string | null;
  url: string;
  images: {
    jpg: {
      image_url: string;
      large_image_url: string;
    };
  };
  genres: Array<{ mal_id: number; name: string }>;
  studios: Array<{ mal_id: number; name: string }>;
  trailer?: {
    embed_url: string | null;
    url: string | null;
  };
}

export interface EpisodeItem {
  mal_id: number;
  title: string;
  title_romanji: string | null;
  aired: string | null;
  score: number | null;
  filler: boolean;
  recap: boolean;
}

export interface StreamSourceResponse {
  animeId: number;
  episode: number;
  mode: AudioMode;
  provider: "custom-stream-api" | "demo-preview";
  streamUrl: string;
  streamType: "hls" | "mp4";
  subtitleLabel: string;
  message: string;
}

interface JikanListResponse {
  data: AnimeSummary[];
  pagination?: {
    has_next_page?: boolean;
    last_visible_page?: number;
  };
}

interface JikanAnimeDetailResponse {
  data: AnimeSummary;
}

interface JikanEpisodesResponse {
  data: EpisodeItem[];
}

const JIKAN_BASE = "https://api.jikan.moe/v4";
const DEMO_HLS_URL = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";
const DEMO_MP4_URL =
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";

const FILTER_MAP: Record<AnimeFilter, Record<string, string | number>> = {
  airing: { filter: "airing", limit: 24 },
  upcoming: { filter: "upcoming", limit: 24 },
  popular: { filter: "bypopularity", limit: 24 },
  top: { limit: 24 },
};

export class JikanError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "JikanError";
    this.status = status;
  }
}

/**
 * Fetches JSON from the Jikan v4 REST API with timeout handling.
 */
export async function fetchJikan<T>(
  path: string,
  params?: Record<string, string | number | undefined>
): Promise<T> {
  const url = new URL(`${JIKAN_BASE}${path}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new JikanError(
      `Jikan API responded with HTTP ${response.status}`,
      response.status === 429 ? 429 : 502
    );
  }

  return (await response.json()) as T;
}

/**
 * Generates placeholder episode entries when Jikan has no episode metadata yet
 * (for example, newly announced or movie entries).
 */
export function buildFallbackEpisodes(
  count: number | null | undefined
): EpisodeItem[] {
  const total = Math.min(Math.max(count || 12, 1), 24);
  return Array.from({ length: total }, (_, idx) => ({
    mal_id: idx + 1,
    title: `Episode ${idx + 1}`,
    title_romanji: null,
    aired: null,
    score: null,
    filler: false,
    recap: false,
  }));
}

/**
 * Fetches anime catalog results by filter or search query directly from Jikan v4.
 */
export async function fetchAnimeCatalog(
  filter: AnimeFilter,
  query: string,
  page: number
): Promise<{ data: AnimeSummary[]; hasNextPage: boolean }> {
  const trimmed = query.trim();
  const payload = trimmed
    ? await fetchJikan<JikanListResponse>("/anime", {
        q: trimmed,
        limit: 24,
        page,
        sfw: "true",
        order_by: "popularity",
      })
    : await fetchJikan<JikanListResponse>("/top/anime", {
        ...FILTER_MAP[filter],
        page,
      });

  return {
    data: payload.data ?? [],
    hasNextPage: Boolean(payload.pagination?.has_next_page),
  };
}

/**
 * Fetches full metadata and episode list for a MyAnimeList anime ID.
 */
export async function fetchAnimeDetailAndEpisodes(animeId: number): Promise<{
  anime: AnimeSummary;
  episodes: EpisodeItem[];
  usingFallbackEpisodes: boolean;
}> {
  const [detailResult, episodesResult] = await Promise.allSettled([
    fetchJikan<JikanAnimeDetailResponse>(`/anime/${animeId}/full`),
    fetchJikan<JikanEpisodesResponse>(`/anime/${animeId}/episodes`),
  ]);

  if (detailResult.status === "rejected") {
    throw detailResult.reason;
  }

  const anime = detailResult.value.data;
  const rawEpisodes =
    episodesResult.status === "fulfilled" ? episodesResult.value.data : [];

  const usingFallbackEpisodes = !rawEpisodes || rawEpisodes.length === 0;
  const episodes = usingFallbackEpisodes
    ? buildFallbackEpisodes(anime.episodes)
    : rawEpisodes;

  return {
    anime,
    episodes,
    usingFallbackEpisodes,
  };
}

/**
 * Resolves a stream URL from an optional custom Sub/Dub stream backend or
 * falls back to the built-in preview stream.
 */
export async function resolveEpisodeStream(
  animeId: number,
  episode: number,
  mode: AudioMode,
  format: "hls" | "mp4" = "mp4"
): Promise<StreamSourceResponse> {
  const customApiBase = process.env.NEXT_PUBLIC_ANIME_STREAM_API_URL?.trim();
  if (customApiBase) {
    try {
      const upstream = new URL(
        `/api/stream?malId=${animeId}&ep=${episode}&mode=${mode}`,
        customApiBase
      );
      const res = await fetch(upstream.toString(), {
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = (await res.json()) as Partial<StreamSourceResponse>;
        if (data.streamUrl) {
          return {
            animeId,
            episode,
            mode,
            provider: "custom-stream-api",
            streamUrl: data.streamUrl,
            streamType: data.streamType ?? "hls",
            subtitleLabel:
              mode === "sub" ? "Japanese Audio · English Sub" : "English Dub",
            message: `Resolved ${mode.toUpperCase()} stream from configured stream backend.`,
          };
        }
      }
    } catch {
      // Fall through cleanly to preview stream when custom upstream is unavailable
    }
  }

  return {
    animeId,
    episode,
    mode,
    provider: "demo-preview",
    streamUrl: format === "hls" ? DEMO_HLS_URL : DEMO_MP4_URL,
    streamType: format,
    subtitleLabel:
      mode === "sub"
        ? "SUB Mode · Japanese Audio + English Subtitles"
        : "DUB Mode · English Dubbed Audio",
    message:
      "Preview stream active (Jikan provides metadata only). Configure NEXT_PUBLIC_ANIME_STREAM_API_URL to connect a self-hosted Sub/Dub HLS provider.",
  };
}
