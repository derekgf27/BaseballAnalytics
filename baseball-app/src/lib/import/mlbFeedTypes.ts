/**
 * The parts of the MLB Stats API live feed (`/api/v1.1/game/{gamePk}/feed/live`) the importer
 * reads. Everything is optional-friendly: the league's feed leaves many fields out.
 */

export interface MlbRef {
  id: number;
  fullName?: string;
}

export interface MlbPerson {
  id: number;
  fullName: string;
  primaryNumber?: string | null;
  batSide?: { code?: string } | null;
  pitchHand?: { code?: string } | null;
  height?: string | null;
  weight?: number | null;
  birthDate?: string | null;
  birthCity?: string | null;
  birthStateProvince?: string | null;
  birthCountry?: string | null;
  primaryPosition?: { abbreviation?: string } | null;
}

export interface MlbTeam {
  id: number;
  name: string;
}

export interface MlbRunner {
  movement: {
    originBase: string | null;
    start: string | null;
    end: string | null;
    outBase?: string | null;
    isOut?: boolean | null;
    outNumber?: number | null;
  };
  details: {
    event?: string;
    eventType?: string;
    movementReason?: string | null;
    runner: MlbRef;
    responsiblePitcher?: { id: number } | null;
    isScoringEvent?: boolean;
    rbi?: boolean;
    earned?: boolean;
    teamUnearned?: boolean;
    playIndex?: number;
  };
  credits?: { player: { id: number }; position?: { abbreviation?: string }; credit: string }[];
}

export interface MlbPlayEvent {
  type?: string;
  isPitch?: boolean;
  index?: number;
  /** The player an action is about (e.g. the fielder charged with an error event). */
  player?: { id: number } | null;
  /** On a substitution: the player taken out. */
  replacedPlayer?: { id: number } | null;
  details: {
    call?: { code?: string };
    code?: string;
    eventType?: string;
    description?: string;
  };
  count?: { balls?: number; strikes?: number; outs?: number };
  hitData?: {
    trajectory?: string | null;
    hardness?: string | null;
    location?: string | null;
    coordinates?: { coordX?: number | null; coordY?: number | null } | null;
  } | null;
}

export interface MlbPlay {
  result: {
    type?: string;
    event?: string;
    eventType: string;
    description?: string;
    rbi?: number;
    awayScore?: number;
    homeScore?: number;
  };
  about: {
    atBatIndex: number;
    halfInning: "top" | "bottom";
    inning: number;
    isComplete?: boolean;
  };
  count: { balls: number; strikes: number; outs: number };
  matchup: {
    batter: MlbRef;
    batSide?: { code?: string } | null;
    pitcher: MlbRef;
    pitchHand?: { code?: string } | null;
    postOnFirst?: MlbRef | null;
    postOnSecond?: MlbRef | null;
    postOnThird?: MlbRef | null;
  };
  runners: MlbRunner[];
  playEvents: MlbPlayEvent[];
}

export interface MlbBoxscorePlayer {
  person: MlbRef;
  jerseyNumber?: string | null;
  battingOrder?: string | null;
  position?: { abbreviation?: string } | null;
  allPositions?: { abbreviation?: string }[] | null;
  stats?: {
    batting?: Record<string, number | string | undefined>;
    pitching?: Record<string, number | string | undefined>;
  };
}

export interface MlbBoxscoreTeam {
  team: MlbTeam;
  batters: number[];
  pitchers: number[];
  players: Record<string, MlbBoxscorePlayer>;
  teamStats?: {
    batting?: Record<string, number | string | undefined>;
    pitching?: Record<string, number | string | undefined>;
    fielding?: Record<string, number | string | undefined>;
  };
}

export interface MlbLiveFeed {
  gamePk: number;
  gameData: {
    game?: { pk?: number; type?: string };
    datetime: { dateTime?: string; officialDate: string };
    status: { abstractGameState?: string; detailedState?: string };
    teams: { home: MlbTeam; away: MlbTeam };
    players: Record<string, MlbPerson>;
    venue?: { timeZone?: { id?: string } };
  };
  liveData: {
    plays: { allPlays: MlbPlay[] };
    linescore: {
      teams: {
        home: { runs?: number; hits?: number; errors?: number };
        away: { runs?: number; hits?: number; errors?: number };
      };
    };
    boxscore: { teams: { home: MlbBoxscoreTeam; away: MlbBoxscoreTeam } };
    decisions?: { winner?: MlbRef; loser?: MlbRef; save?: MlbRef } | null;
  };
}
