import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const STORAGE_KEY = "fixnear-snow-enabled";

interface SnowfallContextValue {
  /** User preference (persisted to localStorage). */
  enabled: boolean;
  /** Whether the OS/browser requests reduced motion. */
  prefersReducedMotion: boolean;
  /** Whether snowfall should actually animate right now. */
  isActive: boolean;
  setEnabled: (enabled: boolean) => void;
  toggleSnow: () => void;
}

const SnowfallContext = createContext<SnowfallContextValue | undefined>(undefined);

function getInitialEnabled(): boolean {
  if (typeof window === "undefined") return true;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "false") return false;
  if (stored === "true") return true;
  return true;
}

export function SnowfallProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabledState] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    setEnabledState(getInitialEnabled());

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };

    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  const setEnabled = (value: boolean) => {
    setEnabledState(value);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, String(value));
    }
  };

  const toggleSnow = () => {
    setEnabled(!enabled);
  };

  const value: SnowfallContextValue = {
    enabled,
    prefersReducedMotion,
    isActive: enabled && !prefersReducedMotion,
    setEnabled,
    toggleSnow,
  };

  return <SnowfallContext.Provider value={value}>{children}</SnowfallContext.Provider>;
}

export function useSnowfall() {
  const context = useContext(SnowfallContext);
  if (!context) {
    throw new Error("useSnowfall must be used within a SnowfallProvider");
  }
  return context;
}
