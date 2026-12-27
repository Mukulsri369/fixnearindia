import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { MotionConfig } from "framer-motion";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { ThemeProvider } from "@/components/ThemeProvider";
import { SnowfallProvider } from "@/components/SnowfallProvider";
import { SnowfallOverlay } from "@/components/SnowfallOverlay";
import { GlassSpecularTracker, WinterAmbientOrbs } from "@/components/GlassSpecularTracker";
import { LanguageProvider } from "@/components/LanguageProvider";
import { AuthProvider } from "@/hooks/use-auth";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Toaster } from "@/components/ui/sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="animate-page-enter max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    console.error("Route error boundary:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="animate-page-enter max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "FixNear India — Trusted Electronics Repair Technicians" },
      { name: "description", content: "Connect with verified electronics repair technicians near you in India. Laptops, ACs, TVs, washing machines, and more." },
      { name: "author", content: "FixNear India" },
      { property: "og:title", content: "FixNear India — Trusted Electronics Repair Technicians" },
      { property: "og:description", content: "Connect with verified electronics repair technicians near you in India. Laptops, ACs, TVs, washing machines, and more." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@FixNearIndia" },
      { name: "twitter:title", content: "FixNear India — Trusted Electronics Repair Technicians" },
      { name: "twitter:description", content: "Connect with verified electronics repair technicians near you in India. Laptops, ACs, TVs, washing machines, and more." },
      { property: "og:image", content: "/images/hero-technician.jpg" },
      { name: "twitter:image", content: "/images/hero-technician.jpg" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <SnowfallProvider>
            <LanguageProvider>
              <AuthProvider>
                <div className="relative flex min-h-screen flex-col">
                  <WinterAmbientOrbs />
                  <GlassSpecularTracker />
                  <SnowfallOverlay />
                  <Header />
                  <main className="relative z-10 flex-1 pt-16">
                    <div key={pathname} className="animate-page-enter">
                      <Outlet />
                    </div>
                  </main>
                  <Footer />
                </div>
                <Toaster />
              </AuthProvider>
            </LanguageProvider>
          </SnowfallProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}
