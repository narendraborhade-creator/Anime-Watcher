import {
  fetchShikimoriCatalog,
  fetchStudioGhibliCatalog,
  lookupMalIdViaShikimori,
} from "./publicApis";

export type AudioMode = "sub" | "dub";

export type AnimeFilter =
  | "airing"
  | "popular"
  | "upcoming"
  | "top"
  | "ghibli";

export interface AnimeSummary {
  mal_id: number;
  anilist_id?: number;
  kitsu_id?: string;
  has_mal_id?: boolean;
  source?: "anilist" | "kitsu" | "jikan" | "shikimori" | "ghibli";
  title: string;
  title_english: string | null;
  synopsis: string | null;
  score: number | null;
  type: string | null;
  episodes: number | null;
  aired_episodes?: number | null;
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
  streaming_episodes?: Array<{
    title: string | null;
    thumbnail: string | null;
    url: string | null;
  }>;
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

export type StreamServer = "primary" | "hardsub";

export interface StreamSourceResponse {
  animeId: number;
  episode: number;
  mode: AudioMode;
  server: StreamServer;
  provider: "custom-stream-api" | "zokoanime-embed";
  streamUrl: string;
  streamType: "hls" | "mp4" | "embed";
  subtitleLabel: string;
  message: string;
}

interface AniListMedia {
  id: number;
  idMal: number | null;
  title: { romaji: string | null; english: string | null };
  description: string | null;
  averageScore: number | null;
  format: string | null;
  episodes: number | null;
  nextAiringEpisode: { episode: number } | null;
  status: string | null;
  seasonYear: number | null;
  siteUrl: string | null;
  coverImage: { large: string | null; extraLarge: string | null } | null;
  genres: string[] | null;
  studios: { nodes: Array<{ id: number; name: string }> } | null;
  trailer: { id: string | null; site: string | null } | null;
  streamingEpisodes: Array<{
    title: string | null;
    thumbnail: string | null;
    url: string | null;
  }> | null;
}

interface AniListPageResponse {
  data?: {
    Page?: {
      pageInfo?: { hasNextPage?: boolean };
      media?: AniListMedia[];
    };
  };
  errors?: Array<{ message: string }>;
}

interface AniListSingleResponse {
  data?: {
    Media?: AniListMedia;
  };
  errors?: Array<{ message: string }>;
}

interface KitsuMappingItem {
  id: string;
  type: string;
  attributes?: {
    externalSite?: string;
    externalId?: string;
  };
}

interface KitsuAnimeItem {
  id: string;
  attributes: {
    canonicalTitle?: string;
    titles?: { en?: string; en_jp?: string };
    synopsis?: string;
    averageRating?: string | null;
    subtype?: string;
    episodeCount?: number | null;
    status?: string;
    startDate?: string | null;
    posterImage?: { large?: string; medium?: string; original?: string };
    youtubeVideoId?: string | null;
  };
  relationships?: {
    mappings?: {
      data?: Array<{ id: string; type: string }>;
    };
  };
}

interface KitsuListResponse {
  data: KitsuAnimeItem[];
  included?: KitsuMappingItem[];
  links?: { next?: string };
}

interface JikanListResponse {
  data: AnimeSummary[];
  pagination?: {
    has_next_page?: boolean;
  };
}

interface JikanAnimeDetailResponse {
  data: AnimeSummary;
}

interface JikanEpisodesResponse {
  data: EpisodeItem[];
}

const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const KITSU_BASE = "https://kitsu.io/api/edge";
const JIKAN_BASE = "https://api.jikan.moe/v4";
const ZOKO_EMBED_BASE = "https://zokoanime.video/stream/mal";

const JIKAN_FILTER_MAP: Record<
  Exclude<AnimeFilter, "ghibli">,
  Record<string, string | number>
> = {
  airing: { filter: "airing", limit: 24 },
  upcoming: { filter: "upcoming", limit: 24 },
  popular: { filter: "bypopularity", limit: 24 },
  top: { limit: 24 },
};

const ANILIST_MEDIA_FIELDS = `
  id
  idMal
  title { romaji english }
  description(asHtml: false)
  averageScore
  format
  episodes
  nextAiringEpisode { episode }
  status
  seasonYear
  siteUrl
  coverImage { large extraLarge }
  genres
  studios(isMain: true) { nodes { id name } }
  trailer { id site }
  streamingEpisodes { title thumbnail url }
`;

function cleanSynopsis(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || null;
}

function mapAniListStatus(status: string | null): string | null {
  switch (status) {
    case "RELEASING":
      return "Currently Airing";
    case "FINISHED":
      return "Finished Airing";
    case "NOT_YET_RELEASED":
      return "Not yet aired";
    case "CANCELLED":
      return "Cancelled";
    default:
      return status;
  }
}

function mapAniListMedia(media: AniListMedia): AnimeSummary {
  const image =
    media.coverImage?.extraLarge || media.coverImage?.large || "";
  const airedEpisodes = media.nextAiringEpisode?.episode
    ? Math.max(media.nextAiringEpisode.episode - 1, 1)
    : media.episodes;

  const trailerUrl =
    media.trailer?.site === "youtube" && media.trailer.id
      ? `https://www.youtube.com/embed/${media.trailer.id}`
      : null;

  return {
    mal_id: media.idMal ?? media.id,
    anilist_id: media.id,
    source: "anilist",
    title: media.title.romaji || media.title.english || "Untitled",
    title_english: media.title.english || media.title.romaji || null,
    synopsis: cleanSynopsis(media.description),
    score:
      typeof media.averageScore === "number"
        ? Number((media.averageScore / 10).toFixed(1))
        : null,
    type: media.format || "TV",
    episodes: media.episodes,
    aired_episodes: airedEpisodes,
    status: mapAniListStatus(media.status),
    year: media.seasonYear,
    rating: null,
    url: media.siteUrl || `https://anilist.co/anime/${media.id}`,
    images: {
      jpg: {
        image_url: image,
        large_image_url: image,
      },
    },
    genres: (media.genres ?? []).map((name, idx) => ({
      mal_id: idx + 1,
      name,
    })),
    studios: media.studios?.nodes.map((s) => ({
      mal_id: s.id,
      name: s.name,
    })) ?? [],
    trailer: trailerUrl
      ? {
          embed_url: trailerUrl,
          url: trailerUrl,
        }
      : undefined,
    streaming_episodes: media.streamingEpisodes ?? undefined,
  };
}

function mapKitsuItem(
  item: KitsuAnimeItem,
  malIdByMappingId?: Map<string, number>
): AnimeSummary {
  const attr = item.attributes;
  const img =
    attr.posterImage?.large ||
    attr.posterImage?.original ||
    attr.posterImage?.medium ||
    "";
  const parsedRating = attr.averageRating
    ? Number((Number.parseFloat(attr.averageRating) / 10).toFixed(1))
    : null;
  const year = attr.startDate ? Number.parseInt(attr.startDate.slice(0, 4), 10) : null;

  let resolvedMalId: number | null = null;
  if (malIdByMappingId && item.relationships?.mappings?.data) {
    for (const rel of item.relationships.mappings.data) {
      const found = malIdByMappingId.get(rel.id);
      if (found) {
        resolvedMalId = found;
        break;
      }
    }
  }

  return {
    mal_id: resolvedMalId ?? (Number.parseInt(item.id, 10) || 1),
    kitsu_id: item.id,
    has_mal_id: resolvedMalId !== null,
    source: "kitsu",
    title: attr.canonicalTitle || attr.titles?.en_jp || "Untitled",
    title_english: attr.titles?.en || attr.canonicalTitle || null,
    synopsis: cleanSynopsis(attr.synopsis),
    score: Number.isFinite(parsedRating) ? parsedRating : null,
    type: attr.subtype?.toUpperCase() || "TV",
    episodes: attr.episodeCount ?? null,
    aired_episodes: attr.episodeCount ?? null,
    status:
      attr.status === "current"
        ? "Currently Airing"
        : attr.status === "finished"
          ? "Finished Airing"
          : attr.status ?? null,
    year: Number.isFinite(year) ? year : null,
    rating: null,
    url: `https://kitsu.io/anime/${item.id}`,
    images: {
      jpg: {
        image_url: img,
        large_image_url: img,
      },
    },
    genres: [],
    studios: [],
    trailer: attr.youtubeVideoId
      ? {
          embed_url: `https://www.youtube.com/embed/${attr.youtubeVideoId}`,
          url: `https://www.youtube.com/watch?v=${attr.youtubeVideoId}`,
        }
      : undefined,
  };
}

async function fetchAniListCatalog(
  filter: Exclude<AnimeFilter, "ghibli">,
  query: string,
  page: number
): Promise<{ data: AnimeSummary[]; hasNextPage: boolean }> {
  const variables: Record<string, unknown> = {
    page,
    perPage: 24,
  };

  if (query.trim()) {
    variables.search = query.trim();
    variables.sort = ["POPULARITY_DESC", "SEARCH_MATCH"];
  } else {
    switch (filter) {
      case "airing":
        variables.status = "RELEASING";
        variables.sort = ["TRENDING_DESC", "POPULARITY_DESC"];
        break;
      case "upcoming":
        variables.status = "NOT_YET_RELEASED";
        variables.sort = ["POPULARITY_DESC"];
        break;
      case "popular":
        variables.sort = ["POPULARITY_DESC"];
        break;
      case "top":
        variables.sort = ["SCORE_DESC"];
        break;
    }
  }

  const gql = `
    query ($page: Int, $perPage: Int, $search: String, $status: MediaStatus, $sort: [MediaSort]) {
      Page(page: $page, perPage: $perPage) {
        pageInfo { hasNextPage }
        media(type: ANIME, isAdult: false, search: $search, status: $status, sort: $sort) {
          ${ANILIST_MEDIA_FIELDS}
        }
      }
    }
  `;

  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ query: gql, variables }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`AniList HTTP ${res.status}`);
  }

  const json = (await res.json()) as AniListPageResponse;
  if (json.errors?.length) {
    throw new Error(json.errors[0].message);
  }

  const pageData = json.data?.Page;
  return {
    data: (pageData?.media ?? []).map(mapAniListMedia),
    hasNextPage: Boolean(pageData?.pageInfo?.hasNextPage),
  };
}

async function fetchKitsuCatalog(
  filter: Exclude<AnimeFilter, "ghibli">,
  query: string,
  page: number
): Promise<{ data: AnimeSummary[]; hasNextPage: boolean }> {
  const offset = (page - 1) * 20;
  const url = new URL(`${KITSU_BASE}/anime`);
  url.searchParams.set("page[limit]", "20");
  url.searchParams.set("page[offset]", String(offset));
  url.searchParams.set("include", "mappings");

  if (query.trim()) {
    url.searchParams.set("filter[text]", query.trim());
  } else if (filter === "airing") {
    url.searchParams.set("filter[status]", "current");
    url.searchParams.set("sort", "-userCount");
  } else if (filter === "upcoming") {
    url.searchParams.set("filter[status]", "upcoming");
    url.searchParams.set("sort", "-userCount");
  } else if (filter === "top") {
    url.searchParams.set("sort", "-averageRating");
  } else {
    url.searchParams.set("sort", "-userCount");
  }

  const res = await fetch(url.toString(), {
    headers: { Accept: "application/vnd.api+json" },
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`Kitsu HTTP ${res.status}`);
  }

  const json = (await res.json()) as KitsuListResponse;
  const malIdByMappingId = new Map<string, number>();
  for (const inc of json.included ?? []) {
    if (
      inc.type === "mappings" &&
      inc.attributes?.externalSite === "myanimelist/anime" &&
      inc.attributes.externalId
    ) {
      const parsedMal = Number.parseInt(inc.attributes.externalId, 10);
      if (Number.isFinite(parsedMal) && parsedMal > 0) {
        malIdByMappingId.set(inc.id, parsedMal);
      }
    }
  }

  return {
    data: (json.data ?? []).map((item) => mapKitsuItem(item, malIdByMappingId)),
    hasNextPage: Boolean(json.links?.next),
  };
}

async function fetchJikan<T>(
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
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`Jikan HTTP ${response.status}`);
  }

  return (await response.json()) as T;
}

function normalizeAniListEpisodes(
  streamEps: NonNullable<AniListMedia["streamingEpisodes"]>,
  expectedCount: number | null | undefined
): EpisodeItem[] {
  const parsed = streamEps
    .map((ep, idx) => {
      const title = ep.title?.trim() || `Episode ${idx + 1}`;
      const match = title.match(/^Episode\s+(\d+)/i);
      const num = match ? Number.parseInt(match[1], 10) : idx + 1;
      return { num, title };
    })
    .filter((item) => !expectedCount || item.num <= expectedCount)
    .sort((a, b) => a.num - b.num);

  // Deduplicate by episode number while keeping ascending 1..N alignment
  const seen = new Set<number>();
  const unique = parsed.filter((item) => {
    if (seen.has(item.num)) return false;
    seen.add(item.num);
    return true;
  });

  if (unique.length === 0 || unique[0].num !== 1) {
    return [];
  }

  return unique.map((item) => ({
    mal_id: item.num,
    title: item.title,
    title_romanji: null,
    aired: null,
    score: null,
    filler: false,
    recap: false,
  }));
}

/**
 * Generates placeholder episode entries when upstream metadata lacks per-episode titles.
 */
export function buildFallbackEpisodes(
  count: number | null | undefined
): EpisodeItem[] {
  const total = Math.min(Math.max(count || 12, 1), 100);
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
 * Fetches anime catalog using AniList GraphQL first, then Kitsu, Shikimori,
 * and Jikan as fallbacks (or Studio Ghibli films directly for the Ghibli tab).
 */
export async function fetchAnimeCatalog(
  filter: AnimeFilter,
  query: string,
  page: number
): Promise<{ data: AnimeSummary[]; hasNextPage: boolean }> {
  if (filter === "ghibli" && !query.trim()) {
    return fetchStudioGhibliCatalog();
  }

  const standardFilter: Exclude<AnimeFilter, "ghibli"> =
    filter === "ghibli" ? "popular" : filter;

  try {
    return await fetchAniListCatalog(standardFilter, query, page);
  } catch {
    try {
      return await fetchKitsuCatalog(standardFilter, query, page);
    } catch {
      try {
        return await fetchShikimoriCatalog(standardFilter, query, page);
      } catch {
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
              ...JIKAN_FILTER_MAP[standardFilter],
              page,
            });

        return {
          data: payload.data ?? [],
          hasNextPage: Boolean(payload.pagination?.has_next_page),
        };
      }
    }
  }
}

/**
 * Fetches full metadata and episode list for the selected anime,
 * matching its upstream source (AniList, Kitsu, or Jikan).
 */
export async function fetchAnimeDetailAndEpisodes(
  selected: AnimeSummary
): Promise<{
  anime: AnimeSummary;
  episodes: EpisodeItem[];
  usingFallbackEpisodes: boolean;
}> {
  if (selected.source === "anilist" && selected.anilist_id) {
    try {
      const gql = `
        query ($id: Int) {
          Media(id: $id, type: ANIME) {
            ${ANILIST_MEDIA_FIELDS}
          }
        }
      `;
      const res = await fetch(ANILIST_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          query: gql,
          variables: { id: selected.anilist_id },
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (res.ok) {
        const json = (await res.json()) as AniListSingleResponse;
        const media = json.data?.Media;
        if (media) {
          const mapped = mapAniListMedia(media);
          const expectedCount = mapped.aired_episodes ?? mapped.episodes;
          const normalized = normalizeAniListEpisodes(
            media.streamingEpisodes ?? [],
            expectedCount
          );
          if (normalized.length > 0) {
            return {
              anime: mapped,
              episodes: normalized,
              usingFallbackEpisodes: false,
            };
          }

          return {
            anime: mapped,
            episodes: buildFallbackEpisodes(expectedCount),
            usingFallbackEpisodes: true,
          };
        }
      }
    } catch {
      // Fall back to existing selected summary if detail refresh fails
    }
  }

  if (selected.source === "ghibli" && !selected.has_mal_id) {
    const resolvedMal = await lookupMalIdViaShikimori(
      selected.title_english || selected.title
    );
    if (resolvedMal) {
      return {
        anime: { ...selected, mal_id: resolvedMal, has_mal_id: true },
        episodes: buildFallbackEpisodes(
          selected.aired_episodes ?? selected.episodes
        ),
        usingFallbackEpisodes: true,
      };
    }
  }

  if (
    selected.source !== "kitsu" &&
    selected.source !== "ghibli" &&
    selected.source !== "shikimori"
  ) {
    try {
      const [detailResult, episodesResult] = await Promise.allSettled([
        fetchJikan<JikanAnimeDetailResponse>(`/anime/${selected.mal_id}/full`),
        fetchJikan<JikanEpisodesResponse>(`/anime/${selected.mal_id}/episodes`),
      ]);

      const anime =
        detailResult.status === "fulfilled"
          ? detailResult.value.data
          : selected;
      const rawEpisodes =
        episodesResult.status === "fulfilled" ? episodesResult.value.data : [];

      if (rawEpisodes && rawEpisodes.length > 0) {
        return {
          anime,
          episodes: rawEpisodes,
          usingFallbackEpisodes: false,
        };
      }
    } catch {
      // Fall through cleanly to fallback episodes
    }
  }

  if (selected.source === "kitsu" && !selected.has_mal_id) {
    try {
      const kitsuId = selected.kitsu_id ?? String(selected.mal_id);
      const mapRes = await fetch(`${KITSU_BASE}/anime/${kitsuId}/mappings`, {
        headers: { Accept: "application/vnd.api+json" },
        signal: AbortSignal.timeout(5000),
      });
      if (mapRes.ok) {
        const mapJson = (await mapRes.json()) as { data?: KitsuMappingItem[] };
        const malEntry = (mapJson.data ?? []).find(
          (m) => m.attributes?.externalSite === "myanimelist/anime"
        );
        const parsedMal = malEntry?.attributes?.externalId
          ? Number.parseInt(malEntry.attributes.externalId, 10)
          : NaN;
        if (Number.isFinite(parsedMal) && parsedMal > 0) {
          return {
            anime: { ...selected, mal_id: parsedMal, has_mal_id: true },
            episodes: buildFallbackEpisodes(
              selected.aired_episodes ?? selected.episodes
            ),
            usingFallbackEpisodes: true,
          };
        }
      }
    } catch {
      // Fall back to Jikan lookup if Kitsu mappings lookup fails
    }

    try {
      const search = await fetchJikan<JikanListResponse>("/anime", {
        q: selected.title,
        limit: 1,
        sfw: "true",
      });
      const matched = search.data?.[0];
      if (matched?.mal_id) {
        return {
          anime: {
            ...selected,
            mal_id: matched.mal_id,
            has_mal_id: true,
            trailer: selected.trailer ?? matched.trailer,
          },
          episodes: buildFallbackEpisodes(
            selected.aired_episodes ?? selected.episodes
          ),
          usingFallbackEpisodes: true,
        };
      }
    } catch {
      // Keep existing Kitsu summary if MAL lookup fails
    }
  }

  return {
    anime: selected,
    episodes: buildFallbackEpisodes(
      selected.aired_episodes ?? selected.episodes
    ),
    usingFallbackEpisodes: true,
  };
}

/**
 * Resolves a stream URL from an optional custom Sub/Dub stream backend or
 * connects directly to the ZokoAnime MAL-indexed Sub/Dub stream player.
 */
export async function resolveEpisodeStream(
  animeId: number,
  episode: number,
  mode: AudioMode,
  server: StreamServer = "primary"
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
            server,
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
      // Fall through cleanly to ZokoAnime embed when custom upstream is unavailable
    }
  }

  const track = server === "hardsub" ? "hsub" : mode;
  const embedUrl = `${ZOKO_EMBED_BASE}/${animeId}/${episode}/${track}?color=f97316&autoplay=1`;

  return {
    animeId,
    episode,
    mode,
    server,
    provider: "zokoanime-embed",
    streamUrl: embedUrl,
    streamType: "embed",
    subtitleLabel:
      server === "hardsub"
        ? "HardSub · Burned-in English Subtitles"
        : mode === "sub"
          ? "SUB · Japanese Audio + Multi-Language Subtitles"
          : "DUB · English Dubbed Audio",
    message: `Streaming MAL #${animeId} Ep ${episode} (${server === "hardsub" ? "HardSub" : mode.toUpperCase()}) via ZokoAnime HD. Switch server or audio track anytime.`,
  };
}
