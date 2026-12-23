"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_LEAGUE_CONSTANTS, type LeagueConstants } from "@/lib/compute/leagueConstants";

const LeagueConstantsContext = createContext<LeagueConstants>(DEFAULT_LEAGUE_CONSTANTS);

/** Gives client components the league numbers of the club picked in the sidebar. */
export function LeagueConstantsProvider({ value, children }: { value: LeagueConstants; children: ReactNode }) {
  return <LeagueConstantsContext.Provider value={value}>{children}</LeagueConstantsContext.Provider>;
}

/** League numbers for OPS+, wOBA, wRC+, FIP and FIP- (the app defaults outside a provider). */
export function useLeagueConstants(): LeagueConstants {
  return useContext(LeagueConstantsContext);
}
