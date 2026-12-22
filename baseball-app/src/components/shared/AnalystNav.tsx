"use client";

import { Suspense, type ReactNode } from "react";
import { SidebarShell } from "./SidebarShell";
import type { ClubId } from "@/lib/clubs";
import { AnalystNavLinks, AnalystNavLinksFallback } from "./AnalystNavLinks";

export function AnalystNav({ footer, club }: { footer?: ReactNode; club?: ClubId }) {
  return (
    <SidebarShell
      title="Analyst"
      homeHref="/analyst"
      storageKey="analyst-sidebar-collapsed"
      navId="analyst-sidebar-nav"
      ariaLabel="Analyst navigation"
      footer={footer}
      club={club}
    >
      {(ctx) => (
        <Suspense fallback={<AnalystNavLinksFallback {...ctx} />}>
          <AnalystNavLinks {...ctx} />
        </Suspense>
      )}
    </SidebarShell>
  );
}
