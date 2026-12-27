import { Snowflake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSnowfall } from "./SnowfallProvider";
import { cn } from "@/lib/utils";

interface SnowToggleProps {
  /** Render a compact text label alongside the icon (e.g. in the footer or mobile menu). */
  showLabel?: boolean;
  className?: string;
}

export function SnowToggle({ showLabel = false, className }: SnowToggleProps) {
  const { enabled, prefersReducedMotion, toggleSnow } = useSnowfall();

  const label = prefersReducedMotion
    ? "Snow paused (reduced motion)"
    : enabled
      ? "Turn snowfall off"
      : "Turn snowfall on";

  if (showLabel) {
    return (
      <Button
        variant="ghost"
        size="sm"
        onClick={toggleSnow}
        disabled={prefersReducedMotion}
        aria-label={label}
        aria-pressed={!prefersReducedMotion && enabled}
        title={label}
        className={cn(
          "gap-2 rounded-full border border-border/60 bg-card/45 px-3.5 text-xs font-medium backdrop-blur-md transition-colors hover:bg-card/75",
          !prefersReducedMotion && enabled ? "text-primary" : "text-muted-foreground",
          className,
        )}
      >
        <Snowflake
          className={cn(
            "h-3.5 w-3.5 transition-transform duration-300",
            !prefersReducedMotion && enabled && "rotate-45",
          )}
        />
        <span>{prefersReducedMotion ? "Snow paused" : enabled ? "Snow on" : "Snow off"}</span>
      </Button>
    );
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleSnow}
      disabled={prefersReducedMotion}
      aria-label={label}
      aria-pressed={!prefersReducedMotion && enabled}
      title={label}
      className={cn(
        "rounded-full transition-colors duration-200",
        !prefersReducedMotion && enabled
          ? "text-primary hover:bg-primary/10 hover:text-primary"
          : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      <Snowflake
        className={cn(
          "h-[1.15rem] w-[1.15rem] transition-transform duration-300",
          !prefersReducedMotion && enabled ? "scale-100 opacity-100" : "scale-90 opacity-60",
        )}
      />
    </Button>
  );
}
