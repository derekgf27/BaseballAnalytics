"use client";

import { RouteErrorPanel } from "@/components/shared/RouteErrorPanel";

export default function AnalystError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteErrorPanel error={error} retry={retry} homeHref="/analyst" homeLabel="Back to Dashboard" />;
}
