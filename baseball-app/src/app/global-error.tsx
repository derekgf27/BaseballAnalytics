"use client";

import "./globals.css";
import { RouteErrorPanel } from "@/components/shared/RouteErrorPanel";
import { APP_NAME } from "@/lib/appBrand";

/** Replaces the root layout when the layout itself fails, so it brings its own document. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" data-theme="dark">
      <body className="min-h-screen bg-[var(--bg-base)] px-4 py-6 text-[var(--text)] antialiased">
        <title>{`Error · ${APP_NAME}`}</title>
        <RouteErrorPanel error={error} retry={retry} homeHref="/" homeLabel="Go home" />
      </body>
    </html>
  );
}
