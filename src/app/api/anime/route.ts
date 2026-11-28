import { NextRequest, NextResponse } from "next/server";
import { AnimeFilter, AnimeSummary, fetchJikan, JikanError } from "@/lib/jikan";

interface JikanListResponse {
  data: AnimeSummary[];
  pagination?: {
    has_next_page?: boolean;
    last_visible_page?: number;
  };
}

const FILTER_MAP: Record<AnimeFilter, Record<string, string | number>> = {
  airing: { filter: "airing", limit: 24 },
  upcoming: { filter: "upcoming", limit: 24 },
  popular: { filter: "bypopularity", limit: 24 },
  top: { limit: 24 },
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";
  const rawFilter = (searchParams.get("filter") ?? "airing") as AnimeFilter;
  const filter: AnimeFilter = rawFilter in FILTER_MAP ? rawFilter : "airing";
  const pageParam = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;

  try {
    const payload = query
      ? await fetchJikan<JikanListResponse>("/anime", {
          q: query,
          limit: 24,
          page,
          sfw: "true",
          order_by: "popularity",
        })
      : await fetchJikan<JikanListResponse>("/top/anime", {
          ...FILTER_MAP[filter],
          page,
        });

    return NextResponse.json({
      data: payload.data ?? [],
      pagination: payload.pagination ?? null,
    });
  } catch (error) {
    const status = error instanceof JikanError ? error.status : 500;
    const message =
      error instanceof Error ? error.message : "Failed to fetch anime catalog";
    return NextResponse.json({ error: message, data: [] }, { status });
  }
}
