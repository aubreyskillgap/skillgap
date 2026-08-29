"use client";

import { SectionCards } from "./_components/section-cards";
import { PlayerList } from "./_components/player-list";
import { usePlayers, usePlayerStats } from "@/hooks/api/queries/use-players";
import { PlayersSkeleton } from "./_components/players-skeleton";

export default function PlayersPage() {
  const { isLoading: isStatsLoading } = usePlayerStats();
  const { isLoading: isPlayersLoading } = usePlayers();

  if (isStatsLoading || isPlayersLoading) {
    return <PlayersSkeleton />;
  }

  return (
    <div className="@container/main flex flex-col gap-6 md:gap-8">
      <SectionCards />
      <PlayerList />
    </div>
  );
}