# Bellwater interactive preview — desktop checkpoint

Workspace: E:/Coding Apps/PokemonDND-2D, feat/2d-rpg-overhaul, base 397354a. No commits, deployment or production migrations.

Open localhost:3000/campaigns/world-preview after Discord login. Dev-only, loopback-only, session protected; production returns not found. Entry link on Adventures is dev-only.

The original Bellwater and Waterfall Trail mockups inform the world/quest/party/minimap layout. The existing The Bellwater Tower Encounter definition remains the source for scene locations, connections and choices. Original temporary tile rendering demonstrates the adapter boundary while PMDM licensing remains unresolved; this is not an adopted PMDM engine or final art. The optional Eevee walk sheet is read from the separate local resources folder only for private evaluation, not checked into DND source. Other sprites use the existing application's PokeAPI source. Original mockup PNG transfer remains pending.

Implemented: three traversable locations, tile collision, following sample party, keyboard and touch movement, NPC/portal/encounter interaction markers, current objective, minimap, party/region/journal panels, local reset and inspectable revisioned DND command envelopes. The preview sends no API writes; skill rolls, battle creation, real roster, saved exploration, multiplayer and real engine renderer connection remain pending. The existing campaign UI remains available.

Verification: bellwater-preview.test.cjs traverses all transitions, checks collision, followers, schema-valid commands and encounter lock. bellwater-preview.browser.cjs uses isolated Chrome and real React component with stub Next links/head, sample data, external sprite network blocked; desktop 1440x900 and mobile 390x844, 360x800 layout and controls verified. Browser fixture is not an authenticated live application test. See final test output for current typecheck.

Manual acceptance: enter preview from Adventures; walk north three steps to ferrymaster, interact with E; travel east through the marker; survey route markers; take north exit toward Lantern Tower; approach tower entrance and discover encounter; inspect local command; reset. Verify mobile directional buttons, minimap, journal and normal Adventures page. No save should occur.

Next: owner visual feedback; transfer approved design images; refine map/terrain art and real NPC sprites; verify RF4 isolated database suite; wire authoritative live campaign adventure and exact encounter transitions; PMDM integration requires license clarification and integration verification. Keep current original project and OptiPlex deployment untouched.
