# Batter Up Helper - Worklog

---
Task ID: 1
Agent: Main
Task: Research and understand Batter Up game mechanics

Work Log:
- Cloned https://github.com/pinchtab/pinchtab.git - discovered it's a browser automation tool, NOT a batter-up solver
- Visited https://www.batter-up.app/ using agent-browser automation
- Captured all network requests and identified key API endpoints:
  - Players: https://d2p6wz32uy8hq3.cloudfront.net/players_mlb{YYYY-MM-DD}.json
  - Games: https://d2p6wz32uy8hq3.cloudfront.net/games_batterup{YYYY-MM-DD}.json
- Downloaded and analyzed the main JS bundle (index-BDdd1yap.js, ~595KB)
- Extracted complete game logic for color comparison (green/yellow/white)

Stage Summary:
- Game is MLB player guessing (like Wordle) with 5 attributes: Team, Division, Born, Age, Position
- Color logic: Team (green=exact, yellow=same div), Div (green=exact, yellow=same league AL/NL), Born (green=exact only), Age (green=exact, yellow=within 2 years), Position (green=exact, yellow=same category INF/OF/P)
- 782 total games, 1074 players in the database
- Today's answer (#782): Teoscar Hernandez (Dodgers, LF, D.R., 33yo)

---
Task ID: 2
Agent: full-stack-developer
Task: Build Next.js website with daily answers, archive, and solver

Work Log:
- Created full Next.js 15 App Router project with TypeScript and Tailwind CSS
- Built 3 API routes: /api/today, /api/archive, /api/players
- Created single-page app with tab navigation (Today's Answer / Solver)
- Implemented complete client-side MLB data logic (division mapping, color comparison)
- Built entropy-based solver algorithm (Shannon entropy for optimal guess selection)
- Added player search with autocomplete, color cycling selectors, guess history
- Dark baseball-themed UI with custom color variables
- Set up cron job for daily auto-update at 12:00 AM IST

Stage Summary:
- Files created: src/app/page.tsx, src/app/globals.css, src/app/layout.tsx
- API routes: src/app/api/today/route.ts, src/app/api/archive/route.ts, src/app/api/players/route.ts
- Key features: spoiler toggle, video embed, team history, archive table, entropy solver
- Cron job ID: 77520 (runs daily at 12:00 AM IST / 6:30 PM UTC)
