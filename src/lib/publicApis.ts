import type { AnimeSummary } from "./jikan";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const KITSU_BASE = "https://kitsu.io/api/edge";
const GHIBLI_ENDPOINT = "https://ghibliapi.vercel.app/films";
const TRACE_MOE_ENDPOINT = "https://api.trace.moe/search?anilistInfo";
const ANIMECHAN_ENDPOINT = "https://api.animechan.io/v1/quotes/random";
const ANISKIP_BASE = "https://api.aniskip.com/v2/skip-times";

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

/**
 * Resolves a real MyAnimeList ID by title search via CORS-enabled AniList GraphQL
 * with Kitsu mappings fallback.
 */
export async function lookupMalIdByTitle(title: string): Promise<number | null> {
  try {
    const gql = `
      query ($search: String) {
        Media(search: $search, type: ANIME) {
          idMal
        }
      }
    `;
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ query: gql, variables: { search: title } }),
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        data?: { Media?: { idMal?: number | null } };
      };
      if (json.data?.Media?.idMal) {
        return json.data.Media.idMal;
      }
    }
  } catch {
    // Fall through cleanly to Kitsu mappings lookup
  }

  try {
    const url = new URL(`${KITSU_BASE}/anime`);
    url.searchParams.set("filter[text]", title);
    url.searchParams.set("page[limit]", "1");
    url.searchParams.set("include", "mappings");
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/vnd.api+json" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      included?: Array<{
        type: string;
        attributes?: { externalSite?: string; externalId?: string };
      }>;
    };
    const malEntry = (json.included ?? []).find(
      (inc) =>
        inc.type === "mappings" &&
        inc.attributes?.externalSite === "myanimelist/anime"
    );
    const parsed = malEntry?.attributes?.externalId
      ? Number.parseInt(malEntry.attributes.externalId, 10)
      : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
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
