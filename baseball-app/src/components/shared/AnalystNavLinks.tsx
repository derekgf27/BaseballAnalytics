"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ANALYST_NAV_LINKS, isAnalystNavLinkActive } from "@/lib/analystNavLinks";
import type { SidebarLinkContext } from "./SidebarShell";

type AnalystNavLinksProps = SidebarLinkContext;

export function AnalystNavLinksFallback({ collapsed, onLinkClick }: AnalystNavLinksProps) {
  return (
    <>
      {ANALYST_NAV_LINKS.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          title={collapsed ? `Open menu — tap again for ${label}` : undefined}
          onClick={onLinkClick}
          className="sidebar-link sidebar-link-analyst"
        >
          <span className="sidebar-icon" aria-hidden>
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <span className="sidebar-label">{label}</span>
        </Link>
      ))}
    </>
  );
}

export function AnalystNavLinks({ collapsed, onLinkClick }: AnalystNavLinksProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return (
    <>
      {ANALYST_NAV_LINKS.map(({ href, label, icon: Icon }) => {
        const active = isAnalystNavLinkActive(href, pathname, searchParams);
        return (
          <Link
            key={href}
            href={href}
            title={collapsed ? `Open menu — tap again for ${label}` : undefined}
            onClick={onLinkClick}
            className="sidebar-link sidebar-link-analyst"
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
