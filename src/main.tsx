import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { QueryClientProvider } from "@tanstack/react-query"
import { createBrowserRouter, Navigate } from "react-router"
import { RouterProvider } from "react-router/dom"

import "./index.css"
import { AppRoot } from "@/components/layout/app-root"
import { AppShell } from "@/components/layout/app-shell"
import { EditorGate } from "@/components/layout/editor-gate"
import { MusicPageLayout } from "@/components/layout/home-tabs-layout"
import { Spinner } from "@/components/ui/spinner"
import { setLanguage } from "@/lib/i18n"
import { installIosSafeArea } from "@/lib/ios-safe-area"
import { queryClient } from "@/lib/queries"
import { registerServiceWorker } from "@/lib/service-worker"
import { applyTheme, systemMode } from "@/lib/theme/apply"
import { themeConfig } from "@/lib/theme/use-theme"
import { HomePage } from "@/pages/home"
import { NotFoundPage, NotReadyPage } from "@/pages/not-ready"
import { isIosStandalone, usePwa } from "@/stores/pwa"
import { useSettings } from "@/stores/settings"

const settings = useSettings.getState()

if (isIosStandalone) installIosSafeArea()

// Apply the theme and language before the first render so nothing flashes.
applyTheme(
  themeConfig(settings),
  settings.themeMode === "system" ? systemMode() : settings.themeMode
)
void setLanguage(settings.lang)

// Opening the bare site lands on the page the viewer chose as their default.
if (
  window.location.pathname === "/" &&
  !window.location.hash &&
  settings.defaultOpen !== "home"
) {
  window.history.replaceState(null, "", `/${settings.defaultOpen}`)
}

/** Routes of the previous UI that have not been rebuilt yet. */
const PENDING_ROUTES = ["/scripteditor", "/scriptmanager", "/relaybot"]

const router = createBrowserRouter([
  {
    element: <AppRoot />,
    HydrateFallback: () => (
      <div
        role="status"
        className="flex min-h-svh items-center justify-center gap-3"
      >
        <Spinner /> Loading Holodex…
      </div>
    ),
    children: [
      // A full-window application of its own, so outside the app shell.
      {
        path: "/multiview/:layout?",
        lazy: async () => ({
          Component: (await import("@/pages/multiview")).default,
        }),
      },
      // Also a full window: editing wants the room, and the video's own audio.
      {
        path: "/edit/video/:id/:tab?",
        lazy: async () => ({
          Component: (await import("@/pages/edit-video")).default,
        }),
      },
      {
        element: <AppShell />,
        children: [
          { path: "/", element: <HomePage /> },
          { path: "/home", element: <Navigate to="/" replace /> },
          { path: "/favorites", element: <HomePage favorites /> },
          {
            path: "/watch/:id?",
            lazy: async () => ({
              Component: (await import("@/pages/watch")).default,
            }),
          },
          {
            path: "/tlclient",
            lazy: async () => ({
              Component: (await import("@/pages/tlclient")).default,
            }),
          },
          {
            path: "/channel",
            lazy: async () => ({
              Component: (await import("@/pages/channels")).default,
            }),
          },
          { path: "/channels", element: <Navigate to="/channel" replace /> },
          {
            path: "/org/:org/channels",
            lazy: async () => ({
              Component: (await import("@/pages/channels")).default,
            }),
          },
          {
            path: "/channel/:id/:tab?",
            lazy: async () => ({
              Component: (await import("@/pages/channel")).default,
            }),
          },
          {
            path: "/search",
            lazy: async () => ({
              Component: (await import("@/pages/search")).default,
            }),
          },
          {
            path: "/playlist",
            lazy: async () => ({
              Component: (await import("@/pages/playlists")).default,
            }),
          },
          {
            path: "/playlist/:id",
            lazy: async () => ({
              Component: (await import("@/pages/playlist")).default,
            }),
          },
          // The previous UI's addresses. It had already turned everyone's
          // library of saved videos into a playlist.
          { path: "/playlists", element: <Navigate to="/playlist" replace /> },
          { path: "/library", element: <Navigate to="/playlist" replace /> },
          { path: "/music", element: <Navigate to="/#music" replace /> },
          {
            path: "/music/org/:org",
            lazy: async () => ({
              Component: (await import("@/pages/music/home")).default,
            }),
          },
          {
            path: "/music/favorites",
            lazy: async () => ({
              Component: (await import("@/pages/music/home")).MusicFavorites,
            }),
          },
          { path: "/music/radios", element: <Navigate to="/#radio" replace /> },
          {
            path: "/music/playlists",
            element: <Navigate to="/#playlists" replace />,
          },
          {
            element: <MusicPageLayout />,
            children: [
              {
                path: "/music/search",
                lazy: async () => ({
                  Component: (await import("@/pages/music/search")).default,
                }),
              },
              {
                path: "/music/liked",
                lazy: async () => ({
                  Component: (await import("@/pages/music/home")).MusicLiked,
                }),
              },
              {
                path: "/music/browse/:type",
                lazy: async () => ({
                  Component: (await import("@/pages/music/home")).MusicBrowse,
                }),
              },
              {
                path: "/music/playlist/:id",
                lazy: async () => ({
                  Component: (await import("@/pages/music/playlist"))
                    .MusicPlaylistPage,
                }),
              },
              {
                path: "/music/radio/:id",
                lazy: async () => ({
                  Component: (await import("@/pages/music/radio"))
                    .MusicRadioPage,
                }),
              },
            ],
          },
          // Unlinked: crew members build their About page card here.
          {
            path: "/about/crew-card",
            lazy: async () => ({
              Component: (await import("@/pages/crew-card")).default,
            }),
          },
          {
            path: "/about/:section?",
            lazy: async () => ({
              Component: (await import("@/pages/about")).default,
            }),
          },
          // The extensions page of the previous UI now lives on About.
          {
            path: "/extension",
            element: <Navigate to="/about/extensions" replace />,
          },
          // The previous UI's address, which links in the wild still use.
          {
            path: "/addChannel",
            lazy: async () => ({
              Component: (await import("@/pages/channel-request")).default,
            }),
          },
          // Also the previous UI's address, which the Discord bot hands out.
          {
            path: "/add_placeholder",
            lazy: async () => ({
              Component: (await import("@/pages/add-placeholder")).default,
            }),
          },
          // Dev-only: the constant condition lets the build drop the page.
          ...(import.meta.env.DEV
            ? [
                {
                  path: "/dev/icons",
                  lazy: async () => {
                    console.log("[icons] route matched, importing page...")
                    const mod = await import("@/pages/dev-icons")
                    console.log("[icons] page module loaded")
                    return { Component: mod.default }
                  },
                },
              ]
            : []),
          // Editors and admins only; the gate loads the pages on demand.
          { path: "/editor/*", element: <EditorGate /> },
          {
            path: "/settings",
            lazy: async () => ({
              Component: (await import("@/pages/settings")).default,
            }),
          },
          {
            path: "/login",
            lazy: async () => ({
              Component: (await import("@/pages/login")).default,
            }),
          },
          ...PENDING_ROUTES.map((path) => ({
            path,
            element: <NotReadyPage />,
          })),
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
])

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>
)

// After loading, so that filling its cache does not hold up the first page.
window.addEventListener("load", () => {
  void registerServiceWorker(() => usePwa.setState({ updateReady: true }))
})
