import { NextRequest, NextResponse } from "next/server";
import {
  AnimeSummary,
  buildFallbackEpisodes,
  EpisodeItem,
  fetchJikan,
  JikanError,
} from "@/lib/jikan";

interface JikanAnimeDetailResponse {
  data: AnimeSummary;
}

interface JikanEpisodesResponse {
  data: EpisodeItem[];
  pagination?: {
    has_next_page?: boolean;
    last_visible_page?: number;
  };
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json(
      { error: "Invalid anime ID; expected numeric MyAnimeList ID." },
      { status: 400 }
    );
  }

  try {
    const [detailResult, episodesResult] = await Promise.allSettled([
      fetchJikan<JikanAnimeDetailResponse>(`/anime/${id}/full`),
      fetchJikan<JikanEpisodesResponse>(`/anime/${id}/episodes`),
    ]);

    if (detailResult.status === "rejected") {
      throw detailResult.reason;
    }

    const anime = detailResult.value.data;
    const rawEpisodes =
      episodesResult.status === "fulfilled" ? episodesResult.value.data : [];

    const episodes =
      rawEpisodes && rawEpisodes.length > 0
        ? rawEpisodes
        : buildFallbackEpisodes(anime.episodes);

    return NextResponse.json({
      anime,
      episodes,
      usingFallbackEpisodes: !rawEpisodes || rawEpisodes.length === 0,
    });
  } catch (error) {
    const status = error instanceof JikanError ? error.status : 500;
    const message =
      error instanceof Error ? error.message : "Failed to fetch anime details";
    return NextResponse.json({ error: message }, { status });
  }
}
