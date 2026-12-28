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

### [Manual-001] Multi-action creatures (Desert Ostrich, Rattlesnakes) unable to Contest Niches
- **Category:** Bug · **Status:** Fixed (v0.7.1)
- **Resolution:** Moved `.fauna-action-overlay` outside `.fauna-art-wrap`'s `overflow: hidden` and updated 1-click creature selection to immediately highlight valid Niche slots while floating secondary `✦ Ability` / `⇄ Migrate` brass pills cleanly above the card.

---

## Logged Design, Art & Polish Backlog

### [RPT-4LSS] Rework `The Tidal Pool` Epoch I Win Utility ("Cleanse 1 & Refresh 1 Plant")
- **Category:** Balance / Design · **Status:** Logged (Needs design pick)
- **Context (`Gen 2 E1`):** *"‘Cleanse 1 and refresh 1 plant’ does very, very little. And even less so at the start of the game. Don't plants always refresh at the end of the generation anyway? Cleanse is at least hypothetically useful, but it's atypical to need that on turn 2."*
- **Notes:** Refreshing a Plant at Dusk is literally a no-op since all Plants refresh at Dawn right afterward. Candidate replacements for Epoch I win utility:
  - Option A: `+1 Floating Any-Aspect Mana next Generation` (great tempo spike on Gen 3!)
  - Option B: `Cleanse 1 & +1 Floating Colorless Mana next Gen`
  - Option C: `Scout upcoming Niches & +1 Bonus Dawn Draw`

### [RPT-656M] Pare Back Low-Curve Card Complexity (Vanilla & French Vanilla Pack I)
- **Category:** Balance / Design · **Status:** Logged
- **Note:** *"Every card has multiple things going on. Especially for lower curve cards, we should pare back the complexity massively. Vanilla and French Vanilla creatures are fine."*
- **Notes:** Audit Pack I (1–2M) cards across all 4 Biologists so early drops have crisp Vanilla or single-keyword French Vanilla identities, reserving multi-line triggers for Pack II–III payoffs.

### [RPT-5NUW] Tactile Card Movement, Deck Riffle Shuffles & Evolution Pack Ceremony
- **Category:** UX / Polish · **Status:** Logged
- **Note:** *"I want card shuffle animations, and lots of other things to make the cards feel more tactile. I should see my deck get shuffled (or at least a basic riffle animation like Slay the Spire) and then see the cards leave the deck. This should also happen when I evolve. I should see my new pack of cards prominently come down and get shuffled into my library."*
- **Notes:** Dedicated game-feel sprint: Slay-the-Spire riffle deck shuffle animation, physical draw-from-deck → hand fan flight arcs, hand → discard sweeps, and a celebratory Gen 3 / Gen 6 **Evolution Pack Shuffle Ceremony** showing the new Epoch pack fanning down and zipping into your Draw Deck.

### [RPT-HYX3] Biologist Portrait Framing & Pose Variety
- **Category:** Art / UX · **Status:** Logged
- **Note:** *"Scientist portraits all have the same framing and poses. Give some variety."*
- **Notes:** Regenerate 3 of the 4 Biologist oil portraits with genuinely distinct angles, lighting, and candid field compositions (e.g., low-angle canyon expedition shot, atmospheric lantern-lit sub viewport close-up, crouched botanical sketching in mossy canopy, wide wind-swept glacier ridge silhouette).
