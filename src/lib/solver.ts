// ============================
// Entropy-Based Solver
// ============================

import { Player, compareGuess, Color } from "./mlb-data";

const INFIELD = ["1B", "2B", "3B", "SS"];
const OUTFIELD = ["LF", "CF", "RF"];
const PITCHER = ["SP", "RP"];

const isINF = (p: string) => INFIELD.includes(p);
const isOF = (p: string) => OUTFIELD.includes(p);
const isP = (p: string) => PITCHER.includes(p);

export interface GuessResult {
  team: Color;
  div: Color;
  born: Color;
  age: Color;
  pos: Color;
}

export interface GuessEntry {
  guess: Player;
  result: GuessResult;
}

/**
 * Filter remaining players based on a guess and its result.
 */
export function filterPlayers(
  remaining: Player[],
  guessPlayer: Player,
  result: GuessResult
): Player[] {
  return remaining.filter((p) => {
    if (p.player_id === guessPlayer.player_id) return false;

    // Team constraints
    if (result.team === "green" && p.team_name !== guessPlayer.team_name) return false;
    if (result.team === "yellow" && p.team_name === guessPlayer.team_name) return false;

    // Born constraints
    if (result.born === "green" && p.born !== guessPlayer.born) return false;

    // Age constraints
    const guessAge = calculateYearAge(guessPlayer.birth_date);
    const pAge = calculateYearAge(p.birth_date);
    if (result.age === "green" && pAge !== guessAge) return false;
    if (result.age === "yellow" && Math.abs(pAge - guessAge) > 2) return false;
    if (result.age === "white" && pAge === guessAge) return false;

    // Position constraints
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

/**
 * Simplified age calculation (year-based only, avoids timezone issues on server)
 */
function calculateYearAge(birthDate: string): number {
  const birth = new Date(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

/**
 * Calculate information entropy for a guess against possible answers.
 * Higher entropy = more information gained = better guess.
 */
export function calculateEntropy(
  guessPlayer: Player,
  possibleAnswers: Player[]
): number {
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

/**
 * Get the best guesses using entropy-based strategy.
 * Returns top N scored guesses sorted by entropy descending.
 */
export function getBestGuesses(
  candidates: Player[],
  allPlayers: Player[],
  limit: number = 10
): { player: Player; entropy: number }[] {
  if (candidates.length === 0) return [];
  if (candidates.length === 1) return [{ player: candidates[0], entropy: 0 }];

  const guessPool = candidates;

  const scored = guessPool.map((guess) => {
    const entropy = calculateEntropy(guess, candidates);
    return { player: guess, entropy };
  });

  return scored
    .sort((a, b) => b.entropy - a.entropy)
    .slice(0, limit);
}

/**
 * Apply multiple guess results sequentially to filter players.
 */
export function applyGuesses(
  allPlayers: Player[],
  guesses: GuessEntry[]
): Player[] {
  let remaining = [...allPlayers];

  for (const { guess, result } of guesses) {
    remaining = filterPlayers(remaining, guess, result);
  }

  return remaining;
}
