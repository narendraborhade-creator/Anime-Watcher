import { NextRequest, NextResponse } from "next/server";
import { AudioMode, StreamSourceResponse } from "@/lib/jikan";

const DEMO_HLS_URL = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";
const DEMO_MP4_URL =
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json(
      { error: "Invalid anime ID; expected numeric MyAnimeList ID." },
      { status: 400 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawEp = Number.parseInt(searchParams.get("ep") ?? "1", 10);
  const episode = Number.isFinite(rawEp) && rawEp > 0 ? rawEp : 1;
  const rawMode = searchParams.get("mode");
  const mode: AudioMode = rawMode === "dub" ? "dub" : "sub";
  const format = searchParams.get("format") === "hls" ? "hls" : "mp4";

  // Optional self-hosted streaming bridge (e.g. Consumet / AniWatch API)
  const customApiBase = process.env.ANIME_STREAM_API_URL?.trim();
  if (customApiBase) {
    try {
      const upstream = new URL(
        `/api/stream?malId=${id}&ep=${episode}&mode=${mode}`,
        customApiBase
      );
      const res = await fetch(upstream.toString(), {
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = (await res.json()) as Partial<StreamSourceResponse>;
        if (data.streamUrl) {
          return NextResponse.json({
            animeId: Number(id),
            episode,
            mode,
            provider: "custom-stream-api",
            streamUrl: data.streamUrl,
            streamType: data.streamType ?? "hls",
            subtitleLabel:
              mode === "sub" ? "Japanese Audio · English Sub" : "English Dub",
            message: `Resolved ${mode.toUpperCase()} stream from configured stream backend.`,
          } satisfies StreamSourceResponse);
        }
      }
    } catch {
      // Fall through cleanly to built-in preview stream when custom upstream is unavailable
    }
  }

  const streamType = format === "hls" ? "hls" : "mp4";
  const response: StreamSourceResponse = {
    animeId: Number(id),
    episode,
    mode,
    provider: "demo-preview",
    streamUrl: streamType === "hls" ? DEMO_HLS_URL : DEMO_MP4_URL,
    streamType,
    subtitleLabel:
      mode === "sub"
        ? "SUB Mode · Japanese Audio + English Subtitles"
        : "DUB Mode · English Dubbed Audio",
    message:
      "Preview stream active (Jikan provides metadata only). Set ANIME_STREAM_API_URL to connect a self-hosted Sub/Dub HLS provider.",
  };

  return NextResponse.json(response);
}
