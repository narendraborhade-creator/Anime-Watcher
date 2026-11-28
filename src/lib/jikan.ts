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

const JIKAN_BASE = "https://api.jikan.moe/v4";

export class JikanError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "JikanError";
    this.status = status;
  }
}

/**
 * Fetches JSON from the Jikan v4 REST API with timeout and Next.js cache revalidation.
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
    next: { revalidate: 300 },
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
export function buildFallbackEpisodes(count: number | null | undefined): EpisodeItem[] {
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
