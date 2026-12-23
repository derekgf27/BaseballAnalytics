import { CoachNav } from "@/components/shared/CoachNav";
import { SidebarAuthSession } from "@/components/auth/SidebarAuthSession";
import { getActiveClub } from "@/lib/activeClub";
import { isDemoMode } from "@/lib/demoMode";
import { getActiveLeagueConstants } from "@/lib/db/queries";
import { LeagueConstantsProvider } from "@/components/shared/LeagueConstantsProvider";

export default async function CoachLayout({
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
    <div className="app-shell flex min-h-0 flex-col md:flex-row flex-1 bg-[var(--neo-bg-base)]">
      <CoachNav footer={<SidebarAuthSession portal="coach" />} club={club} />
      <main className="coach-portal min-w-0 flex-1 px-4 py-6 sm:px-6 lg:max-w-[96rem] lg:mx-auto">
        <LeagueConstantsProvider value={league}>{children}</LeagueConstantsProvider>
      </main>
    </div>
  );
}
