"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Trophy,
  Search,
  RotateCcw,
  ChevronRight,
  Loader2,
  Sparkles,
  BookOpen,
  Zap,
  AlertCircle,
  TrendingUp,
  Eye,
  EyeOff,
  ExternalLink,
  CheckCircle,
  XCircle,
  BarChart3,
} from "lucide-react";

// ============================
// Types
// ============================

interface Player {
  player_name: string;
  player_id: string;
  team_name: string;
  born: string;
  birth_date: string;
  position: string[];
  debut: number;
  jersey_number: number | null;
  team_history: {
    seasons: string;
    team: string;
    team_url: string;
    years: string;
  }[];
  last_game?: number | null;
}

interface Game {
  game_number: number;
  game_date: string;
  player_name: string;
  player_id: string;
  video_description: string;
  reveal_video: string;
  silhouette_video: string;
  raw_video: string;
}

type Color = "green" | "yellow" | "white";

// 6 columns matching the real game: #, Team, Div, Born, Age, Pos
interface GuessResult {
  jersey: Color;
  team: Color;
  div: Color;
  born: Color;
  age: Color;
  pos: Color;
}

interface GuessEntry {
  guess: Player;
  result: GuessResult;
}

interface BacktestResult {
  game: Game;
  answer: Player | null;
  guessesNeeded: number;
  maxGuesses: number;
  poolSizes: number[];
  success: boolean;
}

// ============================
// CDN Fetch Helpers
// ============================

const CDN_BASE = "https://d2p6wz32uy8hq3.cloudfront.net";

function getDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function fetchCDNPlayers(dateStr: string): Promise<Player[]> {
  const res = await fetch(`${CDN_BASE}/players_mlb${dateStr}.json`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.players || []) as Player[];
}

async function fetchCDNGames(dateStr: string): Promise<Game[]> {
  const res = await fetch(`${CDN_BASE}/games_batterup${dateStr}.json`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.games || []) as Game[];
}

// ============================
// Division Mapping (SHORT names from CDN)
// ============================

const TEAM_DIVISION_MAP: Record<string, string> = {
  // AL East
  Orioles: "AL East",
  "Red Sox": "AL East",
  Yankees: "AL East",
  Rays: "AL East",
  "Blue Jays": "AL East",
  // AL Central
  "White Sox": "AL Central",
  Guardians: "AL Central",
  Tigers: "AL Central",
  Royals: "AL Central",
  Twins: "AL Central",
  // AL West
  Astros: "AL West",
  Angels: "AL West",
  Athletics: "AL West",
  Mariners: "AL West",
  Rangers: "AL West",
  // NL East
  Braves: "NL East",
  Marlins: "NL East",
  Mets: "NL East",
  Phillies: "NL East",
  Nationals: "NL East",
  // NL Central
  Cubs: "NL Central",
  Reds: "NL Central",
  Brewers: "NL Central",
  Pirates: "NL Central",
  Cardinals: "NL Central",
  // NL West
  DBacks: "NL West",
  Diamondbacks: "NL West",
  Rockies: "NL West",
  Dodgers: "NL West",
  Padres: "NL West",
  Giants: "NL West",
};

function getTeamDivision(teamName: string): string {
  if (TEAM_DIVISION_MAP[teamName]) return TEAM_DIVISION_MAP[teamName];
  // Fallback: try to match partial names
  for (const [key, div] of Object.entries(TEAM_DIVISION_MAP)) {
    if (teamName.includes(key) || key.includes(teamName)) return div;
  }
  return "Unknown";
}

function getLeague(div: string): string {
  return div.slice(0, 2); // "AL" or "NL"
}

// ============================
// Age Calculation (exact match to game)
// ============================

function calculateAge(birthDate: string): number {
  const birth = new Date(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  const dayDiff = today.getDate() - birth.getDate();
  if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) age--;
  return age;
}

function getTensDigit(n: number | null): number {
  if (n === null) return -1;
  return Math.floor((n / 10) % 10);
}

// ============================
// Position Categories (matching real game)
// ============================

const INFIELD = ["1B", "2B", "3B", "SS"];
const OUTFIELD = ["LF", "CF", "RF"];
// DH, SP, RP are NOT in any category - they only match green (exact) or white
const isINF = (p: string) => INFIELD.includes(p);
const isOF = (p: string) => OUTFIELD.includes(p);

// Filter out pitchers from the solver pool (matching real game)
function isEligibleForPool(p: Player): boolean {
  return p.position[0] !== "SP" && p.position[0] !== "RP";
}

// ============================
// EXACT Color Comparison (6 columns - matching real game source)
// ============================

function compareGuess(guess: Player, answer: Player): GuessResult {
  // 1. Jersey #: green=exact, yellow=same tens digit, white=otherwise
  let jersey: Color = "white";
  if (guess.jersey_number === null && answer.jersey_number === null) {
    jersey = "green";
  } else if (guess.jersey_number !== null && answer.jersey_number !== null) {
    if (guess.jersey_number === answer.jersey_number) {
      jersey = "green";
    } else if (getTensDigit(guess.jersey_number) === getTensDigit(answer.jersey_number)) {
      jersey = "yellow";
    }
  }

  // 2. Team: green=exact, NEVER yellow in batterup mode
  const team: Color = guess.team_name === answer.team_name ? "green" : "white";

  // 3. Division: green=exact division, yellow=same league (AL/NL), white=otherwise
  const guessDiv = getTeamDivision(guess.team_name);
  const answerDiv = getTeamDivision(answer.team_name);
  let div: Color = "white";
  if (guessDiv === answerDiv) {
    div = "green";
  } else if (getLeague(guessDiv) === getLeague(answerDiv)) {
    div = "yellow";
  }

  // 4. Born: green=exact, NEVER yellow in batterup mode
  const born: Color = guess.born === answer.born ? "green" : "white";

  // 5. Age: green=exact, yellow=within 2 years, white=otherwise
  const guessAge = calculateAge(guess.birth_date);
  const answerAge = calculateAge(answer.birth_date);
  let age: Color = "white";
  if (guessAge === answerAge) {
    age = "green";
  } else if (Math.abs(guessAge - answerAge) <= 2) {
    age = "yellow";
  }

  // 6. Position: green=exact, yellow=same category (INF or OF), white=otherwise
  //    DH, SP, RP are NOT in any category - only exact match gives green
  const gPos = guess.position[0];
  const aPos = answer.position[0];
  let pos: Color = "white";
  if (gPos === aPos) {
    pos = "green";
  } else if ((isINF(gPos) && isINF(aPos)) || (isOF(gPos) && isOF(aPos))) {
    pos = "yellow";
  }

  return { jersey, team, div, born, age, pos };
}

// ============================
// Filter Function (correct for each column)
// ============================

function filterPlayers(
  remaining: Player[],
  guessPlayer: Player,
  result: GuessResult
): Player[] {
  return remaining.filter((p) => {
    if (p.player_id === guessPlayer.player_id) return false;

    // Jersey
    if (result.jersey === "green") {
      if (p.jersey_number !== guessPlayer.jersey_number) return false;
    } else if (result.jersey === "yellow") {
      if (getTensDigit(p.jersey_number) !== getTensDigit(guessPlayer.jersey_number))
        return false;
    }
    // white: no filter needed (jersey white means tens digit differs, but we don't filter that out)

    // Team: only green filters (team is never yellow in real game)
    if (result.team === "green" && p.team_name !== guessPlayer.team_name) return false;
    // team yellow: treat as no filter (shouldn't happen in real game, but user might set it)

    // Division
    if (result.div === "green") {
      if (getTeamDivision(p.team_name) !== getTeamDivision(guessPlayer.team_name)) return false;
    } else if (result.div === "yellow") {
      if (getLeague(getTeamDivision(p.team_name)) !== getLeague(getTeamDivision(guessPlayer.team_name)))
        return false;
    }
    // div white: no specific filter

    // Born: only green filters (born is never yellow)
    if (result.born === "green" && p.born !== guessPlayer.born) return false;

    // Age
    const guessAge = calculateAge(guessPlayer.birth_date);
    const pAge = calculateAge(p.birth_date);
    if (result.age === "green" && pAge !== guessAge) return false;
    if (result.age === "yellow" && Math.abs(pAge - guessAge) > 2) return false;
    if (result.age === "white" && pAge === guessAge) return false;

    // Position
    if (result.pos === "green" && p.position[0] !== guessPlayer.position[0]) return false;
    if (result.pos === "yellow") {
      const sameCat =
        (isINF(guessPlayer.position[0]) && isINF(p.position[0])) ||
        (isOF(guessPlayer.position[0]) && isOF(p.position[0]));
      if (p.position[0] === guessPlayer.position[0] || !sameCat) return false;
    }
    if (result.pos === "white") {
      const sameCat =
        (isINF(guessPlayer.position[0]) && isINF(p.position[0])) ||
        (isOF(guessPlayer.position[0]) && isOF(p.position[0]));
      if (sameCat) return false;
    }

    return true;
  });
}

// ============================
// Entropy-Based Solver
// ============================

function resultKey(r: GuessResult): string {
  return `${r.jersey}-${r.team}-${r.div}-${r.born}-${r.age}-${r.pos}`;
}

function calculateEntropy(guessPlayer: Player, possibleAnswers: Player[]): number {
  if (possibleAnswers.length <= 1) return 0;

  const patterns = new Map<string, number>();
  for (const answer of possibleAnswers) {
    if (answer.player_id === guessPlayer.player_id) continue;
    const result = compareGuess(guessPlayer, answer);
    patterns.set(resultKey(result), (patterns.get(resultKey(result)) || 0) + 1);
  }

  let entropy = 0;
  const total = possibleAnswers.length - 1;
  if (total <= 0) return 0;

  for (const count of patterns.values()) {
    if (count > 0) {
      const p = count / total;
      entropy -= p * Math.log2(p);
    }
  }
  return entropy;
}

function getBestGuesses(
  candidates: Player[],
  allPlayers: Player[],
  limit: number = 10
): { player: Player; entropy: number }[] {
  if (candidates.length === 0) return [];
  if (candidates.length === 1) return [{ player: candidates[0], entropy: 0 }];

  // Sample candidates for entropy calc to avoid freezing
  let pool = candidates;
  if (candidates.length > 150) {
    pool = [...candidates].sort(() => Math.random() - 0.5).slice(0, 150);
  }

  const scored = pool.map((guess) => ({
    player: guess,
    entropy: calculateEntropy(guess, candidates),
  }));

  return scored.sort((a, b) => b.entropy - a.entropy).slice(0, limit);
}

// ============================
// Backtest Engine
// ============================

function runBacktestForGame(
  answer: Player,
  allEligible: Player[]
): { guessesNeeded: number; poolSizes: number[]; success: boolean } {
  let remaining = allEligible.filter((p) => p.player_id !== answer.player_id);
  const poolSizes: number[] = [remaining.length + 1]; // +1 for the answer itself
  const maxGuesses = 8;

  for (let i = 0; i < maxGuesses; i++) {
    if (remaining.length <= 1) {
      // Check if remaining has the answer (it was filtered out, so <=1 means we found it)
      return { guessesNeeded: i, poolSizes, success: true };
    }

    // Get best guess from remaining
    const best = getBestGuesses(remaining, allEligible, 5);
    if (best.length === 0) break;

    const guessPlayer = best[0].player;

    // Compute colors
    const result = compareGuess(guessPlayer, answer);

    // Filter
    remaining = remaining.filter((p) => {
      if (p.player_id === guessPlayer.player_id) return false;
      // Apply all filters
      if (result.jersey === "green" && p.jersey_number !== guessPlayer.jersey_number) return false;
      if (result.team === "green" && p.team_name !== guessPlayer.team_name) return false;
      if (result.div === "green" && getTeamDivision(p.team_name) !== getTeamDivision(guessPlayer.team_name)) return false;
      if (result.div === "yellow" && getLeague(getTeamDivision(p.team_name)) !== getLeague(getTeamDivision(guessPlayer.team_name))) return false;
      if (result.born === "green" && p.born !== guessPlayer.born) return false;
      const gAge = calculateAge(guessPlayer.birth_date);
      const pAge = calculateAge(p.birth_date);
      if (result.age === "green" && pAge !== gAge) return false;
      if (result.age === "yellow" && Math.abs(pAge - gAge) > 2) return false;
      if (result.age === "white" && pAge === gAge) return false;
      if (result.pos === "green" && p.position[0] !== guessPlayer.position[0]) return false;
      if (result.pos === "yellow") {
        const sc = (isINF(guessPlayer.position[0]) && isINF(p.position[0])) || (isOF(guessPlayer.position[0]) && isOF(p.position[0]));
        if (p.position[0] === guessPlayer.position[0] || !sc) return false;
      }
      if (result.pos === "white") {
        const sc = (isINF(guessPlayer.position[0]) && isINF(p.position[0])) || (isOF(guessPlayer.position[0]) && isOF(p.position[0]));
        if (sc) return false;
      }
      return true;
    });

    poolSizes.push(remaining.length + 1);

    if (remaining.length <= 1) {
      return { guessesNeeded: i + 1, poolSizes, success: true };
    }
  }

  return { guessesNeeded: maxGuesses, poolSizes, success: remaining.length <= 1 };
}

// ============================
// Tab type
// ============================

type TabId = "today" | "solver" | "backtest";

// ============================
// Color Cell Component
// ============================

function ColorCell({ color, children }: { color: Color; children: React.ReactNode }) {
  const classMap: Record<Color, string> = {
    green: "bg-baseball-green text-white",
    yellow: "bg-baseball-yellow text-gray-900",
    white: "bg-muted text-muted-foreground",
  };
  return (
    <span
      className={`inline-flex items-center justify-center rounded px-1.5 py-0.5 text-xs font-bold min-w-[24px] ${classMap[color]}`}
    >
      {children}
    </span>
  );
}

// ============================
// Main Page Component
// ============================

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<TabId>("today");

  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)]">
      {/* Header */}
      <header className="border-b border-border bg-card/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-baseball-blue flex items-center justify-center text-white font-bold text-lg shadow-lg">
                ⚾
              </div>
              <div>
                <h1 className="text-xl font-bold text-foreground tracking-tight">Batter Up Helper</h1>
                <p className="text-xs text-muted-foreground">MLB Player Guessing Game</p>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <nav className="flex gap-1 overflow-x-auto" role="tablist">
            {([
              { id: "today" as TabId, icon: Eye, label: "Today's Answer" },
              { id: "solver" as TabId, icon: Zap, label: "Solver" },
              { id: "backtest" as TabId, icon: BarChart3, label: "Backtest" },
            ]).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 whitespace-nowrap ${
                  activeTab === tab.id
                    ? "bg-baseball-blue text-white shadow-md"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                <tab.icon size={16} />
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6">
        {activeTab === "today" && <TodayTab />}
        {activeTab === "solver" && <SolverTab />}
        {activeTab === "backtest" && <BacktestTab />}
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card/50 mt-auto">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            Batter Up Helper &mdash; Not affiliated with MLB or Batter Up.
          </p>
          <a
            href="https://www.batter-up.app"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-baseball-blue hover:underline flex items-center gap-1"
          >
            Play Batter Up <ExternalLink size={12} />
          </a>
        </div>
      </footer>
    </div>
  );
}

// ============================
// TODAY TAB
// ============================

function TodayTab() {
  const [todayData, setTodayData] = useState<{
    date: string;
    game: Game;
    player: Player | null;
    totalGames: number;
  } | null>(null);
  const [archiveGames, setArchiveGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);

  useEffect(() => {
    async function fetchData() {
      try {
        let players: Player[] = [];
        let games: Game[] = [];
        let usedDate = "";

        for (let i = 0; i < 5; i++) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const dateStr = getDateStr(d);
          const [p, g] = await Promise.all([fetchCDNPlayers(dateStr), fetchCDNGames(dateStr)]);
          if (p.length > 0 || g.length > 0) {
            players = p;
            games = g;
            usedDate = dateStr;
            break;
          }
        }

        if (games.length === 0) {
          setError("Could not fetch game data");
          return;
        }

        const todayGame = games.sort((a, b) => b.game_number - a.game_number)[0];
        const todayPlayer = players.find((p) => p.player_id === String(todayGame.player_id));

        setTodayData({
          date: usedDate,
          game: todayGame,
          player: todayPlayer || null,
          totalGames: games.length,
        });

        // Fetch archive from the same games file (it's cumulative - contains ALL games)
        const sorted = [...games].sort((a, b) => b.game_number - a.game_number);
        setArchiveGames(sorted.slice(0, 50));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unknown error");
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="w-8 h-8 text-baseball-blue animate-spin" />
        <span className="text-muted-foreground text-sm">Fetching today&apos;s game...</span>
      </div>
    );
  }

  if (error || !todayData) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <AlertCircle className="w-8 h-8 text-baseball-red" />
        <span className="text-foreground font-medium">Unable to load today&apos;s game</span>
        <span className="text-muted-foreground text-sm">{error}</span>
        <button
          onClick={() => window.location.reload()}
          className="mt-2 px-4 py-2 bg-baseball-blue text-white rounded-lg text-sm font-medium hover:opacity-90 transition"
        >
          Retry
        </button>
      </div>
    );
  }

  const { game, player, date, totalGames } = todayData;
  const videoUrl = game.reveal_video
    ? `${CDN_BASE}/videos/${game.reveal_video}`
    : null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Today's Game Card */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-lg">
        <div className="bg-baseball-blue px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 text-white/80 text-sm">
                <Trophy size={16} />
                <span>Game #{game.game_number}</span>
                <span>&bull;</span>
                <span>{date}</span>
              </div>
              <h2 className="text-2xl font-bold text-white mt-1">Today&apos;s Answer</h2>
            </div>
            <div className="bg-white/20 rounded-lg px-3 py-1 text-white text-sm font-medium">
              {totalGames} total games
            </div>
          </div>
        </div>

        <div className="p-6">
          <div className="flex justify-center mb-6">
            <button
              onClick={() => setShowAnswer(!showAnswer)}
              className={`flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-medium transition-all duration-200 ${
                showAnswer
                  ? "bg-baseball-green text-white shadow-lg shadow-baseball-green/20"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
            >
              {showAnswer ? <EyeOff size={16} /> : <Eye size={16} />}
              {showAnswer ? "Hide Answer" : "Reveal Answer"}
            </button>
          </div>

          {showAnswer && player && (
            <div className="animate-slide-down space-y-4">
              <div className="text-center mb-4">
                <h3 className="text-3xl font-bold text-foreground">{player.player_name}</h3>
                <p className="text-muted-foreground text-sm mt-1">
                  #{player.jersey_number ?? "?"} &bull; Debut {player.debut}
                </p>
              </div>

              {/* Attributes grid - 6 columns matching real game */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                <AttrCard label="#" value={`#${player.jersey_number ?? "?"}`} />
                <AttrCard label="Team" value={player.team_name} />
                <AttrCard label="Div" value={getTeamDivision(player.team_name)} />
                <AttrCard label="Born" value={player.born} />
                <AttrCard label="Age" value={String(calculateAge(player.birth_date))} />
                <AttrCard label="Pos" value={player.position.join(", ")} />
              </div>

              {videoUrl && (
                <div className="mt-4 rounded-xl overflow-hidden border border-border bg-black">
                  <video controls className="w-full max-h-[400px] mx-auto" playsInline preload="metadata">
                    <source src={videoUrl} type="video/mp4" />
                  </video>
                  {game.video_description && (
                    <p className="px-4 py-2 text-xs text-muted-foreground bg-muted/50">
                      {game.video_description}
                    </p>
                  )}
                </div>
              )}

              {player.team_history && player.team_history.length > 0 && (
                <div className="mt-4 bg-muted/30 rounded-xl p-4">
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">Team History</h4>
                  <div className="flex flex-wrap gap-2">
                    {player.team_history.map((th, i) => (
                      <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1 bg-muted rounded-lg text-sm text-foreground">
                        <span className="font-medium">{th.team}</span>
                        <span className="text-muted-foreground text-xs">({th.years})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {!showAnswer && (
            <div className="text-center py-8">
              <div className="text-6xl mb-4 opacity-20">⚾</div>
              <p className="text-muted-foreground">Click &quot;Reveal Answer&quot; to see today&apos;s player</p>
            </div>
          )}
        </div>
      </div>

      {/* Archive */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-lg">
        <div className="px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <BookOpen size={18} className="text-baseball-blue" />
            <h2 className="text-lg font-bold text-foreground">Game Archive</h2>
            <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
              {archiveGames.length} games
            </span>
          </div>
        </div>
        <div className="max-h-96 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 sticky top-0">
              <tr>
                <th className="text-left px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">#</th>
                <th className="text-left px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Date</th>
                <th className="text-left px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Player</th>
                <th className="text-right px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Video</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {archiveGames.map((g) => (
                <tr key={g.game_number} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-2.5 text-muted-foreground font-mono text-xs">{g.game_number}</td>
                  <td className="px-4 py-2.5 text-muted-foreground text-xs">{g.game_date}</td>
                  <td className="px-4 py-2.5 text-foreground font-medium text-sm">{g.player_name}</td>
                  <td className="px-4 py-2.5 text-right">
                    {g.reveal_video && (
                      <a
                        href={`${CDN_BASE}/videos/${g.reveal_video}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-baseball-blue hover:text-baseball-blue/80 text-xs flex items-center gap-1 ml-auto"
                      >
                        Watch <ExternalLink size={10} />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================
// SOLVER TAB
// ============================

function SolverTab() {
  const [eligiblePlayers, setEligiblePlayers] = useState<Player[]>([]);
  const [guesses, setGuesses] = useState<GuessEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [colorInputs, setColorInputs] = useState<GuessResult>({
    jersey: "white",
    team: "white",
    div: "white",
    born: "white",
    age: "white",
    pos: "white",
  });
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [playersLoaded, setPlayersLoaded] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const solverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function loadPlayers() {
      try {
        for (let i = 0; i < 5; i++) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const dateStr = getDateStr(d);
          const players = await fetchCDNPlayers(dateStr);
          if (players.length > 0) {
            setEligiblePlayers(players.filter(isEligibleForPool));
            setPlayersLoaded(true);
            break;
          }
        }
      } catch {
        // silent
      }
    }
    loadPlayers();
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const filteredSuggestions = useMemo(() => {
    if (searchQuery.length < 2) return [];
    const q = searchQuery.toLowerCase();
    // Search in eligible players only
    return eligiblePlayers
      .filter(
        (p) =>
          p.player_name.toLowerCase().includes(q) ||
          p.team_name.toLowerCase().includes(q) ||
          String(p.player_id).includes(q) ||
          String(p.jersey_number).includes(q)
      )
      .slice(0, 15);
  }, [searchQuery, eligiblePlayers]);

  const { remaining } = useMemo(() => {
    if (guesses.length === 0) return { remaining: eligiblePlayers };
    let rem = [...eligiblePlayers];
    for (const { guess, result } of guesses) {
      rem = filterPlayers(rem, guess, result);
    }
    return { remaining: rem };
  }, [guesses, eligiblePlayers]);

  const computedBest = useMemo(() => {
    if (guesses.length === 0) return [];
    return getBestGuesses(remaining, eligiblePlayers, 10);
  }, [guesses, remaining, eligiblePlayers]);

  function handleApplyGuess() {
    if (!selectedPlayer) return;
    setGuesses((prev) => [...prev, { guess: selectedPlayer, result: { ...colorInputs } }]);
    setSearchQuery("");
    setSelectedPlayer(null);
    setColorInputs({
      jersey: "white",
      team: "white",
      div: "white",
      born: "white",
      age: "white",
      pos: "white",
    });
    setShowSuggestions(false);
    // Scroll solver to top
    solverRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleReset() {
    setGuesses([]);
    setSearchQuery("");
    setSelectedPlayer(null);
    setColorInputs({
      jersey: "white",
      team: "white",
      div: "white",
      born: "white",
      age: "white",
      pos: "white",
    });
    setShowSuggestions(false);
  }

  function handleSelectPlayer(player: Player) {
    setSelectedPlayer(player);
    setSearchQuery(player.player_name);
    setShowSuggestions(false);
  }

  function cycleColor(field: keyof GuessResult) {
    const order: Color[] = ["white", "yellow", "green"];
    const current = colorInputs[field];
    const next = order[(order.indexOf(current) + 1) % 3];
    setColorInputs((prev) => ({ ...prev, [field]: next }));
  }

  if (!playersLoaded) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="w-8 h-8 text-baseball-blue animate-spin" />
        <span className="text-muted-foreground text-sm">Loading player database...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in" ref={solverRef}>
      {/* Solver Header */}
      <div className="bg-card rounded-2xl border border-border p-6 shadow-lg">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sparkles size={20} className="text-baseball-yellow" />
            <h2 className="text-lg font-bold text-foreground">Entropy Solver</h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-sm">
              <span className="text-muted-foreground">
                <span className="text-foreground font-bold text-lg">{remaining.length}</span> players remaining
              </span>
            </div>
            <button
              onClick={handleReset}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80 text-xs font-medium transition"
            >
              <RotateCcw size={14} />
              Reset
            </button>
          </div>
        </div>

        <p className="text-sm text-muted-foreground mb-1">
          Select a player you guessed, then set the color for each attribute.
        </p>
        <p className="text-xs text-muted-foreground mb-4">
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-baseball-green inline-block" /> Exact</span>
          {" "}&nbsp;
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-baseball-yellow inline-block" /> Close</span>
          {" "}&nbsp;
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-muted inline-block" /> No match</span>
          {" "}&nbsp;
          <span className="text-muted-foreground/60 italic">(Team &amp; Born are never yellow in Batter Up mode)</span>
        </p>

        {/* Search */}
        <div ref={searchRef} className="relative mb-4">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSelectedPlayer(null);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              placeholder="Search player, team, or #number..."
              className="w-full pl-10 pr-4 py-2.5 bg-muted border border-border rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-baseball-blue focus:border-transparent"
              autoComplete="off"
            />
            {selectedPlayer && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-baseball-green font-medium">
                ✓
              </span>
            )}
          </div>
          {showSuggestions && filteredSuggestions.length > 0 && (
            <div className="absolute z-50 w-full mt-1 bg-card border border-border rounded-xl shadow-2xl max-h-72 overflow-y-auto">
              {filteredSuggestions.map((player) => (
                <button
                  key={player.player_id}
                  onClick={() => handleSelectPlayer(player)}
                  className="w-full px-4 py-2.5 text-left hover:bg-muted/80 transition-colors flex items-center justify-between border-b border-border/50 last:border-0"
                >
                  <div>
                    <span className="text-sm font-medium text-foreground">{player.player_name}</span>
                    <span className="text-xs text-muted-foreground ml-2">{player.team_name}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>#{player.jersey_number}</span>
                    <span>{player.position[0]}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Color selectors */}
        {selectedPlayer && (
          <div className="animate-slide-down space-y-4">
            <div className="bg-muted/50 rounded-xl p-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-baseball-blue flex items-center justify-center text-white text-xs font-bold">
                #{selectedPlayer.jersey_number ?? "?"}
              </div>
              <div className="flex-1">
                <div className="text-sm font-medium text-foreground">{selectedPlayer.player_name}</div>
                <div className="text-xs text-muted-foreground">
                  {selectedPlayer.team_name} &bull; {getTeamDivision(selectedPlayer.team_name)} &bull;{" "}
                  {selectedPlayer.born} &bull; {calculateAge(selectedPlayer.birth_date)}y &bull;{" "}
                  {selectedPlayer.position.join(", ")}
                </div>
              </div>
            </div>

            {/* 6 color rows matching real game columns */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              <ColorRow
                label="#"
                value={`#${selectedPlayer.jersey_number ?? "?"}`}
                color={colorInputs.jersey}
                onCycle={() => cycleColor("jersey")}
                canYellow={true}
              />
              <ColorRow
                label="Team"
                value={selectedPlayer.team_name}
                color={colorInputs.team}
                onCycle={() => cycleColor("team")}
                canYellow={false}
              />
              <ColorRow
                label="Div"
                value={getTeamDivision(selectedPlayer.team_name)}
                color={colorInputs.div}
                onCycle={() => cycleColor("div")}
                canYellow={true}
              />
              <ColorRow
                label="Born"
                value={selectedPlayer.born}
                color={colorInputs.born}
                onCycle={() => cycleColor("born")}
                canYellow={false}
              />
              <ColorRow
                label="Age"
                value={String(calculateAge(selectedPlayer.birth_date))}
                color={colorInputs.age}
                onCycle={() => cycleColor("age")}
                canYellow={true}
              />
              <ColorRow
                label="Pos"
                value={selectedPlayer.position[0]}
                color={colorInputs.pos}
                onCycle={() => cycleColor("pos")}
                canYellow={true}
              />
            </div>

            <button
              onClick={handleApplyGuess}
              className="w-full py-3 bg-baseball-blue text-white rounded-xl text-sm font-medium hover:bg-baseball-blue/90 transition shadow-lg shadow-baseball-blue/20 flex items-center justify-center gap-2"
            >
              <ChevronRight size={16} />
              Apply Guess
            </button>
          </div>
        )}
      </div>

      {/* Guess History */}
      {guesses.length > 0 && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-lg">
          <div className="px-6 py-4 border-b border-border">
            <div className="flex items-center gap-2">
              <TrendingUp size={18} className="text-baseball-green" />
              <h2 className="text-lg font-bold text-foreground">Guess History</h2>
              <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                {guesses.length}
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left px-3 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Player</th>
                  <th className="text-center px-2 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">#</th>
                  <th className="text-center px-2 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Team</th>
                  <th className="text-center px-2 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Div</th>
                  <th className="text-center px-2 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Born</th>
                  <th className="text-center px-2 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Age</th>
                  <th className="text-center px-2 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Pos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {guesses.map((entry, idx) => (
                  <tr key={idx} className="hover:bg-muted/30 transition-colors">
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-foreground text-sm">{entry.guess.player_name}</div>
                      <div className="text-xs text-muted-foreground">{entry.guess.team_name}</div>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <ColorCell color={entry.result.jersey}>#{entry.guess.jersey_number ?? "?"}</ColorCell>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <ColorCell color={entry.result.team}>{entry.guess.team_name}</ColorCell>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <ColorCell color={entry.result.div}>{getTeamDivision(entry.guess.team_name)}</ColorCell>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <ColorCell color={entry.result.born}>{entry.guess.born}</ColorCell>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <ColorCell color={entry.result.age}>{calculateAge(entry.guess.birth_date)}</ColorCell>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <ColorCell color={entry.result.pos}>{entry.guess.position[0]}</ColorCell>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Suggestions */}
      {guesses.length > 0 && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-lg">
          <div className="px-6 py-4 border-b border-border">
            <div className="flex items-center gap-2">
              <Sparkles size={18} className="text-baseball-yellow" />
              <h2 className="text-lg font-bold text-foreground">Best Next Guesses</h2>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Ranked by information entropy (higher = more likely to narrow down)
            </p>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {computedBest.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground text-sm">
                {remaining.length === 0
                  ? "No players match. Try resetting."
                  : remaining.length === 1
                  ? "Only one player remains!"
                  : "Calculating..."}
              </div>
            ) : (
              <div className="divide-y divide-border">
                {computedBest.map((item, idx) => (
                  <div
                    key={item.player.player_id}
                    className="px-6 py-3 flex items-center justify-between hover:bg-muted/30 transition-colors cursor-pointer"
                    onClick={() => {
                      handleSelectPlayer(item.player);
                      solverRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-muted-foreground font-mono w-5 text-right">{idx + 1}.</span>
                      <div className="w-7 h-7 rounded-lg bg-baseball-blue/20 flex items-center justify-center text-xs font-bold text-baseball-blue">
                        #{item.player.jersey_number ?? "?"}
                      </div>
                      <div>
                        <div className="text-sm font-medium text-foreground">{item.player.player_name}</div>
                        <div className="text-xs text-muted-foreground">
                          {item.player.team_name} &bull; {item.player.position[0]} &bull;{" "}
                          {calculateAge(item.player.birth_date)}y
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <div className="text-xs text-muted-foreground">Entropy</div>
                        <div className="text-sm font-mono font-medium text-baseball-yellow">
                          {item.entropy.toFixed(2)}
                        </div>
                      </div>
                      <ChevronRight size={14} className="text-muted-foreground" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================
// BACKTEST TAB
// ============================

function BacktestTab() {
  const [results, setResults] = useState<BacktestResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState("");
  const [eligiblePlayers, setEligiblePlayers] = useState<Player[]>([]);
  const [playersReady, setPlayersReady] = useState(false);

  // Load player data
  useEffect(() => {
    async function load() {
      for (let i = 0; i < 5; i++) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const players = await fetchCDNPlayers(getDateStr(d));
        if (players.length > 0) {
          setEligiblePlayers(players.filter(isEligibleForPool));
          setPlayersReady(true);
          break;
        }
      }
    }
    load();
  }, []);

  const runBacktest = useCallback(async () => {
    if (!playersReady || loading) return;
    setLoading(true);
    setResults([]);
    setProgress("Loading games...");

    try {
      // Fetch games
      let games: Game[] = [];
      for (let i = 0; i < 5; i++) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const g = await fetchCDNGames(getDateStr(d));
        if (g.length > 0) {
          games = g;
          break;
        }
      }

      // Get last 15 games
      const sorted = [...games].sort((a, b) => b.game_number - a.game_number);
      const last15 = sorted.slice(0, 15);

      // Fetch players
      let players: Player[] = [];
      for (let i = 0; i < 5; i++) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const p = await fetchCDNPlayers(getDateStr(d));
        if (p.length > 0) {
          players = p;
          break;
        }
      }

      const eligible = players.filter(isEligibleForPool);
      const playerMap = new Map<string, Player>();
      for (const p of players) {
        playerMap.set(p.player_id, p);
      }

      const backtestResults: BacktestResult[] = [];

      for (let i = 0; i < last15.length; i++) {
        const game = last15[i];
        setProgress(`Testing Game #${game.game_number}: ${game.player_name} (${i + 1}/${last15.length})`);

        // Yield to UI
        await new Promise((resolve) => setTimeout(resolve, 50));

        const answer = playerMap.get(String(game.player_id));
        if (!answer) {
          backtestResults.push({
            game,
            answer: null,
            guessesNeeded: -1,
            maxGuesses: 8,
            poolSizes: [],
            success: false,
          });
          continue;
        }

        const result = runBacktestForGame(answer, eligible);
        backtestResults.push({
          game,
          answer,
          guessesNeeded: result.guessesNeeded,
          maxGuesses: 8,
          poolSizes: result.poolSizes,
          success: result.success,
        });
      }

      setResults(backtestResults);
      setProgress("");
    } catch (e) {
      setProgress(`Error: ${e instanceof Error ? e.message : "Unknown"}`);
    } finally {
      setLoading(false);
    }
  }, [playersReady, loading]);

  if (!playersReady) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="w-8 h-8 text-baseball-blue animate-spin" />
        <span className="text-muted-foreground text-sm">Loading player data...</span>
      </div>
    );
  }

  const avgGuesses =
    results.length > 0
      ? (
          results.filter((r) => r.success).reduce((sum, r) => sum + r.guessesNeeded, 0) /
          results.filter((r) => r.success).length
        ).toFixed(1)
      : "—";

  const successRate =
    results.length > 0
      ? `${((results.filter((r) => r.success).length / results.filter((r) => r.answer !== null).length) * 100).toFixed(0)}%`
      : "—";

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="bg-card rounded-2xl border border-border p-6 shadow-lg">
        <div className="flex items-center gap-2 mb-3">
          <BarChart3 size={20} className="text-baseball-yellow" />
          <h2 className="text-lg font-bold text-foreground">Solver Backtest</h2>
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          Tests the entropy-based solver against the last 15 real games. For each game, the solver picks the
          highest-entropy guess, computes the actual color result against the answer, filters the player pool,
          and repeats until the answer is found or 8 guesses are used.
        </p>

        <div className="flex items-center gap-4 mb-4 text-sm">
          <div className="bg-muted/50 rounded-lg px-4 py-2">
            <div className="text-muted-foreground text-xs">Player Pool</div>
            <div className="text-foreground font-bold">{eligiblePlayers.length} eligible</div>
          </div>
          <div className="bg-muted/50 rounded-lg px-4 py-2">
            <div className="text-muted-foreground text-xs">Games Tested</div>
            <div className="text-foreground font-bold">{results.length}</div>
          </div>
          <div className="bg-muted/50 rounded-lg px-4 py-2">
            <div className="text-muted-foreground text-xs">Success Rate</div>
            <div className="text-foreground font-bold">{successRate}</div>
          </div>
          <div className="bg-muted/50 rounded-lg px-4 py-2">
            <div className="text-muted-foreground text-xs">Avg Guesses</div>
            <div className="text-foreground font-bold">{avgGuesses}</div>
          </div>
        </div>

        <button
          onClick={runBacktest}
          disabled={loading}
          className="w-full py-3 bg-baseball-blue text-white rounded-xl text-sm font-medium hover:bg-baseball-blue/90 transition shadow-lg shadow-baseball-blue/20 flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              {progress}
            </>
          ) : (
            <>
              <Play size={16} />
              Run Backtest (Last 15 Games)
            </>
          )}
        </button>
      </div>

      {/* Results */}
      {results.length > 0 && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-lg">
          <div className="px-6 py-4 border-b border-border">
            <h2 className="text-lg font-bold text-foreground">Results</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">#</th>
                  <th className="text-left px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Player</th>
                  <th className="text-center px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Guesses</th>
                  <th className="text-center px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Pool Trace</th>
                  <th className="text-center px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {results.map((r) => (
                  <tr key={r.game.game_number} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{r.game.game_number}</td>
                    <td className="px-4 py-3 text-foreground font-medium">
                      {r.game.player_name}
                      {r.answer && (
                        <div className="text-xs text-muted-foreground">
                          {r.answer.team_name} &bull; {r.answer.position[0]} &bull; #{r.answer.jersey_number}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`font-bold text-lg ${
                          r.guessesNeeded <= 3
                            ? "text-baseball-green"
                            : r.guessesNeeded <= 5
                            ? "text-baseball-yellow"
                            : "text-baseball-red"
                        }`}
                      >
                        {r.guessesNeeded > 0 ? r.guessesNeeded : "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center gap-1 justify-center flex-wrap">
                        {r.poolSizes.map((size, idx) => (
                          <span
                            key={idx}
                            className={`text-xs px-1.5 py-0.5 rounded ${
                              idx === 0
                                ? "bg-muted text-muted-foreground"
                                : size <= 5
                                ? "bg-baseball-green/20 text-baseball-green"
                                : size <= 50
                                ? "bg-baseball-yellow/20 text-baseball-yellow"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {size}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {r.answer === null ? (
                        <span className="text-muted-foreground text-xs">No data</span>
                      ) : r.success ? (
                        <span className="flex items-center justify-center gap-1 text-baseball-green text-xs font-medium">
                          <CheckCircle size={14} /> Solved
                        </span>
                      ) : (
                        <span className="flex items-center justify-center gap-1 text-baseball-red text-xs font-medium">
                          <XCircle size={14} /> Failed
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================
// Sub-components
// ============================

function AttrCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-muted/50 rounded-xl p-3 text-center">
      <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">{label}</div>
      <div className="text-sm font-bold text-foreground">{value}</div>
    </div>
  );
}

function ColorRow({
  label,
  value,
  color,
  onCycle,
  canYellow,
}: {
  label: string;
  value: string;
  color: Color;
  onCycle: () => void;
  canYellow: boolean;
}) {
  const classMap: Record<Color, string> = {
    green: "bg-baseball-green text-white",
    yellow: "bg-baseball-yellow text-gray-900",
    white: "bg-muted text-muted-foreground",
  };

  const labelMap: Record<Color, string> = {
    green: "exact",
    yellow: "close",
    white: "none",
  };

  return (
    <button
      onClick={onCycle}
      className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-muted/50 transition cursor-pointer group"
      title={`Click to cycle: white → ${canYellow ? "yellow → " : ""}green → white`}
    >
      <span className="text-xs text-muted-foreground font-medium">{label}</span>
      <div
        className={`w-full rounded-lg px-2 py-1.5 text-xs font-bold text-center transition-all ${classMap[color]} group-hover:scale-105`}
      >
        {value}
      </div>
      <span className="text-[10px] text-muted-foreground/60 uppercase">{labelMap[color]}</span>
    </button>
  );
}

function Play({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polygon points="6 3 20 12 6 21 6 3" />
    </svg>
  );
}
