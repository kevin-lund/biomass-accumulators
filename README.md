# Biomass Accumulators

A tactile digital competitive ecosystem card game where rival Biologists cultivate a 3-tier bottom-up food chain (**Plants → Prey → Predators**), cast tiered **Forces**, advance through **3 Ecological Succession Packs**, and contest central **Named-Slot Niches** for escalating **Bounties**.

## v0.1 1v1 Playable Prototype Features

- **Decoupled Deterministic Rules Engine (`src/engine/`)**
  - **4-Phase Generation Loop:** `Dawn (Stateless Top-Down Feeding & Succession Toggle) → Daylight (Alternating 1-Action Turns) → Dusk (Forage vs. Threat Niche Resolution) → Census (25 Healthy Biomass Win Check)`.
  - **30-Card (`10 / 10 / 10`) Starter Decks:**
    - **Dr. Aris Solis (`Arid`)** — Lean Aggro, Drought-Adapted feeding on Stressed Plants, Burn-Botany mana bursts, and Pack III **Saguaro Sanctuary** Megaflora.
    - **Dr. Mara Vance (`Aquatic + Umbral`)** — Face-up hovering **`Drift`** in Currents, face-down **`Lurk`** ambushes, **`Invasive`** Sea Lamprey food-leeching, slot Displacement, and Pack III **Hydrothermal Vent** Megaflora.
  - **6 Epoch I–III Named-Slot Niches** with locked slots, Scare-overwhelm Stress, and implicit mechanical synergy.
- **Play Modes:**
  - **Solo vs. AI** — Jump straight into a full 1v1 match immediately.
  - **Online 1v1 Rooms** — Sign in with Google to create or join 6-character room codes with real-time turn synchronization.
  - **Field Guide & Match Log** — Browse both 30-card starter decks, all 6 Epoch Niches, and save completed match history.

## Docs

- [Living Game Design Document](docs/GDD.md)
- [Vertical Slice Card Set](docs/VERTICAL_SLICE.md)

## Local Development

```bash
bun install
bun test
bun run build
npm start
```
