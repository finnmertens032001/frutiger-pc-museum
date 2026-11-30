import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

// The museum is a WebGL (three.js) + Web Audio experience that reads window, localStorage and
// the canvas at load, so it is imported lazily and rendered only in the browser.
const MuseumApp = lazy(() => import("../components/MuseumApp"));

const TITLE = "Frutiger PC Museum — Walk-in Retro Computer Simulator";
const DESCRIPTION =
  "A first-person 3D museum hall of working retro computers: a 1996 Windows 95 PC, the Macintosh Plus, the iMac G3 and the iMac G4, each with a usable desktop, apps and games.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function MuseumLoading() {
  return (
    <div className="museum-loading flex h-screen w-screen items-center justify-center">
      <p className="text-sm tracking-wide">Loading the museum…</p>
    </div>
  );
}

function Index() {
  return (
    <div className="museum-root">
      <ClientOnly fallback={<MuseumLoading />}>
        <Suspense fallback={<MuseumLoading />}>
          <MuseumApp />
        </Suspense>
      </ClientOnly>
    </div>
  );
}
