"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import type { SidebarLinkContext } from "./SidebarShell";

export type PortalNavLink = { href: string; label: string; icon: LucideIcon; exact?: boolean };

/** Sidebar links for portals whose active state depends only on the path (coach, admin). */
export function PortalNavLinks({
  links,
  linkClassName,
  collapsed,
  onLinkClick,
}: SidebarLinkContext & { links: readonly PortalNavLink[]; linkClassName: string }) {
  const pathname = usePathname();
  return (
    <>
      {links.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            title={collapsed ? `Open menu — tap again for ${label}` : undefined}
            onClick={onLinkClick}
            className={`sidebar-link ${linkClassName}`}
            data-active={active ? "true" : undefined}
            aria-current={active ? "page" : undefined}
          >
            <span className="sidebar-icon" aria-hidden>
              <Icon className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <span className="sidebar-label">{label}</span>
          </Link>
        );
      })}
    </>
  );
}
