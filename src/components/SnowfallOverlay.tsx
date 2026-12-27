import { useEffect, useRef } from "react";
import { useTheme } from "./ThemeProvider";
import { useSnowfall } from "./SnowfallProvider";

interface Flake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  speedX: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  opacity: number;
  layer: 0 | 1 | 2;
  rotation: number;
  spin: number;
  isCrystal: boolean;
}

function createFlake(width: number, height: number, randomY: boolean): Flake {
  const roll = Math.random();
  const layer: 0 | 1 | 2 = roll < 0.5 ? 0 : roll < 0.84 ? 1 : 2;

  const radius =
    layer === 0
      ? 1.1 + Math.random() * 1.4
      : layer === 1
        ? 2.2 + Math.random() * 2.0
        : 3.6 + Math.random() * 2.8;

  const speedY =
    layer === 0
      ? 14 + Math.random() * 16
      : layer === 1
        ? 26 + Math.random() * 22
        : 40 + Math.random() * 28;

  const opacity =
    layer === 0
      ? 0.28 + Math.random() * 0.24
      : layer === 1
        ? 0.42 + Math.random() * 0.28
        : 0.55 + Math.random() * 0.28;

  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -radius * 3,
    radius,
    speedY,
    speedX: (Math.random() - 0.5) * (layer === 0 ? 8 : layer === 1 ? 14 : 20),
    swayAmp: layer === 0 ? 8 : layer === 1 ? 16 : 26,
    swayFreq: 0.35 + Math.random() * 0.45,
    swayPhase: Math.random() * Math.PI * 2,
    opacity,
    layer,
    rotation: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.8,
    isCrystal: layer === 2 && Math.random() < 0.45,
  };
}

function drawCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  color: string,
  alpha: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.85, radius * 0.16);
  ctx.lineCap = "round";

  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.58);
    ctx.lineTo(-radius * 0.28, -radius * 0.8);
    ctx.moveTo(0, -radius * 0.58);
    ctx.lineTo(radius * 0.28, -radius * 0.8);
    ctx.stroke();
  }

  ctx.restore();
}

export function SnowfallOverlay() {
  const { isActive } = useSnowfall();
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef(theme);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!isActive) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const flakeCount = width < 640 ? 34 : width < 1024 ? 50 : 68;
    const flakes: Flake[] = Array.from({ length: flakeCount }, () =>
      createFlake(width, height, true),
    );

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let paused = document.hidden;

    const render = (now: number) => {
      if (paused) {
        rafId = 0;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      const isDark = themeRef.current === "dark";
      const crystalColor = isDark ? "rgba(224, 242, 255, 1)" : "rgba(125, 178, 224, 1)";

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speedY * dt;
        f.x += (f.speedX + Math.sin(elapsed * f.swayFreq + f.swayPhase) * f.swayAmp) * dt;
        f.rotation += f.spin * dt;

        if (f.y > height + f.radius * 4) {
          flakes[i] = createFlake(width, height, false);
          continue;
        }
        if (f.x < -f.radius * 4) f.x = width + f.radius * 3;
        if (f.x > width + f.radius * 4) f.x = -f.radius * 3;

        if (f.isCrystal) {
          drawCrystal(
            ctx,
            f.x,
            f.y,
            f.radius * 1.15,
            f.rotation,
            crystalColor,
            isDark ? f.opacity * 0.72 : f.opacity * 0.52,
          );
        } else {
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 1.6);
          if (isDark) {
            grad.addColorStop(0, `rgba(240, 248, 255, ${f.opacity})`);
            grad.addColorStop(0.5, `rgba(186, 224, 255, ${f.opacity * 0.55})`);
            grad.addColorStop(1, "rgba(186, 224, 255, 0)");
          } else {
            // Soft frost-blue halo with crisp white core so flakes remain legible on light glass surfaces.
            grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.95, f.opacity * 1.15)})`);
            grad.addColorStop(0.55, `rgba(130, 180, 228, ${f.opacity * 0.42})`);
            grad.addColorStop(1, "rgba(130, 180, 228, 0)");
          }

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    const handleVisibility = () => {
      paused = document.hidden;
      if (!paused && !rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(render);
      }
    };

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);

    if (!paused) {
      rafId = window.requestAnimationFrame(render);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibility);
      ctx.clearRect(0, 0, width, height);
    };
  }, [isActive]);

  if (!isActive) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 select-none"
    />
  );
}
