import { getActiveClub } from "@/lib/activeClub";
import { CoachPitchTrackerClientGate } from "./CoachPitchTrackerClientGate";

export default async function CoachPitchTrackerPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const p = await searchParams;
  const gameId = typeof p.gameId === "string" ? p.gameId : undefined;
  const groupId = typeof p.groupId === "string" ? p.groupId : undefined;
  const batterId = typeof p.batterId === "string" ? p.batterId : undefined;
  const pitcherId = typeof p.pitcherId === "string" ? p.pitcherId : null;
  const club = await getActiveClub();

  return (
    <CoachPitchTrackerClientGate
      gameId={gameId}
      groupId={groupId}
      batterId={batterId}
      pitcherId={pitcherId}
      club={club}
    />
  );
}
