/**
 * Analyst sidebar nav — single source of truth for href, label, icon (order matches UI).
 * Used by AnalystNav and AnalystBreadcrumbs so the first breadcrumb matches the sidebar section.
 */
import {
  ChartColumn,
  ChartLine,
  ClipboardList,
  Crosshair,
  FileText,
  LayoutDashboard,
  MessageSquare,
  Scale,
  Swords,
  Users,
  type LucideIcon,
} from "lucide-react";

export type AnalystNavLink = { readonly href: string; readonly label: string; readonly icon: LucideIcon };

export const ANALYST_NAV_LINKS: readonly AnalystNavLink[] = [
  { href: "/analyst", label: "Dashboard", icon: LayoutDashboard },
  { href: "/analyst/games", label: "Games", icon: Swords },
  { href: "/analyst/lineup", label: "Lineup", icon: ClipboardList },
  { href: "/analyst/roster", label: "Roster", icon: Users },
  { href: "/analyst/opponents", label: "Opponents", icon: Crosshair },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/analyst/stats", label: "Stats", icon: ChartLine },
  { href: "/analyst/compare-players", label: "Compare players", icon: Scale },
  { href: "/analyst/charts", label: "Charts", icon: ChartColumn },
  { href: "/analyst/assistant", label: "Assistant", icon: MessageSquare },
] as const;

/** Opponent roster uses `/analyst/roster?opponentTeam=…` — treat as Opponents section, not club Roster. */
export function opponentTeamFromSearchParams(
  searchParams: Pick<URLSearchParams, "get"> | null | undefined
): string | null {
  const raw = searchParams?.get("opponentTeam");
  if (!raw?.trim()) return null;
  try {
    return decodeURIComponent(raw.trim());
  } catch {
    return raw.trim();
  }
}

export function isOpponentRosterContext(
  pathname: string,
  searchParams: Pick<URLSearchParams, "get"> | null | undefined
): boolean {
  return pathname === "/analyst/roster" && opponentTeamFromSearchParams(searchParams) != null;
}

/** Sidebar active state — mirrors breadcrumb section for opponent roster. */
export function isAnalystNavLinkActive(
  linkHref: string,
  pathname: string,
  searchParams: Pick<URLSearchParams, "get"> | null | undefined
): boolean {
  if (linkHref === "/analyst") return pathname === "/analyst";

  if (isOpponentRosterContext(pathname, searchParams)) {
    if (linkHref === "/analyst/roster") return false;
    if (linkHref === "/analyst/opponents") return true;
  }

  return pathname === linkHref || pathname.startsWith(`${linkHref}/`);
}

/**
 * The sidebar section for this path: longest matching nav href (same idea as AnalystNav active state).
 */
export function analystNavSectionForPath(
  pathname: string,
  searchParams?: Pick<URLSearchParams, "get"> | null
): AnalystNavLink | null {
  if (isOpponentRosterContext(pathname, searchParams)) {
    return ANALYST_NAV_LINKS.find((l) => l.href === "/analyst/opponents") ?? null;
  }

  const sorted = [...ANALYST_NAV_LINKS].sort((a, b) => b.href.length - a.href.length);
  for (const link of sorted) {
    if (link.href === "/analyst") {
      if (pathname === "/analyst") return link;
      continue;
    }
    if (pathname === link.href || pathname.startsWith(`${link.href}/`)) return link;
  }
  return null;
}
