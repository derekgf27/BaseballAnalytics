import { notFound, redirect } from "next/navigation";
import { canMutateData } from "@/lib/demoMode";
import { analystGameReviewHref } from "@/lib/analystRoutes";
import { getGame, getPitchEventsForGame, getPlateAppearancesByGame, getPlayersByIds } from "@/lib/db/queries";
import { PitchLogPageClient } from "./PitchLogPageClient";

export default async function GamePitchLogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await getGame(id);
  if (!game) notFound();
  if (game.data_source !== "imported") redirect(analystGameReviewHref(game.id));
  const [pas, events] = await Promise.all([getPlateAppearancesByGame(id), getPitchEventsForGame(id)]);
  const playerIds = [
    ...new Set(pas.flatMap((p) => [p.batter_id, p.pitcher_id].filter((x): x is string => Boolean(x)))),
  ];
  const players = playerIds.length > 0 ? await getPlayersByIds(playerIds) : [];
  return (
    <PitchLogPageClient game={game} pas={pas} initialEvents={events} players={players} canEdit={canMutateData()} />
  );
}
