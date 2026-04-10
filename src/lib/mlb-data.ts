// ============================
// MLB Data Types and Utilities
// ============================

export interface Player {
  player_name: string;
  player_id: string;
  team_name: string;
  born: string;
  birth_date: string;
  position: string[];
  debut: number;
  jersey_number: number;
  team_history: TeamHistory[];
  last_game?: number | null;
}

export interface TeamHistory {
  seasons: string;
  team: string;
  team_url: string;
  years: string;
}

export interface Game {
  game_number: number;
  game_date: string;
  player_name: string;
  player_id: string;
  video_description: string;
  reveal_video: string;
  silhouette_video: string;
  raw_video: string;
}

export interface PlayersData {
  meta: { data_version: string; last_updated: string };
  players: Player[];
}

export interface GamesData {
  meta: { data_version: string; last_updated: string };
  games: Game[];
}

// ============================
// Team Division Mapping
// ============================

const TEAM_DIVISION_MAP: Record<string, string> = {
  // AL East
  "Baltimore Orioles": "AL East",
  "Boston Red Sox": "AL East",
  "New York Yankees": "AL East",
  "Tampa Bay Rays": "AL East",
  "Toronto Blue Jays": "AL East",
  // AL Central
  "Chicago White Sox": "AL Central",
  "Cleveland Guardians": "AL Central",
  "Detroit Tigers": "AL Central",
  "Kansas City Royals": "AL Central",
  "Minnesota Twins": "AL Central",
  // AL West
  "Houston Astros": "AL West",
  "Los Angeles Angels": "AL West",
  "Oakland Athletics": "AL West",
  "Seattle Mariners": "AL West",
  "Texas Rangers": "AL West",
  // NL East
  "Atlanta Braves": "NL East",
  "Miami Marlins": "NL East",
  "New York Mets": "NL East",
  "Philadelphia Phillies": "NL East",
  "Washington Nationals": "NL East",
  // NL Central
  "Chicago Cubs": "NL Central",
  "Cincinnati Reds": "NL Central",
  "Milwaukee Brewers": "NL Central",
  "Pittsburgh Pirates": "NL Central",
  "St. Louis Cardinals": "NL Central",
  // NL West
  "Arizona Diamondbacks": "NL West",
  "Colorado Rockies": "NL West",
  "Los Angeles Dodgers": "NL West",
  "San Diego Padres": "NL West",
  "San Francisco Giants": "NL West",
};

const SHORT_NAME_MAP: Record<string, string> = {
  Orioles: "Baltimore Orioles",
  "Red Sox": "Boston Red Sox",
  Yankees: "New York Yankees",
  Rays: "Tampa Bay Rays",
  "Blue Jays": "Toronto Blue Jays",
  "White Sox": "Chicago White Sox",
  Guardians: "Cleveland Guardians",
  Tigers: "Detroit Tigers",
  Royals: "Kansas City Royals",
  Twins: "Minnesota Twins",
  Astros: "Houston Astros",
  Angels: "Los Angeles Angels",
  Athletics: "Oakland Athletics",
  Mariners: "Seattle Mariners",
  Rangers: "Texas Rangers",
  Braves: "Atlanta Braves",
  Marlins: "Miami Marlins",
  Mets: "New York Mets",
  Phillies: "Philadelphia Phillies",
  Nationals: "Washington Nationals",
  Cubs: "Chicago Cubs",
  Reds: "Cincinnati Reds",
  Brewers: "Milwaukee Brewers",
  Pirates: "Pittsburgh Pirates",
  Cardinals: "St. Louis Cardinals",
  Diamondbacks: "Arizona Diamondbacks",
  DBacks: "Arizona Diamondbacks",
  "D-backs": "Arizona Diamondbacks",
  Rockies: "Colorado Rockies",
  Dodgers: "Los Angeles Dodgers",
  Padres: "San Diego Padres",
  Giants: "San Francisco Giants",
};

export function getTeamDivision(teamName: string): string {
  if (TEAM_DIVISION_MAP[teamName]) return TEAM_DIVISION_MAP[teamName];
  const fullName = SHORT_NAME_MAP[teamName];
  if (fullName && TEAM_DIVISION_MAP[fullName]) return TEAM_DIVISION_MAP[fullName];
  for (const [key, div] of Object.entries(TEAM_DIVISION_MAP)) {
    if (key.includes(teamName) || teamName.includes(key)) return div;
  }
  return "Unknown";
}

export function sameDivision(team1: string, team2: string): boolean {
  return getTeamDivision(team1) === getTeamDivision(team2);
}

export function sameLeague(team1: string, team2: string): boolean {
  const d1 = getTeamDivision(team1);
  const d2 = getTeamDivision(team2);
  return d1.slice(0, 2) === d2.slice(0, 2);
}

export function calculateAge(birthDate: string): number {
  const birth = new Date(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

// ============================
// Color Comparison Logic
// ============================

export type Color = "green" | "yellow" | "white";

const INFIELD = ["1B", "2B", "3B", "SS"];
const OUTFIELD = ["LF", "CF", "RF"];
const PITCHER = ["SP", "RP"];

const isINF = (p: string) => INFIELD.includes(p);
const isOF = (p: string) => OUTFIELD.includes(p);
const isP = (p: string) => PITCHER.includes(p);

export function compareGuess(
  guess: Player,
  answer: Player
): { team: Color; div: Color; born: Color; age: Color; pos: Color } {
  // Team
  let team: Color = "white";
  if (guess.team_name === answer.team_name) team = "green";
  else if (sameDivision(guess.team_name, answer.team_name)) team = "yellow";

  // Division
  let div: Color = "white";
  const guessDiv = getTeamDivision(guess.team_name);
  const answerDiv = getTeamDivision(answer.team_name);
  if (guessDiv === answerDiv) div = "green";
  else if (guessDiv.slice(0, 2) === answerDiv.slice(0, 2)) div = "yellow";

  // Born
  const born: Color = guess.born === answer.born ? "green" : "white";

  // Age
  const guessAge = calculateAge(guess.birth_date);
  const answerAge = calculateAge(answer.birth_date);
  let age: Color = "white";
  if (guessAge === answerAge) age = "green";
  else if (Math.abs(guessAge - answerAge) <= 2) age = "yellow";

  // Position
  let pos: Color = "white";
  if (guess.position[0] === answer.position[0]) pos = "green";
  else if (
    (isINF(guess.position[0]) && isINF(answer.position[0])) ||
    (isOF(guess.position[0]) && isOF(answer.position[0])) ||
    (isP(guess.position[0]) && isP(answer.position[0]))
  )
    pos = "yellow";

  return { team, div, born, age, pos };
}

export function getTeamAbbrev(teamName: string): string {
  const abbrevs: Record<string, string> = {
    "Baltimore Orioles": "BAL",
    "Boston Red Sox": "BOS",
    "New York Yankees": "NYY",
    "Tampa Bay Rays": "TB",
    "Toronto Blue Jays": "TOR",
    "Chicago White Sox": "CHW",
    "Cleveland Guardians": "CLE",
    "Detroit Tigers": "DET",
    "Kansas City Royals": "KC",
    "Minnesota Twins": "MIN",
    "Houston Astros": "HOU",
    "Los Angeles Angels": "LAA",
    "Oakland Athletics": "OAK",
    "Seattle Mariners": "SEA",
    "Texas Rangers": "TEX",
    "Atlanta Braves": "ATL",
    "Miami Marlins": "MIA",
    "New York Mets": "NYM",
    "Philadelphia Phillies": "PHI",
    "Washington Nationals": "WSH",
    "Chicago Cubs": "CHC",
    "Cincinnati Reds": "CIN",
    "Milwaukee Brewers": "MIL",
    "Pittsburgh Pirates": "PIT",
    "St. Louis Cardinals": "STL",
    "Arizona Diamondbacks": "ARI",
    "Colorado Rockies": "COL",
    "Los Angeles Dodgers": "LAD",
    "San Diego Padres": "SD",
    "San Francisco Giants": "SF",
  };
  return abbrevs[teamName] || teamName.slice(0, 3).toUpperCase();
}
