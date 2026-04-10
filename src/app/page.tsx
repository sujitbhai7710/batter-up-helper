"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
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
} from "lucide-react";

// ============================
// Types (mirrored from lib for client use)
// ============================

interface Player {
  player_name: string;
  player_id: string;
  team_name: string;
  born: string;
  birth_date: string;
  position: string[];
  debut: number;
  jersey_number: number;
  team_history: { seasons: string; team: string; team_url: string; years: string }[];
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

interface GuessResult {
  team: Color;
  div: Color;
  born: Color;
  age: Color;
  pos: Color;
}

type Color = "green" | "yellow" | "white";

interface GuessEntry {
  guess: Player;
  result: GuessResult;
}

// ============================
// Client-side CDN Fetch Helpers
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
// Client-side MLB Data Logic
// ============================

const TEAM_DIVISION_MAP: Record<string, string> = {
  "Baltimore Orioles": "AL East", "Boston Red Sox": "AL East", "New York Yankees": "AL East",
  "Tampa Bay Rays": "AL East", "Toronto Blue Jays": "AL East",
  "Chicago White Sox": "AL Central", "Cleveland Guardians": "AL Central", "Detroit Tigers": "AL Central",
  "Kansas City Royals": "AL Central", "Minnesota Twins": "AL Central",
  "Houston Astros": "AL West", "Los Angeles Angels": "AL West", "Oakland Athletics": "AL West",
  "Seattle Mariners": "AL West", "Texas Rangers": "AL West",
  "Atlanta Braves": "NL East", "Miami Marlins": "NL East", "New York Mets": "NL East",
  "Philadelphia Phillies": "NL East", "Washington Nationals": "NL East",
  "Chicago Cubs": "NL Central", "Cincinnati Reds": "NL Central", "Milwaukee Brewers": "NL Central",
  "Pittsburgh Pirates": "NL Central", "St. Louis Cardinals": "NL Central",
  "Arizona Diamondbacks": "NL West", "Colorado Rockies": "NL West", "Los Angeles Dodgers": "NL West",
  "San Diego Padres": "NL West", "San Francisco Giants": "NL West",
};

function getTeamDivision(teamName: string): string {
  if (TEAM_DIVISION_MAP[teamName]) return TEAM_DIVISION_MAP[teamName];
  for (const [key, div] of Object.entries(TEAM_DIVISION_MAP)) {
    if (key.includes(teamName) || teamName.includes(key)) return div;
  }
  return "Unknown";
}

function calculateAge(birthDate: string): number {
  const birth = new Date(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

// ============================
// Client-side Solver Logic
// ============================

const INFIELD = ["1B", "2B", "3B", "SS"];
const OUTFIELD = ["LF", "CF", "RF"];
const PITCHER = ["SP", "RP"];
const isINF = (p: string) => INFIELD.includes(p);
const isOF = (p: string) => OUTFIELD.includes(p);
const isP = (p: string) => PITCHER.includes(p);

function filterPlayers(remaining: Player[], guessPlayer: Player, result: GuessResult): Player[] {
  return remaining.filter((p) => {
    if (p.player_id === guessPlayer.player_id) return false;

    if (result.team === "green" && p.team_name !== guessPlayer.team_name) return false;
    if (result.team === "yellow" && p.team_name === guessPlayer.team_name) return false;

    if (result.born === "green" && p.born !== guessPlayer.born) return false;

    const guessAge = calculateAge(guessPlayer.birth_date);
    const pAge = calculateAge(p.birth_date);
    if (result.age === "green" && pAge !== guessAge) return false;
    if (result.age === "yellow" && Math.abs(pAge - guessAge) > 2) return false;
    if (result.age === "white" && pAge === guessAge) return false;

    if (result.pos === "green" && p.position[0] !== guessPlayer.position[0]) return false;
    if (result.pos === "yellow") {
      const sameCat =
        (isINF(guessPlayer.position[0]) && isINF(p.position[0])) ||
        (isOF(guessPlayer.position[0]) && isOF(p.position[0])) ||
        (isP(guessPlayer.position[0]) && isP(p.position[0]));
      if (p.position[0] === guessPlayer.position[0] || !sameCat) return false;
    }
    if (result.pos === "white") {
      const sameCat =
        (isINF(guessPlayer.position[0]) && isINF(p.position[0])) ||
        (isOF(guessPlayer.position[0]) && isOF(p.position[0])) ||
        (isP(guessPlayer.position[0]) && isP(p.position[0]));
      if (sameCat) return false;
    }

    return true;
  });
}

function compareGuess(guess: Player, answer: Player): GuessResult {
  let team: Color = "white";
  if (guess.team_name === answer.team_name) team = "green";
  else if (getTeamDivision(guess.team_name) === getTeamDivision(answer.team_name)) team = "yellow";

  let div: Color = "white";
  const guessDiv = getTeamDivision(guess.team_name);
  const answerDiv = getTeamDivision(answer.team_name);
  if (guessDiv === answerDiv) div = "green";
  else if (guessDiv.slice(0, 2) === answerDiv.slice(0, 2)) div = "yellow";

  const born: Color = guess.born === answer.born ? "green" : "white";

  const guessAge = calculateAge(guess.birth_date);
  const answerAge = calculateAge(answer.birth_date);
  let age: Color = "white";
  if (guessAge === answerAge) age = "green";
  else if (Math.abs(guessAge - answerAge) <= 2) age = "yellow";

  let pos: Color = "white";
  if (guess.position[0] === answer.position[0]) pos = "green";
  else if (
    (isINF(guess.position[0]) && isINF(answer.position[0])) ||
    (isOF(guess.position[0]) && isOF(answer.position[0])) ||
    (isP(guess.position[0]) && isP(answer.position[0]))
  ) pos = "yellow";

  return { team, div, born, age, pos };
}

function calculateEntropy(guessPlayer: Player, possibleAnswers: Player[]): number {
  if (possibleAnswers.length <= 1) return 0;

  const patterns = new Map<string, number>();
  for (const answer of possibleAnswers) {
    if (answer.player_id === guessPlayer.player_id) continue;
    const result = compareGuess(guessPlayer, answer);
    const key = `${result.team}-${result.div}-${result.born}-${result.age}-${result.pos}`;
    patterns.set(key, (patterns.get(key) || 0) + 1);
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

function getBestGuesses(candidates: Player[], limit: number = 10): { player: Player; entropy: number }[] {
  if (candidates.length === 0) return [];
  if (candidates.length === 1) return [{ player: candidates[0], entropy: 0 }];

  // Sample if too many candidates to avoid UI freeze
  let pool = candidates;
  if (candidates.length > 200) {
    pool = [...candidates].sort(() => Math.random() - 0.5).slice(0, 200);
    // Always include actual candidates if < 200
    if (candidates.length <= 200) pool = candidates;
  }

  const scored = pool.map((guess) => ({
    player: guess,
    entropy: calculateEntropy(guess, candidates),
  }));

  return scored.sort((a, b) => b.entropy - a.entropy).slice(0, limit);
}

// ============================
// Tab types
// ============================

type TabId = "today" | "solver";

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
    <span className={`inline-flex items-center justify-center rounded px-2 py-1 text-xs font-bold min-w-[28px] ${classMap[color]}`}>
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
        <div className="max-w-5xl mx-auto px-4 py-3">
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
          <nav className="flex gap-1" role="tablist">
            <button
              role="tab"
              aria-selected={activeTab === "today"}
              onClick={() => setActiveTab("today")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                activeTab === "today"
                  ? "bg-baseball-blue text-white shadow-md"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              <Eye size={16} />
              Today&#39;s Answer
            </button>
            <button
              role="tab"
              aria-selected={activeTab === "solver"}
              onClick={() => setActiveTab("solver")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                activeTab === "solver"
                  ? "bg-baseball-blue text-white shadow-md"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              <Zap size={16} />
              Solver
            </button>
          </nav>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-6">
        {activeTab === "today" ? <TodayTab /> : <SolverTab />}
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card/50 mt-auto">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            Batter Up Helper &mdash; Not affiliated with MLB or Batter Up.
          </p>
          <div className="flex items-center gap-4">
            <a
              href="https://www.batter-up.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-baseball-blue hover:underline flex items-center gap-1"
            >
              Play Batter Up <ExternalLink size={12} />
            </a>
          </div>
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
    allGames: Game[];
  } | null>(null);
  const [archiveGames, setArchiveGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);

  useEffect(() => {
    async function fetchData() {
      try {
        // Try today, then yesterday, then 2 days ago
        let players: Player[] = [];
        let games: Game[] = [];
        let usedDate = "";

        for (let i = 0; i < 3; i++) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const dateStr = getDateStr(d);

          const [p, g] = await Promise.all([
            fetchCDNPlayers(dateStr),
            fetchCDNGames(dateStr),
          ]);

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
          allGames: games,
        });

        // Fetch archive
        const allArchiveGames: Game[] = [];
        const seenIds = new Set<number>();
        for (let i = 0; i < 7 && allArchiveGames.length < 30; i++) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const dateStr = getDateStr(d);
          const g = await fetchCDNGames(dateStr);
          for (const game of g) {
            if (!seenIds.has(game.game_number)) {
              seenIds.add(game.game_number);
              allArchiveGames.push(game);
            }
          }
        }
        allArchiveGames.sort((a, b) => b.game_number - a.game_number);
        setArchiveGames(allArchiveGames.slice(0, 30));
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
        <span className="text-muted-foreground text-sm">Fetching today&#39;s game...</span>
      </div>
    );
  }

  if (error || !todayData) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <AlertCircle className="w-8 h-8 text-baseball-red" />
        <span className="text-foreground font-medium">Unable to load today&#39;s game</span>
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
    ? `https://d2p6wz32uy8hq3.cloudfront.net/videos/${game.reveal_video}`
    : null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Today's Game Card */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-lg">
        {/* Game header */}
        <div className="bg-baseball-blue px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 text-white/80 text-sm">
                <Trophy size={16} />
                <span>Game #{game.game_number}</span>
                <span>&bull;</span>
                <span>{date}</span>
              </div>
              <h2 className="text-2xl font-bold text-white mt-1">Today&#39;s Answer</h2>
            </div>
            <div className="bg-white/20 rounded-lg px-3 py-1 text-white text-sm font-medium">
              {totalGames} games this season
            </div>
          </div>
        </div>

        <div className="p-6">
          {/* Spoiler toggle */}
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

          {/* Answer display */}
          {showAnswer && player && (
            <div className="animate-slide-down space-y-4">
              {/* Player name */}
              <div className="text-center mb-4">
                <h3 className="text-3xl font-bold text-foreground">{player.player_name}</h3>
                <p className="text-muted-foreground text-sm mt-1">
                  #{player.jersey_number} &bull; Debut {player.debut}
                </p>
              </div>

              {/* Attributes grid */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <AttributeCard label="Team" value={player.team_name} />
                <AttributeCard label="Division" value={getTeamDivision(player.team_name)} />
                <AttributeCard label="Born" value={player.born} />
                <AttributeCard label="Age" value={String(calculateAge(player.birth_date))} />
                <AttributeCard label="Position" value={player.position.join(", ")} />
              </div>

              {/* Video */}
              {videoUrl && (
                <div className="mt-4 rounded-xl overflow-hidden border border-border bg-black">
                  <video
                    controls
                    className="w-full max-h-[400px] mx-auto"
                    playsInline
                    preload="metadata"
                  >
                    <source src={videoUrl} type="video/mp4" />
                    Your browser does not support video playback.
                  </video>
                  {game.video_description && (
                    <p className="px-4 py-2 text-xs text-muted-foreground bg-muted/50">
                      {game.video_description}
                    </p>
                  )}
                </div>
              )}

              {/* Team history */}
              {player.team_history && player.team_history.length > 0 && (
                <div className="mt-4 bg-muted/30 rounded-xl p-4">
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">Team History</h4>
                  <div className="flex flex-wrap gap-2">
                    {player.team_history.map((th, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-muted rounded-lg text-sm text-foreground"
                      >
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
              <p className="text-muted-foreground">Click &quot;Reveal Answer&quot; to see today&#39;s player</p>
            </div>
          )}
        </div>
      </div>

      {/* Archive Section */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-lg">
        <div className="px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <BookOpen size={18} className="text-baseball-blue" />
            <h2 className="text-lg font-bold text-foreground">Game Archive</h2>
          </div>
          <p className="text-xs text-muted-foreground mt-1">Past game answers</p>
        </div>

        <div className="max-h-96 overflow-y-auto">
          {archiveGames.length === 0 ? (
            <div className="p-6 text-center text-muted-foreground text-sm">
              No archive data available
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-muted/50 sticky top-0">
                <tr>
                  <th className="text-left px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">#</th>
                  <th className="text-left px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Date</th>
                  <th className="text-left px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Player</th>
                  <th className="text-right px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {archiveGames.map((g) => (
                  <tr key={g.game_number} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{g.game_number}</td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">{g.game_date}</td>
                    <td className="px-4 py-3 text-foreground font-medium">{g.player_name}</td>
                    <td className="px-4 py-3 text-right">
                      {g.reveal_video && (
                        <a
                          href={`https://d2p6wz32uy8hq3.cloudfront.net/videos/${g.reveal_video}`}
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
          )}
        </div>
      </div>
    </div>
  );
}

// ============================
// SOLVER TAB
// ============================

function SolverTab() {
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [guesses, setGuesses] = useState<GuessEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [colorInputs, setColorInputs] = useState<GuessResult>({
    team: "white",
    div: "white",
    born: "white",
    age: "white",
    pos: "white",
  });
  const [showSuggestions, setShowSuggestions] = useState(false);


  const [playersLoaded, setPlayersLoaded] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Fetch player list
  useEffect(() => {
    async function loadPlayers() {
      try {
        for (let i = 0; i < 3; i++) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const dateStr = getDateStr(d);
          const players = await fetchCDNPlayers(dateStr);
          if (players.length > 0) {
            setAllPlayers(players);
            setPlayersLoaded(true);
            break;
          }
        }
      } catch {
        // silent fail
      }
    }
    loadPlayers();
  }, []);

  // Close suggestions on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Filter suggestions
  const filteredSuggestions = useMemo(() => {
    if (searchQuery.length < 2) return [];
    const q = searchQuery.toLowerCase();
    return allPlayers
      .filter(
        (p) =>
          p.player_name.toLowerCase().includes(q) ||
          p.team_name.toLowerCase().includes(q) ||
          String(p.player_id).includes(q)
      )
      .slice(0, 15);
  }, [searchQuery, allPlayers]);

  // Compute remaining players and best guesses
  const { remaining, bestGuesses: computedBest } = useMemo(() => {
    if (guesses.length === 0) {
      return { remaining: allPlayers, bestGuesses: [] as { player: Player; entropy: number }[] };
    }
    let rem = [...allPlayers];
    for (const { guess, result } of guesses) {
      rem = filterPlayers(rem, guess, result);
    }
    const best = getBestGuesses(rem, 10);
    return { remaining: rem, bestGuesses: best };
  }, [guesses, allPlayers]);

  function handleApplyGuess() {
    if (!selectedPlayer) return;
    const entry: GuessEntry = {
      guess: selectedPlayer,
      result: { ...colorInputs },
    };
    setGuesses((prev) => [...prev, entry]);
    setSearchQuery("");
    setSelectedPlayer(null);
    setColorInputs({ team: "white", div: "white", born: "white", age: "white", pos: "white" });
    setShowSuggestions(false);
  }

  function handleReset() {
    setGuesses([]);
    setSearchQuery("");
    setSelectedPlayer(null);
    setColorInputs({ team: "white", div: "white", born: "white", age: "white", pos: "white" });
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
    <div className="space-y-6 animate-fade-in">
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

        <p className="text-sm text-muted-foreground mb-4">
          Select a player you guessed, then set the color for each attribute. The solver will find the best next guess.
        </p>

        {/* Search input */}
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
              placeholder="Search player or team..."
              className="w-full pl-10 pr-4 py-2.5 bg-muted border border-border rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-baseball-blue focus:border-transparent"
              autoComplete="off"
            />
            {selectedPlayer && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-baseball-green font-medium">
                ✓ Selected
              </span>
            )}
          </div>

          {/* Suggestions dropdown */}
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
                    <span>{player.position[0]}</span>
                    <span>#{player.jersey_number}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Color selectors */}
        {selectedPlayer && (
          <div className="animate-slide-down space-y-4">
            {/* Selected player preview */}
            <div className="bg-muted/50 rounded-xl p-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-baseball-blue flex items-center justify-center text-white text-xs font-bold">
                {selectedPlayer.position[0]}
              </div>
              <div className="flex-1">
                <div className="text-sm font-medium text-foreground">{selectedPlayer.player_name}</div>
                <div className="text-xs text-muted-foreground">
                  {selectedPlayer.team_name} &bull; {selectedPlayer.born} &bull;{" "}
                  {calculateAge(selectedPlayer.birth_date)}y &bull; {selectedPlayer.position.join(", ")}
                </div>
              </div>
            </div>

            {/* Color selector rows */}
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <ColorRow
                label="Team"
                value={selectedPlayer.team_name}
                color={colorInputs.team}
                onCycle={() => cycleColor("team")}
              />
              <ColorRow
                label="Division"
                value={getTeamDivision(selectedPlayer.team_name)}
                color={colorInputs.div}
                onCycle={() => cycleColor("div")}
              />
              <ColorRow
                label="Born"
                value={selectedPlayer.born}
                color={colorInputs.born}
                onCycle={() => cycleColor("born")}
              />
              <ColorRow
                label="Age"
                value={String(calculateAge(selectedPlayer.birth_date))}
                color={colorInputs.age}
                onCycle={() => cycleColor("age")}
              />
              <ColorRow
                label="Position"
                value={selectedPlayer.position[0]}
                color={colorInputs.pos}
                onCycle={() => cycleColor("pos")}
              />
            </div>

            {/* Legend */}
            <div className="flex items-center gap-4 text-xs text-muted-foreground justify-center">
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-baseball-green" /> Exact match
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-baseball-yellow" /> Close
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-muted" /> No match
              </span>
            </div>

            {/* Apply button */}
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
                  <th className="text-left px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Player</th>
                  <th className="text-center px-3 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Team</th>
                  <th className="text-center px-3 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Div</th>
                  <th className="text-center px-3 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Born</th>
                  <th className="text-center px-3 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Age</th>
                  <th className="text-center px-3 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wider">Pos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {guesses.map((entry, idx) => (
                  <tr key={idx} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{entry.guess.player_name}</div>
                      <div className="text-xs text-muted-foreground">{entry.guess.team_name}</div>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <ColorCell color={entry.result.team}>{entry.guess.team_name}</ColorCell>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <ColorCell color={entry.result.div}>{getTeamDivision(entry.guess.team_name)}</ColorCell>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <ColorCell color={entry.result.born}>{entry.guess.born}</ColorCell>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <ColorCell color={entry.result.age}>{calculateAge(entry.guess.birth_date)}</ColorCell>
                    </td>
                    <td className="px-3 py-3 text-center">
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
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={18} className="text-baseball-yellow" />
                <h2 className="text-lg font-bold text-foreground">Best Next Guesses</h2>
              </div>
  
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Ranked by information entropy (higher = more likely to narrow down)
            </p>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {computedBest.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground text-sm">
                {remaining.length === 0
                  ? "No players match your constraints. Try resetting."
                  : remaining.length === 1
                  ? "Only one player remains!"
                  : "Calculating best guesses..."}
              </div>
            ) : (
              <div className="divide-y divide-border">
                {computedBest.map((item, idx) => (
                  <div
                    key={item.player.player_id}
                    className="px-6 py-3 flex items-center justify-between hover:bg-muted/30 transition-colors cursor-pointer"
                    onClick={() => {
                      handleSelectPlayer(item.player);
                      setActiveTabAndScroll();
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-muted-foreground font-mono w-5 text-right">
                        {idx + 1}.
                      </span>
                      <div className="w-7 h-7 rounded-lg bg-baseball-blue/20 flex items-center justify-center text-xs font-bold text-baseball-blue">
                        {item.player.position[0]}
                      </div>
                      <div>
                        <div className="text-sm font-medium text-foreground">
                          {item.player.player_name}
                        </div>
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

// Helper to set active tab from within SolverTab (for clicking suggestions)
function setActiveTabAndScroll() {
  // Scroll to top of solver
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ============================
// Sub-components
// ============================

function AttributeCard({ label, value }: { label: string; value: string }) {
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
}: {
  label: string;
  value: string;
  color: Color;
  onCycle: () => void;
}) {
  const classMap: Record<Color, string> = {
    green: "bg-baseball-green text-white",
    yellow: "bg-baseball-yellow text-gray-900",
    white: "bg-muted text-muted-foreground",
  };

  return (
    <button
      onClick={onCycle}
      className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-muted/50 transition cursor-pointer group"
      title={`Click to cycle color for ${label}`}
    >
      <span className="text-xs text-muted-foreground font-medium">{label}</span>
      <div className={`w-full rounded-lg px-2 py-1.5 text-xs font-bold text-center transition-all ${classMap[color]} group-hover:scale-105`}>
        {value}
      </div>
      <span className="text-[10px] text-muted-foreground/60 uppercase">
        {color === "green" ? "exact" : color === "yellow" ? "close" : "none"}
      </span>
    </button>
  );
}
