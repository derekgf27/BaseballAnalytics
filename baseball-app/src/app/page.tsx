import Link from "next/link";
import { ArrowRight, Check, ChartColumn, ClipboardList, UserCog, type LucideIcon } from "lucide-react";
import {
  canSeeAdminPortal,
  canSeeAnalystPortal,
  canSeeCoachPortal,
} from "@/lib/auth/roles";
import { isAuthEnforced } from "@/lib/auth/flags";
import { getSessionWithRole } from "@/lib/auth/session";
import { SidebarAuthSession } from "@/components/auth/SidebarAuthSession";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { BaseballMark } from "@/components/shared/BaseballMark";
import { APP_NAME, APP_TAGLINE } from "@/lib/appBrand";
import { DemoTourPanel } from "@/components/demo/DemoTourPanel";

type Portal = {
  key: "analyst" | "coach" | "admin";
  href: string;
  title: string;
  icon: LucideIcon;
  summary: string;
  features: string[];
  ring: string;
};

const PORTALS: Portal[] = [
  {
    key: "analyst",
    href: "/analyst",
    title: "Analyst",
    icon: ChartColumn,
    summary: "Score games and dig into the numbers.",
    features: ["Record games pitch by pitch", "Build lineups and manage the roster", "Stats, charts and scouting reports"],
    ring: "focus-visible:ring-[var(--accent)]",
  },
  {
    key: "coach",
    href: "/coach",
    title: "Coach",
    icon: ClipboardList,
    summary: "Everything you need in the dugout.",
    features: ["Today's lineup and matchups", "Live pitch tracker for the iPad", "Player cards and hot/cold trends"],
    ring: "focus-visible:ring-[var(--accent-coach)]",
  },
  {
    key: "admin",
    href: "/admin/users",
    title: "Admin",
    icon: UserCog,
    summary: "Accounts and access.",
    features: ["Add and remove users", "Assign analyst, coach or admin roles"],
    ring: "focus-visible:ring-violet-500",
  },
];

export default async function Home() {
  const authOn = isAuthEnforced();
  const session = authOn ? await getSessionWithRole() : null;
  const visible = {
    analyst: !authOn || canSeeAnalystPortal(session?.role ?? null),
    coach: !authOn || canSeeCoachPortal(session?.role ?? null),
    admin: authOn && canSeeAdminPortal(session?.role ?? null),
  };
  const portals = PORTALS.filter((p) => visible[p.key]);

  return (
    <div className="home-page flex min-h-screen flex-col bg-[var(--bg-base)]">
      <div className="relative z-10 flex items-center justify-end gap-3 px-4 pt-4 sm:px-6">
        <ThemeToggle variant="bar" />
        {authOn && session ? <SidebarAuthSession variant="bar" /> : null}
      </div>

      <header className="shrink-0 px-4 pb-8 pt-10 text-center sm:pt-16">
        <div className="home-icon-pulse inline-flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[var(--accent)]/40 bg-[var(--bg-card)] text-[var(--accent)] shadow-[0_0_24px_var(--accent)]">
          <BaseballMark className="h-8 w-8" />
        </div>
        <h1 className="home-title-glow mt-5 text-3xl font-semibold normal-case text-[var(--text)] sm:text-4xl">
          {APP_NAME}
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)] sm:text-base">{APP_TAGLINE}</p>
      </header>

      <DemoTourPanel />

      <nav
        aria-label="Choose a portal"
        className={`mx-auto grid w-full gap-4 px-4 pb-12 sm:gap-6 ${
          portals.length >= 3 ? "max-w-5xl md:grid-cols-3" : "max-w-3xl sm:grid-cols-2"
        }`}
      >
        {portals.map(({ key, href, title, icon: Icon, summary, features, ring }) => (
          <Link
            key={key}
            href={href}
            className={`home-mode-pane home-mode-pane-${key} group flex flex-col rounded-xl p-6 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-base)] ${ring}`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`home-mode-pane-enter home-mode-pane-enter--${key} flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-current/30 bg-current/10`}
                aria-hidden
              >
                <Icon className="h-6 w-6" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <h2 className="font-orbitron text-xl font-semibold uppercase tracking-wider text-[var(--text)]">{title}</h2>
                <p className="text-sm text-[var(--text-muted)]">{summary}</p>
              </div>
            </div>
            <ul className="mt-5 flex-1 space-y-2 text-sm text-[var(--text)]">
              {features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check
                    className={`home-mode-pane-enter home-mode-pane-enter--${key} mt-0.5 h-4 w-4 shrink-0`}
                    strokeWidth={2.5}
                    aria-hidden
                  />
                  {f}
                </li>
              ))}
            </ul>
            <span
              className={`home-mode-pane-enter home-mode-pane-enter--${key} mt-6 inline-flex items-center gap-1.5 text-sm font-semibold`}
            >
              Open {title}
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" strokeWidth={2.25} aria-hidden />
            </span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
