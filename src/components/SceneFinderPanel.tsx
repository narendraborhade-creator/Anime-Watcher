"use client";

import Image from "next/image";
import { useState } from "react";
import { HudBrackets, HudSectionLabel } from "@/components/HudPrimitives";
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

/**
 * Optical frame-recognition HUD panel powered by Trace.moe.
 */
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
      <div className="hud-panel relative p-5">
        <HudBrackets tone="amber" />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 pb-3.5">
          <div>
            <HudSectionLabel code="OPTICAL.01" tone="amber">
              TRACE.MOE // FRAME SCANNER
            </HudSectionLabel>
            <h2 className="mt-1 text-lg font-bold uppercase tracking-wider text-white">
              Identify Anime from Screenshot
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hud-chamfer-sm border border-cyan-500/35 bg-[#05070f] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-200 transition hover:border-rose-400 hover:text-rose-300"
          >
            Close [X]
          </button>
        </div>

        <form
          onSubmit={(e) => void handleUrlSearch(e)}
          className="mt-4 flex flex-col gap-3 sm:flex-row"
        >
          <div className="flex flex-1 items-center border border-cyan-500/30 bg-[#05070f] px-3 focus-within:border-amber-300">
            <span
              aria-hidden="true"
              className="mr-2 font-mono text-xs font-bold text-amber-300"
            >
              &gt;_
            </span>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Paste anime screenshot image URL..."
              className="w-full bg-transparent py-2 font-mono text-xs text-[#e6f9ff] placeholder:text-[#56708c] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={searching}
            className="hud-chamfer-sm bg-amber-300 px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#05070f] transition hover:bg-cyan-300 disabled:opacity-50"
          >
            {searching ? "SCANNING..." : "Identify Frame"}
          </button>

          <label className="hud-chamfer-sm cursor-pointer border border-dashed border-cyan-400/60 bg-[#05070f] px-4 py-2 text-center font-mono text-xs font-semibold uppercase tracking-wider text-cyan-300 transition hover:border-cyan-300 hover:bg-cyan-400/10">
            Upload Capture
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </label>
        </form>

        {error && (
          <p className="mt-3 font-mono text-xs text-rose-300">
            ERR_SCAN // {error}
          </p>
        )}

        {matches.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {matches.map((match, idx) => (
              <div
                key={`${match.anilistId}-${match.episode}-${idx}`}
                className="relative flex items-center gap-3 border border-cyan-500/30 bg-[#05070f]/90 p-3"
              >
                <HudBrackets size="sm" tone="cyan" />
                {match.previewImage && (
                  <Image
                    src={match.previewImage}
                    alt={match.title}
                    width={96}
                    height={64}
                    className="h-16 w-24 shrink-0 border border-cyan-500/30 object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold uppercase tracking-wide text-white">
                    {match.title}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#8aa8c4]">
                    EP.{match.episode} · {formatTime(match.fromSeconds)} ·{" "}
                    <span className="font-bold text-emerald-300">
                      {match.similarity}% SYNC
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => onWatchMatch(match)}
                    className="hud-chamfer-sm mt-2 border border-cyan-400/50 bg-cyan-400/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-200 transition hover:bg-cyan-400 hover:text-[#05070f]"
                  >
                    ▶ Jump Ep {match.episode}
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
