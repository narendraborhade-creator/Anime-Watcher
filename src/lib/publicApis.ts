import type { AnimeFilter, AnimeSummary } from "./jikan";

const SHIKIMORI_BASE = "https://shikimori.one/api";
const GHIBLI_ENDPOINT = "https://ghibliapi.vercel.app/films";
const TRACE_MOE_ENDPOINT = "https://api.trace.moe/search?anilistInfo";
const ANIMECHAN_ENDPOINT = "https://api.animechan.io/v1/quotes/random";
const ANISKIP_BASE = "https://api.aniskip.com/v2/skip-times";

interface ShikimoriAnimeItem {
  id: number;
  name: string;
  russian?: string | null;
  image?: {
    original?: string | null;
    preview?: string | null;
  } | null;
  url?: string | null;
  kind?: string | null;
  score?: string | null;
  status?: string | null;
  episodes?: number | null;
  episodes_aired?: number | null;
  aired_on?: string | null;
}

interface GhibliFilmItem {
  id: string;
  title: string;
  original_title?: string;
  original_title_romanised?: string;
  image?: string;
  movie_banner?: string;
  description?: string;
  director?: string;
  release_date?: string;
  running_time?: string;
  rt_score?: string;
}

interface TraceMoeApiResult {
  anilist?: {
    id: number;
    idMal?: number | null;
    title?: {
      native?: string | null;
      romaji?: string | null;
      english?: string | null;
    };
    isAdult?: boolean;
  };
  filename?: string;
  episode?: number | string | null;
  from?: number;
  to?: number;
  similarity?: number;
  video?: string;
  image?: string;
}

export interface SceneMatch {
  anilistId: number;
  malId: number | null;
  title: string;
  episode: number;
  fromSeconds: number;
  toSeconds: number;
  similarity: number;
  previewImage: string | null;
  previewVideo: string | null;
}

export interface AnimeQuote {
  content: string;
  anime: string;
  character: string;
}

export interface EpisodeSkipTimes {
  op: { start: number; end: number } | null;
  ed: { start: number; end: number } | null;
}

function mapShikimoriStatus(status: string | null | undefined): string | null {
  switch (status) {
    case "ongoing":
      return "Currently Airing";
    case "released":
      return "Finished Airing";
    case "anons":
      return "Not yet aired";
    default:
      return status ?? null;
  }
}

function mapShikimoriItem(item: ShikimoriAnimeItem): AnimeSummary {
  const rawImg = item.image?.original || item.image?.preview || "";
  const imageUrl = rawImg.startsWith("http")
    ? rawImg
    : rawImg
      ? `https://shikimori.one${rawImg}`
      : "";
  const parsedScore = item.score ? Number.parseFloat(item.score) : NaN;
  const parsedYear = item.aired_on
    ? Number.parseInt(item.aired_on.slice(0, 4), 10)
    : NaN;

  return {
    mal_id: item.id,
    has_mal_id: true,
    source: "shikimori",
    title: item.name || "Untitled",
    title_english: item.name || null,
    synopsis: null,
    score: Number.isFinite(parsedScore) && parsedScore > 0 ? parsedScore : null,
    type: item.kind ? item.kind.toUpperCase() : "TV",
    episodes: item.episodes || null,
    aired_episodes: item.episodes_aired || item.episodes || null,
    status: mapShikimoriStatus(item.status),
    year: Number.isFinite(parsedYear) ? parsedYear : null,
    rating: null,
    url: item.url
      ? `https://shikimori.one${item.url}`
      : `https://myanimelist.net/anime/${item.id}`,
    images: {
      jpg: {
        image_url: imageUrl,
        large_image_url: imageUrl,
      },
    },
    genres: [],
    studios: [],
  };
}

/**
 * Fetches anime catalog from Shikimori REST API (MAL IDs native, CORS-enabled).
 */
export async function fetchShikimoriCatalog(
  filter: Exclude<AnimeFilter, "ghibli">,
  query: string,
  page: number
): Promise<{ data: AnimeSummary[]; hasNextPage: boolean }> {
  const url = new URL(`${SHIKIMORI_BASE}/animes`);
  url.searchParams.set("limit", "24");
  url.searchParams.set("page", String(page));
  url.searchParams.set("censored", "true");

  if (query.trim()) {
    url.searchParams.set("search", query.trim());
    url.searchParams.set("order", "popularity");
  } else {
    switch (filter) {
      case "airing":
        url.searchParams.set("status", "ongoing");
        url.searchParams.set("order", "popularity");
        break;
      case "upcoming":
        url.searchParams.set("status", "anons");
        url.searchParams.set("order", "popularity");
        break;
      case "top":
        url.searchParams.set("order", "ranked");
        break;
      case "popular":
      default:
        url.searchParams.set("order", "popularity");
        break;
    }
  }

  const res = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`Shikimori HTTP ${res.status}`);
  }

  const items = (await res.json()) as ShikimoriAnimeItem[];
  return {
    data: items.map(mapShikimoriItem),
    hasNextPage: items.length >= 24,
  };
}

/**
 * Resolves a real MyAnimeList ID by title search via Shikimori (CORS-enabled).
 */
export async function lookupMalIdViaShikimori(
  title: string
): Promise<number | null> {
  try {
    const url = new URL(`${SHIKIMORI_BASE}/animes`);
    url.searchParams.set("search", title);
    url.searchParams.set("limit", "1");
    url.searchParams.set("censored", "true");

    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const items = (await res.json()) as ShikimoriAnimeItem[];
    return items[0]?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Fetches the Studio Ghibli films collection from ghibliapi.vercel.app (public-apis).
 */
export async function fetchStudioGhibliCatalog(): Promise<{
  data: AnimeSummary[];
  hasNextPage: boolean;
}> {
  const res = await fetch(GHIBLI_ENDPOINT, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`Studio Ghibli API HTTP ${res.status}`);
  }

  const films = (await res.json()) as GhibliFilmItem[];
  const data: AnimeSummary[] = films.map((film, idx) => {
    const parsedRt = film.rt_score ? Number.parseFloat(film.rt_score) : NaN;
    const score = Number.isFinite(parsedRt)
      ? Number((parsedRt / 10).toFixed(1))
      : null;
    const year = film.release_date
      ? Number.parseInt(film.release_date, 10)
      : NaN;

    return {
      mal_id: 900000 + idx,
      has_mal_id: false,
      source: "ghibli",
      title: film.original_title_romanised || film.title,
      title_english: film.title,
      synopsis: film.description ?? null,
      score,
      type: "MOVIE",
      episodes: 1,
      aired_episodes: 1,
      status: "Finished Airing",
      year: Number.isFinite(year) ? year : null,
      rating: film.running_time ? `${film.running_time} min` : null,
      url: "https://ghibliapi.vercel.app/films",
      images: {
        jpg: {
          image_url: film.image || film.movie_banner || "",
          large_image_url: film.image || film.movie_banner || "",
        },
      },
      genres: [{ mal_id: 1, name: "Studio Ghibli" }],
      studios: film.director ? [{ mal_id: 21, name: film.director }] : [],
    };
  });

  return { data, hasNextPage: false };
}

/**
 * Searches anime scenes by screenshot URL or uploaded image file using Trace.moe.
 */
export async function searchSceneByTraceMoe(
  input: { imageUrl?: string; file?: File }
): Promise<SceneMatch[]> {
  let res: Response;
  if (input.file) {
    const formData = new FormData();
    formData.append("image", input.file);
    res = await fetch(TRACE_MOE_ENDPOINT, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(15000),
    });
  } else if (input.imageUrl?.trim()) {
    const url = `${TRACE_MOE_ENDPOINT}&url=${encodeURIComponent(input.imageUrl.trim())}`;
    res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  } else {
    throw new Error("Provide a screenshot URL or image file.");
  }

  if (!res.ok) {
    throw new Error(`Trace.moe HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    error?: string;
    result?: TraceMoeApiResult[];
  };
  if (json.error) {
    throw new Error(json.error);
  }

  return (json.result ?? [])
    .filter((item) => item.anilist && !item.anilist.isAdult)
    .slice(0, 5)
    .map((item) => {
      const epRaw =
        typeof item.episode === "number"
          ? item.episode
          : typeof item.episode === "string"
            ? Number.parseInt(item.episode, 10)
            : 1;
      return {
        anilistId: item.anilist?.id ?? 0,
        malId: item.anilist?.idMal ?? null,
        title:
          item.anilist?.title?.english ||
          item.anilist?.title?.romaji ||
          item.anilist?.title?.native ||
          "Unknown Anime",
        episode: Number.isFinite(epRaw) && epRaw > 0 ? epRaw : 1,
        fromSeconds: Math.round(item.from ?? 0),
        toSeconds: Math.round(item.to ?? 0),
        similarity: Number(((item.similarity ?? 0) * 100).toFixed(1)),
        previewImage: item.image ?? null,
        previewVideo: item.video ?? null,
      };
    });
}

/**
 * Fetches a random anime quote via AnimeChan (public-apis).
 */
export async function fetchRandomAnimeQuote(): Promise<AnimeQuote | null> {
  try {
    const res = await fetch(ANIMECHAN_ENDPOINT, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: {
        content?: string;
        anime?: { name?: string };
        character?: { name?: string };
      };
    };
    if (!json.data?.content) return null;
    return {
      content: json.data.content,
      anime: json.data.anime?.name || "Anime",
      character: json.data.character?.name || "Unknown",
    };
  } catch {
    return null;
  }
}

/**
 * Fetches Opening (OP) and Ending (ED) timestamps for an episode via AniSkip.
 */
export async function fetchEpisodeSkipTimes(
  malId: number,
  episode: number
): Promise<EpisodeSkipTimes | null> {
  try {
    const url = `${ANISKIP_BASE}/${malId}/${episode}?types=op&types=ed&episodeLength=0`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      found?: boolean;
      results?: Array<{
        skipType?: string;
        interval?: { startTime?: number; endTime?: number };
      }>;
    };
    if (!json.found || !Array.isArray(json.results)) return null;
    const op = json.results.find((r) => r.skipType === "op");
    const ed = json.results.find((r) => r.skipType === "ed");
    if (!op?.interval && !ed?.interval) return null;
    return {
      op:
        op?.interval?.startTime != null && op.interval.endTime != null
          ? { start: op.interval.startTime, end: op.interval.endTime }
          : null,
      ed:
        ed?.interval?.startTime != null && ed.interval.endTime != null
          ? { start: ed.interval.startTime, end: ed.interval.endTime }
          : null,
    };
  } catch {
    return null;
  }
}
