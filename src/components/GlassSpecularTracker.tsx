import { useEffect } from "react";

/**
 * Lightweight desktop-only specular sheen tracker for `.glass-card` surfaces.
 * Automatically disabled on touch devices and when prefers-reduced-motion is enabled.
 */
export function GlassSpecularTracker() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!finePointer.matches || reducedMotion.matches) return;

    let rafId = 0;
    let activeCard: HTMLElement | null = null;
    let lastX = 0;
    let lastY = 0;

    const clearActive = () => {
      if (activeCard) {
        activeCard.removeAttribute("data-glass-hovered");
        activeCard = null;
      }
    };

    const flush = () => {
      rafId = 0;
      const el = document.elementFromPoint(lastX, lastY);
      const card = el instanceof Element ? (el.closest(".glass-card") as HTMLElement | null) : null;

      if (card !== activeCard) {
        clearActive();
        activeCard = card;
        if (activeCard) {
          activeCard.setAttribute("data-glass-hovered", "true");
        }
      }

      if (activeCard) {
        const rect = activeCard.getBoundingClientRect();
        const x = Math.round(lastX - rect.left);
        const y = Math.round(lastY - rect.top);
        activeCard.style.setProperty("--glass-mx", `${x}px`);
        activeCard.style.setProperty("--glass-my", `${y}px`);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      lastX = e.clientX;
      lastY = e.clientY;
      if (!rafId) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const onPointerLeave = () => clearActive();
    const onMotionChange = () => {
      if (reducedMotion.matches) clearActive();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave, { passive: true });
    reducedMotion.addEventListener?.("change", onMotionChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      clearActive();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      reducedMotion.removeEventListener?.("change", onMotionChange);
    };
  }, []);

  return null;
}

/**
 * Three ultra-soft ambient winter glow orbs behind the main canvas
 * so frosted glass cards have richer tonal depth to refract in light and dark modes.
 */
export function WinterAmbientOrbs() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      <div className="winter-ambient-orb winter-ambient-orb-1" />
      <div className="winter-ambient-orb winter-ambient-orb-2" />
      <div className="winter-ambient-orb winter-ambient-orb-3" />
    </div>
  );
}
