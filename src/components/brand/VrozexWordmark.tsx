import { vrozexMark, vrozexWordmark } from "@/components/brand/vrozexPaths";
import { cn } from "@/lib/utils";

type Props = {
  className?: string;
  /** Hide from the accessibility tree when a parent already names the brand. */
  decorative?: boolean;
};

function Mark({
  viewBox,
  path,
  className,
  decorative,
}: Props & { viewBox: string; path: string }) {
  return (
    <svg
      viewBox={viewBox}
      className={cn("inline-block shrink-0", className)}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Vrozex"}
      aria-hidden={decorative || undefined}
    >
      <path fill="currentColor" d={path} />
    </svg>
  );
}

/** Lowercase vrozex wordmark. Outlines, so it does not depend on the font being installed. */
export function VrozexWordmark({ className, decorative = false }: Props) {
  return <Mark viewBox={vrozexWordmark.viewBox} path={vrozexWordmark.path} className={className} decorative={decorative} />;
}

/** The wordmark's v, for the narrow sidebar rail. */
export function VrozexMark({ className, decorative = false }: Props) {
  return <Mark viewBox={vrozexMark.viewBox} path={vrozexMark.path} className={className} decorative={decorative} />;
}
