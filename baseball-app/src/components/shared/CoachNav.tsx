"use client";

import { type ReactNode } from "react";
import { ChartLine, CircleDot, ClipboardList, Crosshair, LayoutDashboard, Users } from "lucide-react";
import { SidebarShell } from "./SidebarShell";
import { PortalNavLinks, type PortalNavLink } from "./PortalNavLinks";

const LINKS: readonly PortalNavLink[] = [
  { href: "/coach", label: "Today", icon: LayoutDashboard, exact: true },
  { href: "/coach/matchup", label: "Matchup", icon: Crosshair },
  { href: "/coach/pitch-tracker", label: "Pitch tracker", icon: CircleDot },
  { href: "/coach/players", label: "Players", icon: Users },
  { href: "/coach/lineup", label: "Lineup", icon: ClipboardList },
  { href: "/coach/stats", label: "Stats", icon: ChartLine },
];

export function CoachNav({ footer }: { footer?: ReactNode }) {
  return (
    <SidebarShell
      title="Coach"
      homeHref="/coach"
      storageKey="coach-sidebar-collapsed"
      navId="coach-sidebar-nav"
      ariaLabel="Coach navigation"
      footer={footer}
    >
      {(ctx) => <PortalNavLinks {...ctx} links={LINKS} linkClassName="sidebar-link-coach" />}
    </SidebarShell>
  );
}
