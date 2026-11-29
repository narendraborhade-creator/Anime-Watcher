"use client";

import Image from "next/image";
import { useState } from "react";
import { SceneMatch, searchSceneByTraceMoe } from "@/lib/publicApis";

interface SceneFinderPanelProps {
  onClose: () => void;
  onWatchMatch: (match: SceneMatch) => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function SceneFinderPanel({
  onClose,
  onWatchMatch,
}: SceneFinderPanelProps) {
  const [imageUrl, setImageUrl] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<SceneMatch[]>([]);

  const handleUrlSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrl.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const results = await searchSceneByTraceMoe({ imageUrl: imageUrl.trim() });
      setMatches(results);
      if (results.length === 0) {
        setError("No matching anime scenes found.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Trace.moe search failed."
      );
    } finally {
      setSearching(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSearching(true);
    setError(null);
    try {
      const results = await searchSceneByTraceMoe({ file });
      setMatches(results);
      if (results.length === 0) {
        setError("No matching anime scenes found.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Trace.moe upload search failed."
      );
    } finally {
      setSearching(false);
    }
  };

  return (
    <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-zinc-800 bg-zinc-900/75 p-5 shadow-2xl backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-400">
              Powered by Trace.moe · public-apis
            </p>
            <h2 className="text-base font-bold text-white">
              Find Anime from a Screenshot
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:border-zinc-700"
          >
            Close
          </button>
        </div>

        <form
          onSubmit={(e) => void handleUrlSearch(e)}
          className="mt-4 flex flex-col gap-3 sm:flex-row"
        >
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Paste anime screenshot image URL..."
            className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={searching}
            className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-orange-400 disabled:opacity-50"
          >
            {searching ? "Searching..." : "Identify Scene"}
          </button>
          <label className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-center text-xs font-semibold text-zinc-200 transition hover:border-orange-500/60">
            Upload Image
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </label>
        </form>

        {error && (
          <p className="mt-3 text-xs text-red-300">{error}</p>
        )}

        {matches.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {matches.map((match, idx) => (
              <div
                key={`${match.anilistId}-${match.episode}-${idx}`}
                className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-3"
              >
                {match.previewImage && (
                  <Image
                    src={match.previewImage}
                    alt={match.title}
                    width={96}
                    height={64}
                    className="h-16 w-24 shrink-0 rounded-lg object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-white">
                    {match.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Ep {match.episode} · {formatTime(match.fromSeconds)} ·{" "}
                    <span className="text-emerald-400">
                      {match.similarity}% match
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => onWatchMatch(match)}
                    className="mt-2 rounded-lg bg-orange-500/20 px-2.5 py-1 text-[11px] font-semibold text-orange-300 ring-1 ring-orange-500/40 hover:bg-orange-500/30"
                  >
                    ▶ Watch Ep {match.episode}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
