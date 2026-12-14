import {
  fetchHiAnimeEpisodes,
  fetchHiAnimeEpisodeServers,
  findBestHiAnimeMatch,
  HiAnimeEpisodeEntry,
  mapHiAnimeSuggestItem,
  pickBestHiAnimeCandidate,
  searchHiAnimeRaw,
  StreamServerOption,
} from "./hianime";
import {
  fetchStudioGhibliCatalog,
  lookupMalIdByTitle,
} from "./publicApis";

export type AudioMode = "sub" | "dub";

export type SearchSource = "all" | "hianime" | "anilist" | "kitsu" | "jikan";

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
  hianime_id?: number;
  has_mal_id?: boolean;
  has_sub?: boolean;
  has_dub?: boolean;
  sub_count?: number;
  dub_count?: number;
  has_seasons?: boolean;
  season_count?: number;
  source?: "anilist" | "kitsu" | "jikan" | "hianime" | "ghibli";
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
  hianime_ep_id?: number;
  title: string;
  title_romanji: string | null;
  aired: string | null;
  score: number | null;
  filler: boolean;
  recap: boolean;
}

export interface AnimeSeasonItem {
  seasonNumber: number;
  mal_id: number;
  anilist_id?: number;
  hianime_id?: number;
  has_mal_id?: boolean;
  source: "anilist" | "hianime";
  title: string;
  title_english: string | null;
  episodes: number | null;
  aired_episodes: number | null;
  year: number | null;
  format: string | null;
  status: string | null;
  coverImage: string;
}

export type StreamServer = string;

export interface StreamSourceResponse {
  animeId: number;
  episode: number;
  mode: AudioMode;
  server: StreamServer;
  serverName: string;
  servers: StreamServerOption[];
  dubAvailable: boolean;
  provider: "custom-stream-api" | "hianime-mesh" | "zokoanime-embed";
  streamUrl: string;
  streamType: "hls" | "mp4" | "embed";
  subtitleLabel: string;
  message: string;
}

export type { StreamServerOption };

interface AniListRelationNode {
  id: number;
  idMal?: number | null;
  type?: string | null;
  format?: string | null;
  status?: string | null;
  episodes?: number | null;
  nextAiringEpisode?: { episode: number } | null;
  seasonYear?: number | null;
  siteUrl?: string | null;
  title?: { romaji: string | null; english: string | null } | null;
  coverImage?: { large: string | null; extraLarge: string | null } | null;
  relations?: {
    edges?: Array<{
      relationType: string | null;
      node: AniListRelationNode | null;
    }>;
  } | null;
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
  relations?: {
    edges?: Array<{
      relationType: string | null;
      node: AniListRelationNode | null;
    }>;
  } | null;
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
  relations {
    edges {
      relationType
      node { id type format }
    }
  }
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

  const seriesEdges = (media.relations?.edges ?? []).filter(
    (e) =>
      e.node?.type === "ANIME" &&
      (e.relationType === "SEQUEL" || e.relationType === "PREQUEL") &&
      (e.node.format === "TV" ||
        e.node.format === "TV_SHORT" ||
        e.node.format === "ONA")
  );

  return {
    mal_id: media.idMal ?? media.id,
    anilist_id: media.id,
    has_mal_id: Boolean(media.idMal),
    has_seasons: seriesEdges.length > 0,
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

const MAX_EPISODES_CAP = 2000;

function normalizeAniListEpisodes(
  streamEps: NonNullable<AniListMedia["streamingEpisodes"]>,
  expectedCount: number | null | undefined
): EpisodeItem[] {
  const parsed = streamEps
    .map((ep) => {
      const title = ep.title?.trim() ?? "";
      // Only trust explicit "Episode N" / "Ep N" entries so single promo/movie clips
      // (e.g. "Haikyu!! The Dumpster Battle") never masquerade as Episode 1.
      const match = title.match(/^(?:Episode|Ep\.?)\s*(\d+)\b/i);
      if (!match) return null;
      const num = Number.parseInt(match[1], 10);
      if (!Number.isFinite(num) || num < 1) return null;
      return { num, title };
    })
    .filter((item): item is { num: number; title: string } => Boolean(item))
    .filter((item) => !expectedCount || item.num <= expectedCount)
    .sort((a, b) => a.num - b.num);

  // Deduplicate by episode number while keeping ascending order
  const seen = new Set<number>();
  const unique = parsed.filter((item) => {
    if (seen.has(item.num)) return false;
    seen.add(item.num);
    return true;
  });

  if (unique.length === 0) {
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
  const total = Math.min(Math.max(count || 12, 1), MAX_EPISODES_CAP);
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

function isGenericEpisodeTitle(title: string | null | undefined, epNum: number): boolean {
  if (!title) return true;
  return title.trim().toLowerCase() === `episode ${epNum}`;
}

/**
 * Reconciles episodes across HiAnime, Jikan, and verified AniList entries,
 * always producing a contiguous 1..N episode sequence up to the authoritative count.
 */
function reconcileEpisodeList(params: {
  title?: string | null;
  expectedCount: number | null | undefined;
  status?: string | null;
  hiEpisodes: HiAnimeEpisodeEntry[];
  anilistEpisodes: EpisodeItem[];
  jikanEpisodes: EpisodeItem[];
}): { episodes: EpisodeItem[]; usingFallbackEpisodes: boolean } {
  const {
    title,
    expectedCount,
    status,
    hiEpisodes,
    anilistEpisodes,
    jikanEpisodes,
  } = params;

  const statusLower = status?.toLowerCase() ?? "";
  const isAiring =
    statusLower === "currently airing" ||
    statusLower === "releasing" ||
    statusLower === "current";
  const rawExpected =
    expectedCount && expectedCount > 0
      ? Math.min(expectedCount, MAX_EPISODES_CAP)
      : 0;

  let targetCount = rawExpected;
  if (targetCount === 0) {
    targetCount = Math.min(
      Math.max(
        hiEpisodes.length,
        jikanEpisodes.length,
        anilistEpisodes.length,
        12
      ),
      MAX_EPISODES_CAP
    );
  } else if (isAiring && hiEpisodes.length > targetCount) {
    // Allow ongoing shows to reflect newly-aired HiAnime episodes ahead of AniList cache
    targetCount = Math.min(hiEpisodes.length, MAX_EPISODES_CAP);
  }

  // On merged multi-cour HiAnime entries (e.g. "To the Top (Part 1+2)" [25 ep]),
  // Part 1 still maps cleanly to episodes 1..targetCount, whereas Part 2 must not
  // reuse Part 1's episode IDs unless the matched HiAnime entry is Part 2 sized.
  const isExplicitPart2 = /\b(?:part\s*2|cour\s*2|2nd\s*season)\b/i.test(
    title ?? ""
  );
  const hiMatchesSingleCour =
    hiEpisodes.length > 0 &&
    (rawExpected === 0 ||
      hiEpisodes.length <= rawExpected + 2 ||
      rawExpected < 6 ||
      !isExplicitPart2);

  const byNum = new Map<number, EpisodeItem>();

  for (const ep of anilistEpisodes) {
    if (ep.mal_id >= 1 && ep.mal_id <= targetCount) {
      byNum.set(ep.mal_id, ep);
    }
  }

  for (const ep of jikanEpisodes) {
    if (ep.mal_id >= 1 && ep.mal_id <= targetCount) {
      const existing = byNum.get(ep.mal_id);
      if (!existing || isGenericEpisodeTitle(existing.title, ep.mal_id)) {
        byNum.set(ep.mal_id, {
          ...ep,
          title:
            !isGenericEpisodeTitle(ep.title, ep.mal_id)
              ? ep.title
              : existing?.title || `Episode ${ep.mal_id}`,
        });
      }
    }
  }

  if (hiMatchesSingleCour) {
    for (const hi of hiEpisodes) {
      if (hi.mal_id < 1 || hi.mal_id > targetCount) continue;
      const existing = byNum.get(hi.mal_id);
      if (!existing) {
        byNum.set(hi.mal_id, hi);
      } else {
        byNum.set(hi.mal_id, {
          ...existing,
          hianime_ep_id: hi.hianime_ep_id,
          filler: existing.filler || hi.filler,
          title:
            isGenericEpisodeTitle(existing.title, hi.mal_id) &&
            !isGenericEpisodeTitle(hi.title, hi.mal_id)
              ? hi.title
              : existing.title,
        });
      }
    }
  }

  const hasUpstreamEpisodes =
    (hiMatchesSingleCour && hiEpisodes.length > 0) ||
    jikanEpisodes.length > 0 ||
    anilistEpisodes.length >= targetCount;

  const episodes: EpisodeItem[] = [];
  for (let n = 1; n <= targetCount; n++) {
    const found = byNum.get(n);
    if (found) {
      episodes.push(found);
    } else {
      episodes.push({
        mal_id: n,
        title: `Episode ${n}`,
        title_romanji: null,
        aired: null,
        score: null,
        filler: false,
        recap: false,
      });
    }
  }

  return {
    episodes,
    usingFallbackEpisodes: !hasUpstreamEpisodes,
  };
}

function normalizeCompareTitle(str: string | null | undefined): string {
  return (str ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchJikanCatalog(
  filter: Exclude<AnimeFilter, "ghibli">,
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
        ...JIKAN_FILTER_MAP[filter],
        page,
      });

  return {
    data: (payload.data ?? []).map((item) => ({
      ...item,
      has_mal_id: true,
      source: "jikan" as const,
    })),
    hasNextPage: Boolean(payload.pagination?.has_next_page),
  };
}

/**
 * Fetches or searches anime across multiple servers (All Servers, HiAnime/ani-cli,
 * AniList, Kitsu, Jikan, or Studio Ghibli).
 */
export async function fetchAnimeCatalog(
  filter: AnimeFilter,
  query: string,
  page: number,
  searchSource: SearchSource = "all"
): Promise<{ data: AnimeSummary[]; hasNextPage: boolean }> {
  const trimmed = query.trim();

  if (filter === "ghibli" && !trimmed) {
    return fetchStudioGhibliCatalog();
  }

  const standardFilter: Exclude<AnimeFilter, "ghibli"> =
    filter === "ghibli" ? "popular" : filter;

  if (trimmed) {
    if (searchSource === "hianime") {
      const hiItems = await searchHiAnimeRaw(trimmed);
      return {
        data: hiItems.map(mapHiAnimeSuggestItem),
        hasNextPage: false,
      };
    }
    if (searchSource === "anilist") {
      return fetchAniListCatalog(standardFilter, trimmed, page);
    }
    if (searchSource === "kitsu") {
      return fetchKitsuCatalog(standardFilter, trimmed, page);
    }
    if (searchSource === "jikan") {
      return fetchJikanCatalog(standardFilter, trimmed, page);
    }

    // "all": search metadata providers AND HiAnime (ani-cli mesh) in parallel
    const [metaResult, hiResult] = await Promise.allSettled([
      fetchAniListCatalog(standardFilter, trimmed, page).catch(() =>
        fetchKitsuCatalog(standardFilter, trimmed, page)
      ),
      page === 1 ? searchHiAnimeRaw(trimmed) : Promise.resolve([]),
    ]);

    const metaData =
      metaResult.status === "fulfilled" ? metaResult.value.data : [];
    const hasNextPage =
      metaResult.status === "fulfilled" ? metaResult.value.hasNextPage : false;
    const hiRaw = hiResult.status === "fulfilled" ? hiResult.value : [];
    const hiMapped = hiRaw.map(mapHiAnimeSuggestItem);

    if (metaData.length === 0 && hiMapped.length > 0) {
      return { data: hiMapped, hasNextPage: false };
    }

    if (metaData.length === 0 && hiMapped.length === 0) {
      return fetchJikanCatalog(standardFilter, trimmed, page);
    }

    // Enrich metadata results with HiAnime Sub/Dub counts & append unique HiAnime hits
    const matchedHiIds = new Set<number>();
    const enriched = metaData.map((item) => {
      const match = pickBestHiAnimeCandidate(hiRaw, {
        titles: [item.title_english, item.title],
        expectedEpisodes: item.episodes,
        expectedType: item.type,
        requireSeasonMatch: true,
      });
      if (!match) return item;
      const itemFirstWord = normalizeCompareTitle(item.title_english || item.title).split(" ")[0];
      const matchNorm = normalizeCompareTitle(match.title);
      const matchJpNorm = normalizeCompareTitle(match.title_jp);
      if (itemFirstWord && !matchNorm.includes(itemFirstWord) && !matchJpNorm.includes(itemFirstWord)) {
        return item;
      }
      matchedHiIds.add(match.id);
      return {
        ...item,
        hianime_id: match.id,
        has_sub: Boolean(match.has_sub ?? (match.sub_count ?? 0) > 0),
        has_dub: Boolean(match.has_dub ?? (match.dub_count ?? 0) > 0),
        sub_count: match.sub_count ?? undefined,
        dub_count: match.dub_count ?? undefined,
      };
    });

    const extraHi = hiMapped.filter((h) => !matchedHiIds.has(h.hianime_id ?? -1));
    return {
      data: [...enriched, ...extraHi],
      hasNextPage,
    };
  }

  if (searchSource === "kitsu") {
    return fetchKitsuCatalog(standardFilter, "", page);
  }
  if (searchSource === "jikan") {
    return fetchJikanCatalog(standardFilter, "", page);
  }

  try {
    return await fetchAniListCatalog(standardFilter, "", page);
  } catch {
    try {
      return await fetchKitsuCatalog(standardFilter, "", page);
    } catch {
      return fetchJikanCatalog(standardFilter, "", page);
    }
  }
}

/**
 * Fetches full metadata, episode list, and HiAnime server IDs for the selected anime.
 */
export async function fetchAnimeDetailAndEpisodes(
  selected: AnimeSummary
): Promise<{
  anime: AnimeSummary;
  episodes: EpisodeItem[];
  usingFallbackEpisodes: boolean;
}> {
  let activeAnime: AnimeSummary = { ...selected };
  let anilistEpisodes: EpisodeItem[] = [];
  let jikanEpisodes: EpisodeItem[] = [];

  // Resolve HiAnime match in parallel so HD-1 (MegaPlay) Dub/Sub servers are ready immediately
  const hiMatchPromise = activeAnime.hianime_id
    ? Promise.resolve({
        id: activeAnime.hianime_id,
        has_sub: activeAnime.has_sub,
        has_dub: activeAnime.has_dub,
        sub_count: activeAnime.sub_count,
        dub_count: activeAnime.dub_count,
      })
    : findBestHiAnimeMatch({
        titles: [activeAnime.title_english, activeAnime.title],
        expectedEpisodes: activeAnime.aired_episodes ?? activeAnime.episodes,
        expectedType: activeAnime.type,
      }).catch(() => null);

  if (selected.source === "hianime" && selected.hianime_id) {
    const [hiEps, malId] = await Promise.all([
      fetchHiAnimeEpisodes(selected.hianime_id).catch(() => []),
      selected.has_mal_id
        ? Promise.resolve(selected.mal_id)
        : lookupMalIdByTitle(selected.title_english || selected.title),
    ]);
    if (malId) {
      activeAnime = { ...activeAnime, mal_id: malId, has_mal_id: true };
    }
    const reconciled = reconcileEpisodeList({
      title: selected.title_english || selected.title,
      expectedCount: selected.aired_episodes ?? selected.episodes,
      status: selected.status,
      hiEpisodes: hiEps,
      anilistEpisodes: [],
      jikanEpisodes: [],
    });
    return {
      anime: activeAnime,
      episodes: reconciled.episodes,
      usingFallbackEpisodes: reconciled.usingFallbackEpisodes,
    };
  }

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
          activeAnime = {
            ...mapped,
            hianime_id: activeAnime.hianime_id,
            has_sub: activeAnime.has_sub,
            has_dub: activeAnime.has_dub,
            sub_count: activeAnime.sub_count,
            dub_count: activeAnime.dub_count,
          };
          const expectedCount = mapped.aired_episodes ?? mapped.episodes;
          anilistEpisodes = normalizeAniListEpisodes(
            media.streamingEpisodes ?? [],
            expectedCount
          );
        }
      }
    } catch {
      // Fall back to existing selected summary if detail refresh fails
    }
  } else if (selected.source === "ghibli" && !selected.has_mal_id) {
    const resolvedMal = await lookupMalIdByTitle(
      selected.title_english || selected.title
    );
    if (resolvedMal) {
      activeAnime = { ...activeAnime, mal_id: resolvedMal, has_mal_id: true };
    }
  } else if (selected.source === "kitsu" && !selected.has_mal_id) {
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
          activeAnime = { ...activeAnime, mal_id: parsedMal, has_mal_id: true };
        }
      }
    } catch {
      // Ignore Kitsu mappings error
    }

    if (!activeAnime.has_mal_id) {
      const resolvedMal = await lookupMalIdByTitle(
        selected.title_english || selected.title
      );
      if (resolvedMal) {
        activeAnime = { ...activeAnime, mal_id: resolvedMal, has_mal_id: true };
      }
    }
  } else if (selected.source === "jikan") {
    try {
      const [detailResult, episodesResult] = await Promise.allSettled([
        fetchJikan<JikanAnimeDetailResponse>(`/anime/${selected.mal_id}/full`),
        fetchJikan<JikanEpisodesResponse>(`/anime/${selected.mal_id}/episodes`),
      ]);
      if (detailResult.status === "fulfilled") {
        activeAnime = {
          ...detailResult.value.data,
          has_mal_id: true,
          source: "jikan",
        };
      }
      jikanEpisodes =
        episodesResult.status === "fulfilled" ? episodesResult.value.data : [];
    } catch {
      // Fall through cleanly
    }
  }

  const hiMatch = await hiMatchPromise;
  let hiEpisodes: HiAnimeEpisodeEntry[] = [];
  if (hiMatch?.id) {
    activeAnime = {
      ...activeAnime,
      hianime_id: hiMatch.id,
      has_sub: hiMatch.has_sub ?? activeAnime.has_sub,
      has_dub: hiMatch.has_dub ?? activeAnime.has_dub,
      sub_count: hiMatch.sub_count ?? activeAnime.sub_count,
      dub_count: hiMatch.dub_count ?? activeAnime.dub_count,
    };
    hiEpisodes = await fetchHiAnimeEpisodes(hiMatch.id).catch(() => []);
  }

  const reconciled = reconcileEpisodeList({
    title: activeAnime.title_english || activeAnime.title,
    expectedCount: activeAnime.aired_episodes ?? activeAnime.episodes,
    status: activeAnime.status,
    hiEpisodes,
    anilistEpisodes,
    jikanEpisodes,
  });

  return {
    anime: activeAnime,
    episodes: reconciled.episodes,
    usingFallbackEpisodes: reconciled.usingFallbackEpisodes,
  };
}

/**
 * Resolves multi-server Sub/Dub streams for an episode using:
 * 1) Optional custom stream backend (NEXT_PUBLIC_ANIME_STREAM_API_URL)
 * 2) HiAnime (ani-cli mesh) episode servers — prioritizing HD-1 (MegaPlay) for true English Dub
 * 3) ZokoAnime MAL-indexed Sub / Dub / HardSub embeds
 */
export async function resolveEpisodeStream(
  anime: AnimeSummary,
  episodeNumber: number,
  mode: AudioMode,
  preferredServerId?: string,
  episodeHianimeId?: number
): Promise<StreamSourceResponse> {
  const servers: StreamServerOption[] = [];
  const malId = anime.mal_id;

  const customApiBase = process.env.NEXT_PUBLIC_ANIME_STREAM_API_URL?.trim();
  if (customApiBase) {
    try {
      const upstream = new URL(
        `/api/stream?malId=${malId}&ep=${episodeNumber}&mode=${mode}`,
        customApiBase
      );
      const res = await fetch(upstream.toString(), {
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = (await res.json()) as Partial<StreamSourceResponse>;
        if (data.streamUrl) {
          servers.push({
            id: "custom-stream-api",
            name: "Custom Stream API",
            url: data.streamUrl,
            mode,
            streamType: data.streamType ?? "hls",
            isDubConfirmed: mode === "dub",
          });
        }
      }
    } catch {
      // Fall through cleanly to HiAnime / ZokoAnime mesh
    }
  }

  // Query HiAnime servers (provides authentic HD-1 MegaPlay Dub + Sub + ZokoStream)
  let hiServers: { sub: StreamServerOption[]; dub: StreamServerOption[] } = {
    sub: [],
    dub: [],
  };
  let targetHiEpId = episodeHianimeId;
  let resolvedHiAnimeId = anime.hianime_id;
  if (!targetHiEpId && !resolvedHiAnimeId) {
    const hiMatch = await findBestHiAnimeMatch({
      titles: [anime.title_english, anime.title],
      expectedEpisodes: anime.aired_episodes ?? anime.episodes,
      expectedType: anime.type,
    }).catch(() => null);
    resolvedHiAnimeId = hiMatch?.id;
  }
  if (!targetHiEpId && resolvedHiAnimeId) {
    const hiEps = await fetchHiAnimeEpisodes(resolvedHiAnimeId).catch(() => []);
    targetHiEpId = hiEps.find((e) => e.mal_id === episodeNumber)?.hianime_ep_id;
  }

  if (targetHiEpId) {
    hiServers = await fetchHiAnimeEpisodeServers(targetHiEpId).catch(() => ({
      sub: [],
      dub: [],
    }));
  }

  const modeServers = mode === "dub" ? hiServers.dub : hiServers.sub;
  const dubAvailable =
    mode === "dub"
      ? hiServers.dub.length > 0 || !targetHiEpId
      : hiServers.dub.length > 0;

  for (const srv of modeServers) {
    if (!servers.some((existing) => existing.url === srv.url)) {
      servers.push(srv);
    }
  }

  // If Dub was requested and HiAnime explicitly returned NO dub servers for this episode,
  // expose Sub servers cleanly with a clear fallback note instead of silent wrong audio
  if (mode === "dub" && targetHiEpId && hiServers.dub.length === 0) {
    for (const srv of hiServers.sub) {
      if (!servers.some((existing) => existing.url === srv.url)) {
        servers.push(srv);
      }
    }
  }

  // Ensure MAL-indexed ZokoAnime servers (Sub/Dub + HardSub) are available as fallbacks
  if (anime.has_mal_id || anime.source === "anilist" || anime.source === "jikan") {
    const zokoTrack = mode === "dub" && dubAvailable ? "dub" : "sub";
    const zokoUrl = `${ZOKO_EMBED_BASE}/${malId}/${episodeNumber}/${zokoTrack}?color=f97316&autoplay=1`;
    if (!servers.some((s) => s.name === "ZokoAnime")) {
      servers.push({
        id: `zoko-${zokoTrack}`,
        name: "ZokoAnime",
        url: zokoUrl,
        mode: zokoTrack,
        streamType: "embed",
        isDubConfirmed: false,
      });
    }

    const hardsubUrl = `${ZOKO_EMBED_BASE}/${malId}/${episodeNumber}/hsub?color=f97316&autoplay=1`;
    if (!servers.some((s) => s.url.includes("/hsub"))) {
      servers.push({
        id: "zoko-hardsub",
        name: "HardSub",
        url: hardsubUrl,
        mode: "sub",
        streamType: "embed",
        isDubConfirmed: false,
      });
    }
  }

  const chosen =
    (preferredServerId
      ? servers.find((s) => s.id === preferredServerId)
      : undefined) ?? servers[0];

  if (!chosen) {
    const fallbackUrl = `${ZOKO_EMBED_BASE}/${malId}/${episodeNumber}/${mode}?color=f97316&autoplay=1`;
    return {
      animeId: malId,
      episode: episodeNumber,
      mode,
      server: "zoko-fallback",
      serverName: "ZokoAnime",
      servers: [],
      dubAvailable: true,
      provider: "zokoanime-embed",
      streamUrl: fallbackUrl,
      streamType: "embed",
      subtitleLabel:
        mode === "sub"
          ? "SUB · Japanese Audio + English Subtitles"
          : "DUB · English Dubbed Audio",
      message: `Streaming Ep ${episodeNumber} (${mode.toUpperCase()}) via ZokoAnime.`,
    };
  }

  const isCustom = chosen.id === "custom-stream-api";
  const isHiAnimeMesh = Boolean(targetHiEpId && chosen.url.includes("megaplay.buzz"));
  const resolvedDubUnavailable = mode === "dub" && targetHiEpId !== undefined && hiServers.dub.length === 0;

  return {
    animeId: malId,
    episode: episodeNumber,
    mode: resolvedDubUnavailable ? "sub" : chosen.mode,
    server: chosen.id,
    serverName: chosen.name,
    servers,
    dubAvailable: !resolvedDubUnavailable,
    provider: isCustom
      ? "custom-stream-api"
      : isHiAnimeMesh
        ? "hianime-mesh"
        : "zokoanime-embed",
    streamUrl: chosen.url,
    streamType: chosen.streamType,
    subtitleLabel: resolvedDubUnavailable
      ? "English Dub unavailable for this episode · Playing SUB"
      : chosen.id === "zoko-hardsub"
        ? "HardSub · Burned-in English Subtitles"
        : chosen.mode === "dub"
          ? `DUB · English Audio (${chosen.name})`
          : `SUB · Japanese Audio + Subtitles (${chosen.name})`,
    message: resolvedDubUnavailable
      ? `English Dub is not yet available for Ep ${episodeNumber}. Switched cleanly to ${chosen.name} (SUB).`
      : `Streaming Ep ${episodeNumber} (${chosen.mode.toUpperCase()}) on ${chosen.name}. Switch servers above if needed.`,
  };
}

const SEASON_FORMATS = new Set(["TV", "TV_SHORT", "ONA"]);

const ANILIST_SEASON_NODE_FIELDS = `
  id
  idMal
  type
  format
  status
  episodes
  nextAiringEpisode { episode }
  seasonYear
  siteUrl
  title { romaji english }
  coverImage { large extraLarge }
`;

const ANILIST_SEASONS_QUERY = `
  query ($id: Int, $mal: Int) {
    Media(id: $id, idMal: $mal, type: ANIME) {
      ${ANILIST_SEASON_NODE_FIELDS}
      relations {
        edges {
          relationType
          node {
            ${ANILIST_SEASON_NODE_FIELDS}
            relations {
              edges {
                relationType
                node {
                  ${ANILIST_SEASON_NODE_FIELDS}
                  relations {
                    edges {
                      relationType
                      node {
                        ${ANILIST_SEASON_NODE_FIELDS}
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

function collectAniListSeasonGraph(
  root: AniListRelationNode,
  nodesById: Map<number, AniListRelationNode>,
  sequels: Map<number, number[]>,
  prequels: Map<number, number[]>,
  queriedIds: Set<number>
) {
  const visitedInPass = new Set<number>();

  const visit = (node: AniListRelationNode, isTopLevel: boolean) => {
    if (node.type !== "ANIME") return;

    const existing = nodesById.get(node.id);
    if (!existing || (!existing.relations && node.relations)) {
      nodesById.set(node.id, node);
    }
    // AniList truncates nested `relations` with empty edges at depth 2,
    // so only mark a node queried when fetched at top level.
    if (isTopLevel) {
      queriedIds.add(node.id);
    }

    if (visitedInPass.has(node.id)) return;
    visitedInPass.add(node.id);

    for (const edge of node.relations?.edges ?? []) {
      const target = edge.node;
      if (!target || target.type !== "ANIME") {
        continue;
      }

      // Walk SEQUEL/PREQUEL through TV, ONA, OVA, and Movie bridges alike
      if (edge.relationType === "SEQUEL") {
        const list = sequels.get(node.id) ?? [];
        if (!list.includes(target.id)) list.push(target.id);
        sequels.set(node.id, list);

        const rev = prequels.get(target.id) ?? [];
        if (!rev.includes(node.id)) rev.push(node.id);
        prequels.set(target.id, rev);

        visit(target, false);
      } else if (edge.relationType === "PREQUEL") {
        const list = prequels.get(node.id) ?? [];
        if (!list.includes(target.id)) list.push(target.id);
        prequels.set(node.id, list);

        const fwd = sequels.get(target.id) ?? [];
        if (!fwd.includes(node.id)) fwd.push(node.id);
        sequels.set(target.id, fwd);

        visit(target, false);
      }
    }
  };

  visit(root, true);
}

async function queryAniListSeasonNode(params: {
  id?: number;
  mal?: number;
}): Promise<AniListRelationNode | null> {
  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: ANILIST_SEASONS_QUERY,
      variables: params.id ? { id: params.id } : { mal: params.mal },
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    data?: { Media?: AniListRelationNode | null };
  };
  return json.data?.Media ?? null;
}

function buildOrderedSeasonChain(
  nodesById: Map<number, AniListRelationNode>,
  sequels: Map<number, number[]>,
  prequels: Map<number, number[]>,
  rootId: number
): { items: AnimeSeasonItem[]; boundaryIds: number[] } {
  if (nodesById.size === 0) return { items: [], boundaryIds: [] };

  // Walk backward from rootId along PREQUEL edges to locate the earliest installment
  const backVisited = new Set<number>([rootId]);
  let headId: number = rootId;
  while (true) {
    const prevCandidates: number[] = (prequels.get(headId) ?? []).filter(
      (id) => !backVisited.has(id) && nodesById.has(id)
    );
    if (prevCandidates.length === 0) break;
    prevCandidates.sort((a, b) => {
      const na = nodesById.get(a);
      const nb = nodesById.get(b);
      return (na?.seasonYear ?? 9999) - (nb?.seasonYear ?? 9999);
    });
    headId = prevCandidates[0];
    backVisited.add(headId);
  }

  // Walk forward along SEQUEL edges across any OVA/Movie bridges
  const orderedIds: number[] = [];
  const fwdVisited = new Set<number>();
  let currId: number | undefined = headId;
  while (currId !== undefined && !fwdVisited.has(currId)) {
    fwdVisited.add(currId);
    orderedIds.push(currId);
    const nextCandidates: number[] = (sequels.get(currId) ?? []).filter(
      (id) => !fwdVisited.has(id) && nodesById.has(id)
    );
    if (nextCandidates.length === 0) break;
    nextCandidates.sort((a, b) => {
      const na = nodesById.get(a);
      const nb = nodesById.get(b);
      return (na?.seasonYear ?? 9999) - (nb?.seasonYear ?? 9999);
    });
    currId = nextCandidates[0];
  }

  const tailId = orderedIds[orderedIds.length - 1] ?? rootId;

  // Include any remaining series nodes connected to the chain sorted by year/id
  for (const id of Array.from(nodesById.keys()).sort((a, b) => {
    const na = nodesById.get(a);
    const nb = nodesById.get(b);
    return (na?.seasonYear ?? 9999) - (nb?.seasonYear ?? 9999) || a - b;
  })) {
    if (!fwdVisited.has(id)) orderedIds.push(id);
  }

  // Keep only primary broadcast formats (TV/TV_SHORT/ONA) plus rootId in selector
  const items = orderedIds
    .map((id) => nodesById.get(id))
    .filter(
      (n): n is AniListRelationNode =>
        Boolean(n && (n.id === rootId || SEASON_FORMATS.has(n.format ?? "")))
    )
    .map((n, idx) => {
      const airedEpisodes = n.nextAiringEpisode?.episode
        ? Math.max(n.nextAiringEpisode.episode - 1, 1)
        : n.episodes ?? null;
      return {
        seasonNumber: idx + 1,
        mal_id: n.idMal ?? n.id,
        anilist_id: n.id,
        has_mal_id: Boolean(n.idMal),
        source: "anilist" as const,
        title: n.title?.romaji || n.title?.english || `Season ${idx + 1}`,
        title_english: n.title?.english || n.title?.romaji || null,
        episodes: n.episodes ?? null,
        aired_episodes: airedEpisodes,
        year: n.seasonYear ?? null,
        format: n.format ?? "TV",
        status: mapAniListStatus(n.status ?? null),
        coverImage:
          n.coverImage?.extraLarge || n.coverImage?.large || "",
      };
    });

  return {
    items,
    boundaryIds: Array.from(new Set([headId, tailId])),
  };
}

function stripSeasonSuffix(title: string): string {
  return title
    .replace(/\((?:tv|\d{4})\)/gi, "")
    .replace(/\s*(?::|-)?\s*(?:season\s*\d+|2nd\s*season|3rd\s*season|4th\s*season|5th\s*season|part\s*\d+|final\s*season).*$/i, "")
    .trim();
}

/**
 * Discovers all sequential TV/ONA seasons for an anime via AniList relations
 * (traversing across OVA/Movie sequel bridges and extending past 3 hops if needed)
 * with HiAnime franchise fallback.
 */
export async function fetchAnimeSeasonsChain(
  anime: AnimeSummary
): Promise<AnimeSeasonItem[]> {
  try {
    const lookupParams = anime.anilist_id
      ? { id: anime.anilist_id }
      : anime.has_mal_id
        ? { mal: anime.mal_id }
        : null;

    if (lookupParams) {
      const rootNode = await queryAniListSeasonNode(lookupParams);
      if (rootNode) {
        const nodesById = new Map<number, AniListRelationNode>();
        const sequels = new Map<number, number[]>();
        const prequels = new Map<number, number[]>();
        const queriedIds = new Set<number>();

        collectAniListSeasonGraph(
          rootNode,
          nodesById,
          sequels,
          prequels,
          queriedIds
        );

        let result = buildOrderedSeasonChain(
          nodesById,
          sequels,
          prequels,
          rootNode.id
        );

        // Expand any unqueried chain endpoints (head or tail) up to 5 hops further
        for (let ext = 0; ext < 5; ext++) {
          const nextBoundary = result.boundaryIds.find(
            (id) => !queriedIds.has(id)
          );
          if (!nextBoundary) break;
          queriedIds.add(nextBoundary);
          const extNode = await queryAniListSeasonNode({ id: nextBoundary });
          if (!extNode) continue;
          const prevCount = nodesById.size;
          collectAniListSeasonGraph(
            extNode,
            nodesById,
            sequels,
            prequels,
            queriedIds
          );
          if (nodesById.size === prevCount) continue;
          result = buildOrderedSeasonChain(
            nodesById,
            sequels,
            prequels,
            rootNode.id
          );
        }

        if (result.items.length > 0) return result.items;
      }
    }
  } catch {
    // Fall through cleanly to HiAnime franchise fallback
  }

  // Fallback via HiAnime franchise search when AniList relations are unavailable
  try {
    const rawTitle = anime.title_english || anime.title;
    const baseTitle = stripSeasonSuffix(rawTitle);
    const items = await searchHiAnimeRaw(baseTitle || rawTitle);
    const baseNorm = normalizeCompareTitle(baseTitle || rawTitle);

    const tvSeasons = items
      .filter((item) => {
        const typeUpper = (item.type || "TV").toUpperCase();
        if (typeUpper !== "TV") return false;
        const norm = normalizeCompareTitle(item.title);
        if (!norm.startsWith(baseNorm)) return false;
        if (/\b(?:recap|special|pv|mini|summary)\b/i.test(item.title)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.id - b.id);

    if (tvSeasons.length > 1) {
      return tvSeasons.map((item, idx) => ({
        seasonNumber: idx + 1,
        mal_id: item.id,
        hianime_id: item.id,
        has_mal_id: false,
        source: "hianime" as const,
        title: item.title_jp || item.title,
        title_english: item.title,
        episodes: item.ep_count ?? item.sub_count ?? null,
        aired_episodes: item.sub_count ?? item.ep_count ?? null,
        year: item.year ?? null,
        format: item.type ?? "TV",
        status: null,
        coverImage: item.poster_url || "",
      }));
    }
  } catch {
    // Return empty array when no multi-season links exist
  }

  return [];
}

/**
 * Converts a season entry into an AnimeSummary so PlayerStudio can load and stream it.
 */
export function seasonItemToSummary(
  season: AnimeSeasonItem,
  fallbackImage?: string
): AnimeSummary {
  const image = season.coverImage || fallbackImage || "";
  return {
    mal_id: season.mal_id,
    anilist_id: season.anilist_id,
    hianime_id: season.hianime_id,
    has_mal_id: season.has_mal_id,
    source: season.source,
    title: season.title,
    title_english: season.title_english,
    synopsis: null,
    score: null,
    type: season.format || "TV",
    episodes: season.episodes,
    aired_episodes: season.aired_episodes,
    status: season.status,
    year: season.year,
    rating: null,
    url: season.anilist_id
      ? `https://anilist.co/anime/${season.anilist_id}`
      : `https://myanimelist.net/anime/${season.mal_id}`,
    images: {
      jpg: {
        image_url: image,
        large_image_url: image,
      },
    },
    genres: [],
    studios: [],
    has_seasons: true,
  };
}
