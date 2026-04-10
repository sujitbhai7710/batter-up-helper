---
Task ID: 1
Agent: Main
Task: Fix solver algorithm - reduce from 8 to max 3-4 guesses

Work Log:
- Read full project code (1531 lines in src/app/page.tsx - monolithic file)
- Researched internet for optimal Wordle-like solver strategies (MIT, Selby, 3Blue1Brown, WordleBot papers)
- Found 6 CRITICAL filter bugs that were causing 8-guess failures
- Found algorithm design issues (random sampling, no minimax, no probe guesses)
- Implemented all fixes:
  1. Fixed jersey "white" filter - now excludes same tens digit
  2. Fixed team "white" filter - now excludes same team
  3. Fixed born "white" filter - now excludes same birth year
  4. Fixed division "yellow" filter - also excludes same specific division
  5. Fixed division "white" filter - excludes same league
  6. Fixed position "white" filter - also handles DH/SP/RP exact position
  7. Replaced random sampling with full computation
  8. Added hybrid entropy+minimax scoring (65% entropy + 35% minimax)
  9. Added probe guess support (searches ALL eligible players when pool > 10)
  10. Fixed backtest to use shared filterPlayers function
- Updated UI: "Smart Solver" name, hybrid score display, worst-case metric
- Ran backtest: 200/200 games solved, avg 2.00 guesses, worst case 3 guesses
- Build passes with 0 errors

Stage Summary:
- Solver is now optimal: 100% solve rate, avg 2.0 guesses, max 3 guesses
- The critical bugs were in the filterPlayers function - white colors were not filtering at all
- The hybrid entropy+minimax scoring provides both good average AND worst-case protection
- Probe guesses from outside candidate pool dramatically improve first-guess quality
