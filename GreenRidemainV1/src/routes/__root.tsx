import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { createServerWaker } from "../lib/wake-server";
import { API_BASE_URL } from "../lib/ride-api";
import { Toaster } from "@/components/ui/sonner";

const wakeServer = createServerWaker(() => fetch(`${API_BASE_URL}/health`));

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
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

function ErrorComponent({ error, reset }: { error: any; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        {import.meta.env.DEV && error && (
          <div className="mt-4 max-h-60 overflow-auto rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-left font-mono text-xs text-destructive">
            <div className="font-bold">
              {error.name}: {error.message}
            </div>
            {error.stack && (
              <pre className="mt-2 text-[10px] opacity-80 whitespace-pre-wrap">{error.stack}</pre>
            )}
          </div>
        )}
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
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1.0, viewport-fit=cover",
      },
      { title: "GreenRide AI — LJ Campus Carpooling" },
      {
        name: "description",
        content:
          "Free daily carpooling exclusively for LJ University students. Share campus commutes, cut traffic, and track estimated CO2 savings.",
      },
      { name: "author", content: "GreenRide AI" },
      { property: "og:title", content: "GreenRide AI — LJ Campus Carpooling" },
      {
        property: "og:description",
        content:
          "Free campus ride sharing built for LJ University students. Roster-backed checks, boarding codes, and shared daily commutes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@GreenRideAI" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap",
      },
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
  const router = useRouter();

  // Start waking the API as soon as the app opens (or comes back to the front), so it is usually
  // ready by the time someone has typed their details. See lib/wake-server.ts.
  useEffect(() => {
    const wakeIfVisible = () => {
      if (document.visibilityState === "visible") void wakeServer();
    };
    wakeIfVisible();
    document.addEventListener("visibilitychange", wakeIfVisible);
    return () => document.removeEventListener("visibilitychange", wakeIfVisible);
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    void CapApp.addListener("backButton", ({ canGoBack }) => {
      const openDialog = document.querySelector<HTMLElement>(
        '[role="dialog"][data-state="open"], [data-radix-popper-content-wrapper]',
      );
      if (openDialog) {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }
      const path = window.location.pathname;
      const isRootTab =
        path === "/" ||
        path === "/login" ||
        path === "/student/dashboard" ||
        path === "/driver/dashboard" ||
        path === "/admin/dashboard";
      if (canGoBack && !isRootTab) {
        router.history.back();
      } else {
        void CapApp.exitApp();
      }
    }).then((h) => {
      handle = h;
    });
    return () => {
      if (handle) void handle.remove();
    };
  }, [router]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      {/* One toast container for the whole app: without it every toast() call was invisible. */}
      <Toaster position="top-center" richColors closeButton />
    </QueryClientProvider>
  );
}
