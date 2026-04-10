import { NextResponse } from "next/server";

const CDN_BASE = "https://d2p6wz32uy8hq3.cloudfront.net";

function getDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function GET() {
  try {
    // Try fetching player list from the most recent available date
    let players: unknown[] | null = null;

    for (let i = 0; i < 3; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = getDateStr(d);

      try {
        const res = await fetch(`${CDN_BASE}/players_mlb${dateStr}.json`, {
          next: { revalidate: 3600 },
        });
        if (!res.ok) continue;

        const data = await res.json();
        players = (data as { players?: unknown[] }).players || null;
        if (players && players.length > 0) break;
      } catch {
        continue;
      }
    }

    if (!players) {
      return NextResponse.json(
        { error: "Could not fetch player data" },
        { status: 502 }
      );
    }

    return NextResponse.json({
      players,
      count: players.length,
    });
  } catch (error) {
    console.error("Players API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
