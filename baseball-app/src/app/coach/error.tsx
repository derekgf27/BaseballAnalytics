"use client";

import { RouteErrorPanel } from "@/components/shared/RouteErrorPanel";

export default function CoachError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteErrorPanel error={error} retry={retry} homeHref="/coach" homeLabel="Back to Coach home" />;
}
