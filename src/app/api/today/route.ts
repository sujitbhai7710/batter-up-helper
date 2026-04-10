import { NextResponse } from "next/server";

const CDN_BASE = "https://d2p6wz32uy8hq3.cloudfront.net";

function getDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function fetchWithDate(dateStr: string): Promise<{
  playersData: Record<string, unknown>;
  gamesData: Record<string, unknown>;
} | null> {
  try {
    const [playersRes, gamesRes] = await Promise.all([
      fetch(`${CDN_BASE}/players_mlb${dateStr}.json`, { next: { revalidate: 3600 } }),
      fetch(`${CDN_BASE}/games_batterup${dateStr}.json`, { next: { revalidate: 3600 } }),
    ]);

    if (!playersRes.ok || !gamesRes.ok) return null;

    const playersData = await playersRes.json();
    const gamesData = await gamesRes.json();
    return { playersData, gamesData };
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    // Try today, then yesterday, then 2 days ago
    const dates = [];
    for (let i = 0; i < 3; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      dates.push(getDateStr(d));
    }

    let result = null;
    let usedDate = "";

    for (const dateStr of dates) {
      result = await fetchWithDate(dateStr);
      if (result) {
        usedDate = dateStr;
        break;
      }
    }

    if (!result) {
      return NextResponse.json(
        { error: "Could not fetch data from CDN" },
        { status: 502 }
      );
    }

    const { playersData, gamesData } = result;
    const players = (playersData as { players?: Array<Record<string, unknown>> }).players || [];
    const games = (gamesData as { games?: Array<Record<string, unknown>> }).games || [];

    if (games.length === 0) {
      return NextResponse.json(
        { error: "No games found" },
        { status: 404 }
      );
    }

    // Find today's game (highest game number)
    const todayGame = games.sort(
      (a, b) => (b.game_number as number) - (a.game_number as number)
    )[0];

    const todayPlayer = players.find(
      (p) => p.player_id === String(todayGame.player_id)
    );

    return NextResponse.json({
      date: usedDate,
      game: todayGame,
      player: todayPlayer || null,
      totalGames: games.length,
      allGames: games,
      allPlayers: players,
    });
  } catch (error) {
    console.error("Today API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
