"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useIsClient } from "@/hooks/useIsClient";
import { useLocalStorageItem, writeLocalStorageItem } from "@/hooks/useLocalStorageItem";
import { PHONE_MEDIA_QUERY, TABLET_MEDIA_QUERY, useMediaQuery } from "@/hooks/useMediaQuery";
import { clubById, type ClubId } from "@/lib/clubs";
import { ClubSwitcher } from "./ClubSwitcher";

export type SidebarLinkContext = {
  /** Icon-only rail (desktop/tablet preference). Never true on phones. */
  collapsed: boolean;
  /** Put on every nav link: on the rail the first tap only expands; on phones it closes the drawer. */
  onLinkClick: (e: MouseEvent<HTMLAnchorElement>) => void;
};

/**
 * Portal sidebar. Tablet and desktop: a sidebar that collapses to an icon rail (stored per
 * portal; portrait tablets start collapsed). Phones: a top bar with a menu button that opens
 * the sidebar as a drawer. With `club`, a Mets | Leones switch sits under the title.
 */
export function SidebarShell({
  title,
  homeHref,
  storageKey,
  navId,
  ariaLabel,
  footer,
  club,
  children,
}: {
  title: string;
  homeHref: string;
  storageKey: string;
  navId: string;
  ariaLabel: string;
  footer?: ReactNode;
  /** Club picked for this session; omit to hide the club switch (e.g. demo, admin). */
  club?: ClubId;
  children: (ctx: SidebarLinkContext) => ReactNode;
}) {
  const pathname = usePathname();
  const prefsReady = useIsClient();
  const isPhone = useMediaQuery(PHONE_MEDIA_QUERY);
  const isTablet = useMediaQuery(TABLET_MEDIA_QUERY);
  const stored = useLocalStorageItem(storageKey);
  const collapsedPref = stored === null ? isTablet : stored === "true";
  const collapsed = prefsReady && !isPhone && collapsedPref;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPath, setDrawerPath] = useState(pathname);
  if (drawerPath !== pathname) {
    // Navigating closes the drawer.
    setDrawerPath(pathname);
    setDrawerOpen(false);
  }
  const showDrawer = isPhone && drawerOpen;

  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!showDrawer) return;
    closeButtonRef.current?.focus();
    const menuButton = menuButtonRef.current;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      menuButton?.focus();
    };
  }, [showDrawer]);

  const setCollapsed = (next: boolean) => writeLocalStorageItem(storageKey, String(next));
  const onLinkClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (collapsed) {
      e.preventDefault();
      setCollapsed(false);
    } else if (isPhone) {
      setDrawerOpen(false);
    }
  };

  return (
    <>
      <div className="sidebar-topbar">
        <button
          ref={menuButtonRef}
          type="button"
          className="sidebar-topbar-button"
          onClick={() => setDrawerOpen(true)}
          aria-expanded={showDrawer}
          aria-controls={navId}
          aria-label="Open menu"
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <Link href={homeHref} className="font-orbitron truncate text-sm font-semibold tracking-tight">
          {title}
        </Link>
        {club ? (
          <span className="ml-auto shrink-0 rounded-md border border-[var(--accent)]/50 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-[var(--accent)]">
            {clubById(club).shortName}
          </span>
        ) : null}
      </div>

      {showDrawer ? <div className="sidebar-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden /> : null}

      <aside
        className="sidebar"
        aria-label={ariaLabel}
        data-collapsed={collapsed ? "true" : undefined}
        data-drawer-open={showDrawer ? "true" : undefined}
        suppressHydrationWarning
      >
        <div className="flex items-center gap-0.5 border-b border-[var(--border)] p-2">
          {isPhone ? (
            <button
              ref={closeButtonRef}
              type="button"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[var(--text)] hover:bg-white/[0.06]"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
            >
              <span className="text-xl leading-none" aria-hidden>
                ×
              </span>
            </button>
          ) : (
            <button
              type="button"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[var(--text)] hover:bg-white/[0.06]"
              onClick={() => setCollapsed(!collapsedPref)}
              aria-expanded={!collapsed}
              aria-controls={navId}
              aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
              title={collapsed ? "Expand navigation" : "Collapse navigation"}
            >
              <span className="text-base leading-none" aria-hidden>
                {collapsed ? "›" : "‹"}
              </span>
            </button>
          )}
          <Link
            href={homeHref}
            title={collapsed ? `Open menu — tap again to go to ${title} home` : undefined}
            onClick={onLinkClick}
            className="font-orbitron flex min-w-0 flex-1 items-center gap-2 py-2 pl-0.5 text-sm font-semibold tracking-tight"
          >
            <span className="sidebar-label truncate">{title}</span>
          </Link>
        </div>
        {club ? <ClubSwitcher club={club} collapsed={collapsed} /> : null}
        <nav id={navId} className="flex min-h-0 flex-col gap-0.5 overflow-y-auto py-3">
          {children({ collapsed, onLinkClick })}
          {footer}
        </nav>
      </aside>
    </>
  );
}
