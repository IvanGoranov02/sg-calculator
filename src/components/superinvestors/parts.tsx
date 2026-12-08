"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { CompanyLogo } from "@/components/company/CompanyIdentity";
import type { InvestorPhoto } from "@/lib/superinvestors/investors";
import { cn } from "@/lib/utils";

/** Portrait of an investor, or their initials on a colour of their own. */
export function InvestorAvatar({
  person,
  photo,
  size = 48,
  className,
}: {
  person: string;
  photo?: InvestorPhoto;
  size?: number;
  className?: string;
}) {
  const initials = person
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
  const hue = [...person].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 360, 7);
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ring-2 ring-background shadow-md", className)}
      style={{ width: size, height: size }}
    >
      {photo ? (
        <Image src={photo.src} alt={person} width={size * 2} height={size * 2} className="size-full object-cover" />
      ) : (
        <span
          className="flex size-full items-center justify-center font-semibold text-white"
          style={{
            fontSize: size * 0.36,
            background: `linear-gradient(135deg, hsl(${hue} 65% 50%), hsl(${(hue + 40) % 360} 70% 38%))`,
          }}
          aria-label={person}
        >
          {initials}
        </span>
      )}
    </span>
  );
}

/** Company logo by ticker; securities without one get the first letters of their name. */
export function SecurityLogo({ ticker, name, size = "sm" }: { ticker: string | null; name: string; size?: "xs" | "sm" | "md" }) {
  if (ticker) return <CompanyLogo symbol={ticker} size={size} />;
  const box = size === "xs" ? "size-6 text-[9px]" : size === "md" ? "size-10 text-xs" : "size-8 text-[10px]";
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-muted font-semibold text-muted-foreground ring-1 ring-border", box)} aria-hidden>
      {name.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 2).toUpperCase()}
    </span>
  );
}

/** A small trend line that draws itself in. */
export function Sparkline({ values, className, positive }: { values: number[]; className?: string; positive?: boolean }) {
  if (values.length < 2) return null;
  const w = 120;
  const h = 36;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / span) * (h - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const up = positive ?? values[values.length - 1]! >= values[0]!;
  const color = up ? "var(--series-green)" : "var(--series-red)";
  const id = `spark-${Math.round(values[0]! + values.length)}-${up ? "u" : "d"}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-9 w-full overflow-visible", className)} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.25} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} className="animate-rise" />
      <path d={d} fill="none" stroke={color} strokeWidth={1.75} pathLength={1} className="animate-draw" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** A number that counts up to its value when it first appears. */
export function CountUp({ value, format, duration = 900 }: { value: number; format: (n: number) => string; duration?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const span = reduced ? 0 : duration;
    const start = performance.now();
    const a = from.current;
    let frame = 0;
    const tick = (t: number) => {
      const k = span > 0 ? Math.min(1, (t - start) / span) : 1;
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * eased);
      if (k < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return <span className="tabular-nums">{format(shown)}</span>;
}

/** Signed percentage in green or red. */
export function SignedPct({ pct, className, digits = 1 }: { pct: number; className?: string; digits?: number }) {
  return (
    <span className={cn("tabular-nums", pct >= 0 ? "text-emerald-400" : "text-red-400", className)}>
      {pct >= 0 ? "+" : "−"}
      {Math.abs(pct * 100).toFixed(digits)}%
    </span>
  );
}

/** Staggered entrance: the n-th item starts a little after the one before. */
export function rise(n: number, step = 45): React.CSSProperties {
  return { animationDelay: `${Math.min(n, 16) * step}ms` };
}
