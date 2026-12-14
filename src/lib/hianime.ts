import type { AnimeSummary, AudioMode, EpisodeItem } from "./jikan";

const HIANIME_BASE = "https://hianime.fm";

export interface HiAnimeSuggestItem {
  id: number;
  slug: string;
  url: string;
  detail_url?: string;
  title: string;
  title_jp?: string | null;
  poster_url?: string | null;
  type?: string | null;
  year?: number | null;
  rating?: string | null;
  has_sub?: boolean;
  has_dub?: boolean;
  sub_count?: number | null;
  dub_count?: number | null;
  ep_count?: number | null;
}

export interface HiAnimeEpisodeEntry extends EpisodeItem {
  hianime_ep_id: number;
}

export interface StreamServerOption {
  id: string;
  name: string;
  url: string;
  mode: AudioMode;
  streamType: "embed" | "hls" | "mp4";
  isDubConfirmed: boolean;
}

function normalizeTitle(str: string): string {
  return str
    .toLowerCase()
    .replace(/\((?:tv|ona|ova|special|movie|dub|\d{4})\)/gi, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildSearchVariants(titles: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (val: string) => {
    const clean = val.replace(/\s+/g, " ").trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
    }
  };

  for (const raw of titles) {
    if (!raw) continue;
    push(raw);
    const noYearOrTag = raw.replace(/\((?:tv|\d{4})\)/gi, "").trim();
    push(noYearOrTag);
    // HiAnime suggest fails on hyphens like "One-Punch Man" unless normalized to spaces
    if (/[-:]/.test(noYearOrTag)) {
      push(noYearOrTag.replace(/[-:]+/g, " "));
    }
  }
  return out;
}

export interface HiAnimeMatchOptions {
  titles: Array<string | null | undefined>;
  expectedEpisodes?: number | null;
  expectedType?: string | null;
  requireSeasonMatch?: boolean;
}

export function pickBestHiAnimeCandidate(
  results: HiAnimeSuggestItem[],
  options: HiAnimeMatchOptions
): HiAnimeSuggestItem | null {
  if (results.length === 0) return null;

  const targetNorms = options.titles
    .map((t) => (t ? normalizeTitle(t) : ""))
    .filter(Boolean);
  if (targetNorms.length === 0) return results[0];

  const seasonRegex = /\b(?:season\s*\d+|2nd|3rd|4th|5th|part\s*\d+|final\s*season)\b/i;
  const part2Regex = /\b(?:2nd\s*season|part\s*2|cour\s*2)\b/i;
  const extraRegex = /\b(?:recap|special|specials|pv|preview|commemorative|mini|chibi|summary)\b/i;
  const expectedTypeUpper = (options.expectedType || "").toUpperCase();
  const expectedEps = options.expectedEpisodes ?? null;

  let best: HiAnimeSuggestItem | null = null;
  let bestScore = -Infinity;

  for (const item of results) {
    const rTitle = normalizeTitle(item.title);
    const rJp = normalizeTitle(item.title_jp || "");
    const rCombined = `${rTitle} ${rJp}`.trim();
    const itemEps =
      item.ep_count && item.ep_count > 0
        ? item.ep_count
        : item.sub_count && item.sub_count > 0
          ? item.sub_count
          : null;
    let itemBest = -Infinity;

    for (const tNorm of targetNorms) {
      let score = 0;
      const tWords = tNorm.split(" ").filter((w) => w.length > 1);
      const tHasSeason = seasonRegex.test(tNorm);
      const rHasComboPart = /\bpart\s*1\s*2\b/i.test(rCombined);
      const rHasSeason = seasonRegex.test(rCombined) && !rHasComboPart;
      if (options.requireSeasonMatch && tHasSeason !== rHasSeason) {
        continue;
      }
      const tHasPart2 = part2Regex.test(tNorm);
      const rHasPart2 = part2Regex.test(rCombined);
      const tHasExtra = extraRegex.test(tNorm);
      const rHasExtra = extraRegex.test(rCombined);

      if (rTitle === tNorm || (rJp && rJp === tNorm)) {
        score += 140;
      } else if (rTitle.includes(tNorm) || tNorm.includes(rTitle)) {
        score += 45;
      }

      for (const w of tWords) {
        if (rTitle.includes(w) || rJp.includes(w)) score += 10;
      }

      if (tHasSeason === rHasSeason) {
        score += 40;
      } else {
        score -= 65;
      }

      if (tHasPart2 !== rHasPart2 && !rHasComboPart) {
        score -= 80;
      }

      if (rHasExtra && !tHasExtra) {
        score -= 85;
      }

      if (expectedTypeUpper && item.type) {
        const rType = item.type.toUpperCase();
        if (
          expectedTypeUpper === rType ||
          (expectedTypeUpper === "TV_SHORT" && rType === "TV")
        ) {
          score += 30;
        } else if (
          (expectedTypeUpper === "TV" && (rType === "SPECIAL" || rType === "OVA" || rType === "MOVIE")) ||
          (expectedTypeUpper === "MOVIE" && rType !== "MOVIE")
        ) {
          score -= 45;
        }
      }

      if (expectedEps && expectedEps > 1 && itemEps) {
        if (itemEps === expectedEps) {
          score += 50;
        } else if (itemEps <= 2 && expectedEps >= 6) {
          score -= 45;
        } else {
          score -= Math.min(25, Math.abs(itemEps - expectedEps));
        }
      }

      if (item.has_dub || (item.dub_count ?? 0) > 0) {
        score += 5;
      }

      if (score > itemBest) itemBest = score;
    }

    if (itemBest > bestScore) {
      bestScore = itemBest;
      best = item;
    }
  }

  return bestScore > 0 ? best : results[0];
}

function decodeBase64Utf8(b64: string): string | null {
  try {
    const binary = atob(b64);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return null;
  }
}

export function mapHiAnimeSuggestItem(item: HiAnimeSuggestItem): AnimeSummary {
  const poster = item.poster_url || "";
  const resolvedEpCount =
    item.ep_count && item.ep_count > 0
      ? item.ep_count
      : item.sub_count && item.sub_count > 0
        ? item.sub_count
        : null;
  const resolvedAired =
    item.sub_count && item.sub_count > 0
      ? item.sub_count
      : resolvedEpCount;
  return {
    mal_id: item.id,
    hianime_id: item.id,
    has_mal_id: false,
    source: "hianime",
    title: item.title_jp || item.title || "Untitled",
    title_english: item.title || item.title_jp || null,
    synopsis: null,
    score: null,
    type: item.type || "TV",
    episodes: resolvedEpCount,
    aired_episodes: resolvedAired,
    status: null,
    year: item.year ?? null,
    rating: item.rating ?? null,
    url: item.detail_url || item.url || `${HIANIME_BASE}/watch/${item.slug}-${item.id}`,
    images: {
      jpg: {
        image_url: poster,
        large_image_url: poster,
      },
    },
    genres: [],
    studios: [],
    has_sub: Boolean(item.has_sub ?? (item.sub_count ?? 0) > 0),
    has_dub: Boolean(item.has_dub ?? (item.dub_count ?? 0) > 0),
    sub_count: item.sub_count ?? undefined,
    dub_count: item.dub_count ?? undefined,
  };
}

/**
 * Searches the HiAnime (ani-cli compatible) catalog directly from the browser via CORS.
 */
export async function searchHiAnimeRaw(
  query: string
): Promise<HiAnimeSuggestItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const queries = [trimmed];
  const spaceNormalized = trimmed.replace(/[-:]+/g, " ").replace(/\s+/g, " ").trim();
  if (spaceNormalized && spaceNormalized.toLowerCase() !== trimmed.toLowerCase()) {
    queries.push(spaceNormalized);
  }

  const seen = new Map<number, HiAnimeSuggestItem>();
  for (const q of queries) {
    const url = `${HIANIME_BASE}/api/search/suggest?q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      if (seen.size === 0 && q === queries[queries.length - 1]) {
        throw new Error(`HiAnime HTTP ${res.status}`);
      }
      continue;
    }
    const data = (await res.json()) as HiAnimeSuggestItem[];
    if (Array.isArray(data)) {
      for (const item of data) {
        if (!seen.has(item.id)) seen.set(item.id, item);
      }
    }
  }
  return Array.from(seen.values());
}

/**
 * Finds the closest HiAnime catalog entry for a given anime's titles, episode count, and type.
 */
export async function findBestHiAnimeMatch(
  titlesOrOptions: Array<string | null | undefined> | HiAnimeMatchOptions
): Promise<HiAnimeSuggestItem | null> {
  const options: HiAnimeMatchOptions = Array.isArray(titlesOrOptions)
    ? { titles: titlesOrOptions }
    : titlesOrOptions;
  const searchVariants = buildSearchVariants(options.titles);
  if (searchVariants.length === 0) return null;

  const aggregated = new Map<number, HiAnimeSuggestItem>();

  for (const candidate of searchVariants) {
    try {
      const results = await searchHiAnimeRaw(candidate);
      for (const item of results) {
        aggregated.set(item.id, item);
      }
      // Stop early once we have an exact normalized title match on the target type/episodes
      const picked = pickBestHiAnimeCandidate(Array.from(aggregated.values()), options);
      if (picked) {
        const pNorm = normalizeTitle(picked.title);
        const pJpNorm = normalizeTitle(picked.title_jp || "");
        const hasExact = options.titles.some((t) => {
          const tn = t ? normalizeTitle(t) : "";
          return tn && (pNorm === tn || pJpNorm === tn);
        });
        const pickedEps =
          picked.ep_count && picked.ep_count > 0
            ? picked.ep_count
            : picked.sub_count ?? 0;
        if (
          hasExact &&
          (!options.expectedEpisodes ||
            !pickedEps ||
            pickedEps === options.expectedEpisodes)
        ) {
          return picked;
        }
      }
    } catch {
      // Try next query variant
    }
  }

  return pickBestHiAnimeCandidate(Array.from(aggregated.values()), options);
}

/**
 * Fetches episode list with HiAnime internal episode IDs for server resolution.
 */
export async function fetchHiAnimeEpisodes(
  hianimeId: number
): Promise<HiAnimeEpisodeEntry[]> {
  const res = await fetch(`${HIANIME_BASE}/api/theme/episode/list/${hianimeId}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`HiAnime episodes HTTP ${res.status}`);
  }
  const json = (await res.json()) as { html?: string };
  const html = json.html ?? "";
  if (!html) return [];

  const episodes: HiAnimeEpisodeEntry[] = [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  const links = doc.querySelectorAll("a.ep-item, [data-number][data-id]");

  links.forEach((el) => {
    const numStr = el.getAttribute("data-number");
    const idStr = el.getAttribute("data-id");
    const epNum = numStr ? Number.parseInt(numStr, 10) : NaN;
    const epId = idStr ? Number.parseInt(idStr, 10) : NaN;
    if (!Number.isFinite(epNum) || !Number.isFinite(epId)) return;

    const titleEl = el.querySelector(".ep-name, .e-dynamic-name");
    const rawTitle =
      titleEl?.textContent?.trim() ||
      el.getAttribute("title")?.trim() ||
      `Episode ${epNum}`;

    episodes.push({
      mal_id: epNum,
      hianime_ep_id: epId,
      title: rawTitle,
      title_romanji: null,
      aired: null,
      score: null,
      filler: el.classList.contains("ssl-item-filler"),
      recap: false,
    });
  });

  // Fallback regex parser if DOM structure varies
  if (episodes.length === 0) {
    const seen = new Set<number>();
    const matches = html.matchAll(
      /data-number="(\d+)"[^>]*data-id="(\d+)"|data-id="(\d+)"[^>]*data-number="(\d+)"/gi
    );
    for (const m of matches) {
      const epNum = Number.parseInt(m[1] || m[4], 10);
      const epId = Number.parseInt(m[2] || m[3], 10);
      if (Number.isFinite(epNum) && Number.isFinite(epId) && !seen.has(epNum)) {
        seen.add(epNum);
        episodes.push({
          mal_id: epNum,
          hianime_ep_id: epId,
          title: `Episode ${epNum}`,
          title_romanji: null,
          aired: null,
          score: null,
          filler: false,
          recap: false,
        });
      }
    }
  }

  return episodes.sort((a, b) => a.mal_id - b.mal_id);
}

/**
 * Fetches all available Sub and Dub streaming servers for a HiAnime episode ID.
 * Prioritizes HD-1 (MegaPlay) for authentic English Dub ahead of ZokoAnime.
 */
export async function fetchHiAnimeEpisodeServers(
  hianimeEpId: number
): Promise<{ sub: StreamServerOption[]; dub: StreamServerOption[] }> {
  const res = await fetch(
    `${HIANIME_BASE}/api/theme/episode/servers?episodeId=${hianimeEpId}`,
    {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    }
  );
  if (!res.ok) {
    throw new Error(`HiAnime servers HTTP ${res.status}`);
  }
  const json = (await res.json()) as { html?: string };
  const html = json.html ?? "";

  const parseBlock = (
    selector: string,
    mode: AudioMode
  ): StreamServerOption[] => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const block = doc.querySelector(selector);
    if (!block) return [];

    const options: StreamServerOption[] = [];
    block.querySelectorAll("[data-server-name][data-hash]").forEach((el, idx) => {
      const name = el.getAttribute("data-server-name")?.trim() || `Server ${idx + 1}`;
      const hash = el.getAttribute("data-hash")?.trim();
      const decodedUrl = hash ? decodeBase64Utf8(hash) : null;
      if (!decodedUrl || !decodedUrl.startsWith("http")) return;

      const isMegaPlay =
        name.toUpperCase() === "HD-1" || decodedUrl.includes("megaplay.buzz");

      options.push({
        id: `${mode}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx}`,
        name: isMegaPlay ? `${name} (MegaPlay · Ads)` : name,
        url: decodedUrl,
        mode,
        streamType: "embed",
        isDubConfirmed: mode === "dub",
      });
    });

    // Prioritize sandbox-safe ZokoStream/ZokoAnime servers first (popup/redirect-free),
    // keeping MegaPlay HD-1 as a last-resort backup since MegaPlay rejects iframe sandboxing.
    return options.sort((a, b) => {
      const rank = (srv: StreamServerOption) =>
        srv.url.includes("megaplay.buzz")
          ? 2
          : srv.name === "ZokoAnime"
            ? 0
            : 1;
      return rank(a) - rank(b);
    });
  };

  return {
    sub: parseBlock(".servers-sub", "sub"),
    dub: parseBlock(".servers-dub", "dub"),
  };
}
