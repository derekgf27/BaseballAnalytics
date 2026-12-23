import { SidebarAuthSession } from "@/components/auth/SidebarAuthSession";
import { AnalystNav } from "@/components/shared/AnalystNav";
import { AnalystBreadcrumbs } from "@/components/shared/AnalystBreadcrumbs";
import { getActiveClub } from "@/lib/activeClub";
import { isDemoMode } from "@/lib/demoMode";
import { getActiveLeagueConstants } from "@/lib/db/queries";
import { LeagueConstantsProvider } from "@/components/shared/LeagueConstantsProvider";

export default async function AnalystLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The demo only holds Mets data, so it has no club switch.
  const [club, league] = await Promise.all([
    isDemoMode() ? undefined : getActiveClub(),
    getActiveLeagueConstants(),
  ]);
  return (
    <div className="flex min-h-0 flex-col md:flex-row flex-1 bg-[var(--bg-base)]">
      <AnalystNav footer={<SidebarAuthSession portal="analyst" />} club={club} />
      <main className="analyst-portal min-w-0 flex-1 px-4 py-6 sm:px-6 lg:max-w-[96rem] lg:mx-auto">
        <AnalystBreadcrumbs />
        <LeagueConstantsProvider value={league}>{children}</LeagueConstantsProvider>
      </main>
    </div>
  );
}
