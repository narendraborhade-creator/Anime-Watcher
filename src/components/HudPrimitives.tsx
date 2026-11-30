import type { ReactNode } from "react";

interface HudBracketsProps {
  /** Accent tone for the 4 corner targeting brackets. */
  tone?: "cyan" | "magenta" | "amber";
  /** Size class for each L-shaped corner bracket. */
  size?: "sm" | "md";
}

const BRACKET_TONE_CLASS: Record<NonNullable<HudBracketsProps["tone"]>, string> = {
  cyan: "border-cyan-400/75",
  magenta: "border-rose-500/75",
  amber: "border-amber-300/80",
};

/**
 * Renders 4 L-shaped HUD targeting brackets inside a `relative` container.
 */
export function HudBrackets({ tone = "cyan", size = "md" }: HudBracketsProps) {
  const colorClass = BRACKET_TONE_CLASS[tone];
  const dimClass = size === "sm" ? "h-2.5 w-2.5" : "h-3.5 w-3.5";

  return (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-0 ${dimClass} border-l-2 border-t-2 ${colorClass}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-0 top-0 ${dimClass} border-r-2 border-t-2 ${colorClass}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 ${dimClass} border-b-2 border-l-2 ${colorClass}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 right-0 ${dimClass} border-b-2 border-r-2 ${colorClass}`}
      />
    </>
  );
}

interface HudSectionLabelProps {
  /** Short machine-style telemetry prefix such as `SYS.01` or `DECK.02`. */
  code: string;
  children: ReactNode;
  tone?: "cyan" | "magenta" | "amber";
}

const LABEL_TONE_CLASS: Record<
  NonNullable<HudSectionLabelProps["tone"]>,
  string
> = {
  cyan: "text-cyan-300",
  magenta: "text-rose-400",
  amber: "text-amber-300",
};

/**
 * Monospace HUD telemetry eyebrow used above panels and sections.
 */
export function HudSectionLabel({
  code,
  children,
  tone = "cyan",
}: HudSectionLabelProps) {
  return (
    <p
      className={`font-mono text-[10px] font-semibold uppercase tracking-[0.22em] ${LABEL_TONE_CLASS[tone]}`}
    >
      <span className="opacity-60">{`// ${code} `}</span>
      {children}
    </p>
  );
}
