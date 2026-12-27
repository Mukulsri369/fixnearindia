import { cn } from "@/lib/utils";

interface BrandMarkProps {
  compact?: boolean;
  className?: string;
}

export function BrandMark({ compact = false, className }: BrandMarkProps) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap", className)}>
      <span className="brand-badge relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl text-primary-foreground transition-transform duration-300 ease-out group-hover:scale-[1.04]">
        <span
          className="brand-badge-sheen pointer-events-none absolute inset-0"
          aria-hidden="true"
        />
        <svg
          viewBox="0 0 24 24"
          className="relative h-[1.2rem] w-[1.2rem] drop-shadow-[0_1px_1px_rgba(0,0,0,0.22)]"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M14.7 6.3a4.2 4.2 0 0 0-5.4 5.4l-4.5 4.5a1.9 1.9 0 1 0 2.7 2.7l4.5-4.5a4.2 4.2 0 0 0 5.4-5.4l-2.1 2.1-2.7-2.7 2.1-2.1Z"
            fill="currentColor"
            fillOpacity="0.96"
          />
          <circle cx="17.8" cy="17.8" r="2.2" fill="currentColor" fillOpacity="0.82" />
          <path
            d="M17.8 14.3v1.2M17.8 20.1v1.2M14.3 17.8h1.2M20.1 17.8h1.2"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeOpacity="0.72"
          />
        </svg>
      </span>
      <span className="flex items-baseline gap-1.5 leading-none">
        <span
          className={cn(
            "font-display font-extrabold tracking-[-0.035em] text-foreground",
            compact ? "text-[1.15rem]" : "text-[1.28rem]",
          )}
        >
          Fix<span className="brand-wordmark-accent">Near</span>
        </span>
        <span
          className={cn(
            "font-display text-[0.625rem] font-semibold uppercase tracking-[0.2em] text-muted-foreground",
            compact ? "inline" : "hidden sm:inline",
          )}
        >
          India
        </span>
      </span>
    </span>
  );
}
