"use client";

import { type ReactNode } from "react";
import { UserCog } from "lucide-react";
import { SidebarShell } from "./SidebarShell";
import { PortalNavLinks, type PortalNavLink } from "./PortalNavLinks";

const LINKS: readonly PortalNavLink[] = [{ href: "/admin/users", label: "Users", icon: UserCog }];

export function AdminNav({ footer }: { footer?: ReactNode }) {
  return (
    <SidebarShell
      title="Admin"
      homeHref="/admin/users"
      storageKey="admin-sidebar-collapsed"
      navId="admin-sidebar-nav"
      ariaLabel="Admin navigation"
      footer={footer}
    >
      {(ctx) => <PortalNavLinks {...ctx} links={LINKS} linkClassName="sidebar-link-admin" />}
    </SidebarShell>
  );
}
