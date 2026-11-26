# Package A.1 refinement (partial)
Extract over Package A. No new migration; Package A lobby migration required.
Run npx tsc --noEmit, node scripts/test-phase-7e-a1.cjs and npm run dev.
New lobby, own roster filtering, explicit human DM override, polling-based remote dice replay, and current-turn reserve filtering. Existing switch engine rules remain (no voluntary switch in round one; recall/release range applies). No new trainer initiative mechanics, lobby removal, deployment editing, or server presentation barrier. Remote playback may lag and combine multiple events; browser integration not verified. Full typecheck blocked by missing dependencies. Use a new multiplayer encounter for testing.
