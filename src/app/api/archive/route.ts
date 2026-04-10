import { NextResponse } from "next/server";

const CDN_BASE = "https://d2p6wz32uy8hq3.cloudfront.net";

function getDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get("limit") || "30", 10);

    // Try multiple dates to collect archive data
    const allGames: Array<Record<string, unknown>> = [];
    const seenIds = new Set<number>();

    for (let i = 0; i < 7 && allGames.length < limit; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = getDateStr(d);

      try {
        const res = await fetch(
          `${CDN_BASE}/games_batterup${dateStr}.json`,
          { next: { revalidate: 3600 } }
        );
        if (!res.ok) continue;

        const data = await res.json();
        const games = (data as { games?: Array<Record<string, unknown>> }).games || [];

        for (const game of games) {
          const gn = game.game_number as number;
          if (!seenIds.has(gn)) {
            seenIds.add(gn);
            allGames.push(game);
          }
        }
      } catch {
        // Skip failed dates
      }
    }

    // Sort by game number descending
    allGames.sort((a, b) => (b.game_number as number) - (a.game_number as number));

    return NextResponse.json({
      games: allGames.slice(0, limit),
      total: allGames.length,
    });
  } catch (error) {
    console.error("Archive API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch archive" },
      { status: 500 }
    );
  }
}
