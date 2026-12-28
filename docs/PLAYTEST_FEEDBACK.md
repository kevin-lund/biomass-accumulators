# Biomass Accumulators — Playtest Feedback & Bug Triage Log

Tracks in-client Field Reports submitted from the live game (`https://biomass-accumulators.cloud.run`) along with design feedback, balance observations, and resolved bug fixes.

Fetch live reports from Firestore anytime with:
```bash
bun run reports                  # List open reports
bun run reports -- --all         # List all reports
bun run reports -- --id RPT-XXXX # Inspect full game state & action timeline
bun run reports -- --status RPT-XXXX fixed "Resolution summary"
```

---

## Resolved Reports

### [RPT-KUJB] Bump Biomass Victory Goal to 30
- **Category:** Balance · **Status:** Fixed (v0.8)
- **Note:** *"Games are much too short. Let's start by bumping biomass goal to 30."*
- **Resolution:** Updated `DEFAULT_BIOMASS_GOAL = 30` in `src/engine/engine.ts`, updated Title Screen copy and unit tests.

### [RPT-HQ5Z] Unmistakable Exerted Visual State & Instant-Read Ready Mana Counter
- **Category:** UX · **Status:** Fixed (v0.8)
- **Note:** *"I want a better indicator for exerted. A little symbol in the corner isn't distinct enough. Similarly, I want to very easily be able to grok the answer to the question 'how much mana do I have available from plants right now'."*
- **Resolution:** Added physical tap-tilt (`rotate(6.5deg)`), heavy desaturation/darkening, and bold diagonal `EXERTED` stamps to both Flora plates and Fauna tiles (`CardFrame.tsx` + `game-overhaul.css`), plus a glowing **Ready Mana Pool Gauge** (`◆ 3 READY · 2A 1V`) mounted directly beside `YOUR FLORA` (`ArenaView.tsx`).

### [RPT-K738] Remove Event Porthole & Use 2-Level Outer/Inner Card Borders
- **Category:** UX · **Status:** Fixed (v0.8)
- **Note:** *"Don't like the porthole for events. It's too small and doesn't really make sense. Let's use External borders around the whole card to differentiate the major types of cards Plants, creatures, and phenomena. Use internal borders of the images to differentiate between prey/predator etc."*
- **Resolution:** Replaced the circular porthole on Forces/Phenomena with a full `4:3` art window. Outer borders now clearly separate **Plants** (emerald-brass botanical plate), **Creatures** (unified bronze specimen card), and **Phenomena** (beveled obsidian-silver frame), while inner art window borders separate **Basic Plant / Megaflora / Prey (dome arch) / Predator (notched crimson apex) / Event / Weather / Adaptation**.

### [RPT-5SHN] Unfed Prey → Predator Dormancy Cascade Investigation & Visual Clarity
- **Category:** Bug · **Status:** Verified & Improved (v0.8)
- **Note:** *"Unfed prey didn't make it's predator unfed. That's probably wrong I think."*
- **Investigation (`Seed 1944888022`, Gen 6, 67 actions):** Running `isOrganismDormant` on the exact captured state confirmed that stressing Mara's `Kelp Bed #2` (`#66`) **did** make both `Blind Cave Fish #2` and its linked `Abyssal Anglerfish #5` Dormant (`UNFED`). Mara's action `#67` committed her *second* `Abyssal Anglerfish #3` (fed by healthy `Krill Swarm #1`).
- **Resolution:** Made `.tile-dormant-stamp` (`UNFED`) and `.state-dormant` borders dramatically louder/higher contrast so Unfed Predators & Prey pop across the board, and fixed a telemetry cap bug where `actionHistory.logLines` stopped capturing after `state.log`'s 90-line rolling cap.

### [RPT-4LSS] Rework `The Tidal Pool` Win Utility & Rename Mana → Energy
- **Category:** Balance / Design · **Status:** Fixed (v0.8.1)
- **Note:** *"‘Cleanse 1 and refresh 1 plant’ does very, very little... Don't plants always refresh at the end of the generation anyway?"*
- **Resolution:** Replaced Dusk-before-Dawn "Refresh Plant" no-ops on `The Tidal Pool`, `The Timber Pond`, `Axolotl Matriarch`, and `Cordyceps Bloom` with **`+1 Energy next Dawn`** (banked via `pendingBonusDawnMana` and delivered into `bonusMana.C` at Dawn), and renamed all player-facing **Mana** terminology & badges (`+1M` → `+1E`) to **Energy** across the entire UI, card copy, Card Forge, and GDD.

### [RPT-5NUW] Top-to-Bottom Tactility, Deck Riffle Shuffles & Epoch Evolution Ceremony
- **Category:** UX / Polish · **Status:** Fixed (v0.9)
- **Note:** *"I want card shuffle animations, and lots of other things to make the cards feel more tactile... riffle animation like Slay the Spire... see my new pack of cards prominently come down and get shuffled into my library."*
- **Resolution:** Built deterministic Dawn/Evolution/Reshuffle telemetry (`dawnByPlayer`, `lastReshuffleSeq`, `lastDrawSeq`), the flagship **Epoch Evolution Ceremony** (`EvolutionCeremony.tsx` — Biologist ability swap, Refill `5→6→7`, fanned Pack preview with `★ GUARANTEED TO HAND`, and library riffle merge), **2-half Slay-the-Spire Deck Riffle Shuffles** + dynamic stack thickness + clickable Draw/Discard drawers (`TabletopHud.tsx`), unified GPU **Tabletop Flight Layer** (`TabletopFlightLayer.tsx` — deals, reshuffles, plays, 180° Wasteland/Ambush flips, Force swoops, Niche lunges, Rival ghost flights, Energy orbs), **Hover-to-Preview Host Sockets**, **SVG Tether Dock/Snap/Regrow pulses**, **Biomass roll-up + delta pips**, expanded Web Audio foley (`sfx.ts`), and a persistent `1× / ⚡ Fast` animation speed toggle.

### [RPT-656M] Pare Back Low-Curve Card Complexity & Universal Side-Docked Object Explainer
- **Category:** Balance / Design / UX · **Status:** Fixed (v0.10)
- **Note:** *"Every card has multiple things going on. Especially for lower curve cards, we should pare back the complexity massively. Vanilla and French Vanilla creatures are fine."*
- **Resolution:** Simplified Pack I (and stray Pack II riders) across all 4 Biologists into crisp Vanilla & single-keyword French-Vanilla cards with clear Aspect stat/cost identities (`Leafcutter Column` `0E 2F` Vanilla, `Sidewinder` `1E 2T` Vanilla, `Secretary Bird` `1E 1T Swift`, `Horned Lizard` `2E 3F Gorge 1`, `Jerboa` & `Adélie Pebble Thief` `1E 1F Scavenge`, `Krill Swarm` `1E 2F Drift`, `Blind Cave Fish` `2E 2F Ambush`, `Mountain Goat` `2E 2F Hardy`, `Snap Freeze` `1E Parch`, `Sonar Pulse` `2E Draw 2`, `Cuckoo Usurper` moved to Pack II). Retired `Fierce` and `Symbiosis` umbrella tags, stripped all parenthetical reminder text and basic-Plant boilerplate across `CARDS`, added semantic keyword pills and clean vanilla dividers (`BASIC FLORA` / `APEX SPECIMEN` / `FIELD SPECIMEN`) on `CardFrame`, and built the universal auto-flipping side-docked `AnchoredExplainer` (`KeywordGlossary.tsx`) across Hand cards, Board units, Niches & Named Slots, Weather emblems, Draw/Discard Pile drawers, Field Compendium, and Dusk Showdown cards.

### [RPT-HYX3] 3-Epoch Biologist Portrait Evolution & Distinct Framing / Pose Variety
- **Category:** Art / UX · **Status:** Fixed (v0.11)
- **Note:** *"Scientist portraits all have the same framing and poses. Give some variety."*
- **Resolution:** Generated 12 traditional oil-on-canvas portraits (`4 Biologists × 3 Epochs`) with completely distinct camera angles, poses, lighting, and comedic escalation arcs — including a brand-new Scandinavian platinum-braided, navy-parka **Dr. Linnea Frost** distinct from Dr. Mara Vance. Wired dynamic Epoch I → II → III portraits into the **3D-flipping Epoch Evolution Ceremony** (`EvolutionCeremony.tsx`), live **Biologist Medallion** + hover popover thumbnails (`TabletopHud.tsx`), **Compendium 3-Epoch Triptych** (`FieldGuideView.tsx`), **Victory Census** (`ArenaView.tsx`), and **Title Screen** (`App.tsx`) with per-portrait focal alignment (`biologistPortraitFocus`).

### [Manual-001] Multi-action creatures (Desert Ostrich, Rattlesnakes) unable to Contest Niches
- **Category:** Bug · **Status:** Fixed (v0.7.1)
- **Resolution:** Moved `.fauna-action-overlay` outside `.fauna-art-wrap`'s `overflow: hidden` and updated 1-click creature selection to immediately highlight valid Niche slots while floating secondary `✦ Ability` / `⇄ Migrate` brass pills cleanly above the card.

### [RPT-KDPK / RPT-RJLG / RPT-QSD4 / RPT-5DPY / RPT-RHC2 / RPT-SXY6] 4-Track Power Budget & Balance Audit Overhaul
- **Category:** Balance / Architecture · **Status:** Fixed (v0.13)
- **Notes:** Banned active combat/removal abilities on Plants (`Venus Flytrap`), removed multi-curve-breakers (`Secretary Bird`, `Arctic Fox`), required a real downside on `1-Socket` creatures (`Jerboa`), and split power budgeting into separate card-type tracks.
- **Resolution:** Rebuilt `src/engine/powerBudget.ts` & `CardForgeView.tsx` into 4 dedicated Tracks (**Flora**, **Prey**, **Predator**, **Phenomenon**) with explicit Pack I–III allowances, shallower `Enters Exerted` Flora scaling (`0.00` on `0E`), `2-Socket` baselines with heavy `1-Socket` surcharges, `STACKED_CURVE_BREAKERS` penalties, and `PLANT_ACTIVE_ABILITY` guardrails. Reworked `Venus Flytrap` (passive `+1C` on rival Daylight Stress, zero active removal), `Secretary Bird` (`2E · 2T · Swift · 2-Socket`), `Arctic Fox` (`3E · 2T · Ambush · Displace · 2-Socket`), `Jerboa` (`0` Predator Sockets — cannot host Predators), `Mossy Nurse-Log` (`≥1 Plant`), `Flooded Grotto` (`Enters Exerted`), `Lichen Tundra` (`Pure F · Hardy · Enters Exerted`), `Musk Ox Phalanx` (`4E · 4F · Hardy`), `Snowy Owl` (`+Hardy`), and `Diamondback Matriarch` (`5E`).

### [RPT-3P6Z] Draw `1 → 2` & Pack I Plant Density
- **Category:** Balance / Design · **Status:** Fixed (v0.13)
- **Note:** *"We've still got some real card draw problems, especially when it comes to plant screw... Maybe we could get away with draw 2? Maybe only starting in tier 2?"*
- **Resolution:** Upgraded Dawn Draw to **`1/Gen` in Epoch I → `2/Gen` starting in Epoch II** (`getHandRefillTarget`), bumped every Biologist's Pack I starter deck to **6 Plants / 12 cards (50% Flora)**, and guaranteed **`≥2` Plants** in every opening 5-card hand.

### [RPT-MKE7] `The Tidal Pool` Energy-Only Win Bounty
- **Category:** Balance · **Status:** Fixed (v0.13)
- **Note:** *"Tidal pool should reward just an energy and no cleanse"*
- **Resolution:** Updated `NICHES.tidal_pool` to `bountyKey: 'bonus_energy_1'` (`Pool: 3 Bio · Win: +1 Energy next Dawn`) and updated unit tests.

### [RPT-N9VT] `Ambush` Prey/Predator Telegraphing & Board Host Counterplay
- **Category:** Balance / UX · **Status:** Fixed (v0.13)
- **Note:** *"Ambush probably needs to telegraph whether its a predator or prey. It should probably also show where it is on the board, and which creatures its attached to."*
- **Resolution:** `AMBUSH_FROM_HAND` now requires and immediately docks onto open Host Socket(s) on the board, rendering a face-down dashed **Prey** or **Predator** shadow tile (`CardFrame` `hideIdentity`) physically tethered to its Host(s) so opponents can snap the tether by stressing a Host before Dusk, while Niche tokens telegraph **`? Prey`** vs **`? Pred`**.

### [RPT-L9T5] Prominent 2-Level Card Borders
- **Category:** UX · **Status:** Fixed (v0.13)
- **Note:** *"Card border differences aren't prominent enough."*
- **Resolution:** Upgraded outer borders in `src/game-overhaul.css` to bold `4px` **Emerald Botanical** (Plants), **Burnished Bronze** (Creatures), and **Forged Obsidian-Silver** (Phenomena) frames, with `3.5px` high-contrast inner subtype borders (**Gold** Prey arch, **Crimson** Predator notch, **Gilded** Megaflora, **Amber** Event, **Sky** Weather, **Emerald** Adaptation).

### [RPT-G5WW] Slower Default Animations & Granular 4-Step Speed Control
- **Category:** UX · **Status:** Fixed (v0.13)
- **Note:** *"Animations are too fast across the board. Slow them down significantly and then add some more granularity to the speed toggle."*
- **Resolution:** Slowed default `1×` durations by ~`1.45×` across Tabletop Flights, Solo AI turns, Dusk Niche Showdown beats, and Evolution Ceremony, and upgraded the toolbar & Dusk Showdown speed toggles to 4 persisted steps: **`0.5×` (Relaxed) · `1×` (Standard) · `1.5×` (Brisk) · `2.5×` (Turbo)**.

---

## Logged Design, Art & Polish Backlog

*(All open playtest reports resolved! Ready for next playtest pass.)*
