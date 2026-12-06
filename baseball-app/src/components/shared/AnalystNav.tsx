"use client";

import { Suspense, type ReactNode } from "react";
import { SidebarShell } from "./SidebarShell";
import { AnalystNavLinks, AnalystNavLinksFallback } from "./AnalystNavLinks";

export function AnalystNav({ footer }: { footer?: ReactNode }) {
  return (
    <SidebarShell
      title="Analyst"
      homeHref="/analyst"
      storageKey="analyst-sidebar-collapsed"
      navId="analyst-sidebar-nav"
      ariaLabel="Analyst navigation"
      footer={footer}
    >
      {(ctx) => (
        <Suspense fallback={<AnalystNavLinksFallback {...ctx} />}>
          <AnalystNavLinks {...ctx} />
        </Suspense>
      )}
    </SidebarShell>
  );
}
