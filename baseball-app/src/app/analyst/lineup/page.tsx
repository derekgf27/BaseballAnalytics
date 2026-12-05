import { LineupConstructionClientGate } from "./LineupConstructionClientGate";
import { loadLineupConstructionPageProps } from "./loadLineupConstructionPageProps";

export const dynamic = "force-dynamic";

export default async function LineupConstructionPage({
  searchParams,
}: {
  searchParams: Promise<{ gameId?: string | string[] }>;
}) {
  const { gameId } = await searchParams;
  const props = await loadLineupConstructionPageProps(typeof gameId === "string" ? gameId : null);
  return <LineupConstructionClientGate {...props} />;
}
