"use client";

import { RouteErrorPanel } from "@/components/shared/RouteErrorPanel";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="px-4 py-6">
      <RouteErrorPanel error={error} retry={retry} homeHref="/" homeLabel="Go home" />
    </div>
  );
}
