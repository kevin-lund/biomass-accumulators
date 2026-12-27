# Biomass Accumulators — Living Game Design Document (v0.4)

> [!NOTE]
> **Status:** v0.4 Apex Standoff & AoE Scare Rework  
> Reworks Niche combat into a razor-clear **Territorial 1-Predator Standoff → Per-Prey AoE Scare → Surviving Prey Harvest** flow: max **1 Predator per player per Niche** (unless `Pack`), losing Predator stays unscathed unless beaten by a Clash-Dominance card (`Snow Leopard`, `Orca Pod`), leftover **Breakthrough Threat** subtracts from **every opposing Prey individually**, only Prey hitting `0F` are Hunted & Stressed for a **flat `+1` Predator Hunt Bounty**, Threat compresses to **`1T–4T`** (`2.05 BP/pt` + `+0.35` Apex Dominance above `2T`), and extra/Home Predators gain **Home Exert abilities** (`Sidewinder` Rally `+1T`, `Secretary Bird` Stomp `-1F`, `Archerfish` Water Jet `-1F`).

---

## 1. High Concept & Design Pillars

**Biomass Accumulators** is a **digital, tactile, multiplayer competitive card game** (supporting **1v1** and **4-Player Free-For-All**) where players physically link a 3-tier ecosystem (`Plants → Prey → Predators`), leverage intact food chains to power **Forces**, and send Prey & Predators into shared central **Niches** to harvest, hunt, and accumulate **Biomass** toward victory.

### Core Design Tenets
1. **Visible, Physical Food Chains:** Organisms literally **dock and tether** onto the organisms feeding them (`Plant → Prey → Predator`), so breaking or reinforcing a link is immediately visible and strategically central.
2. **Interactive Victory ("Niches = Combat, Direct Biomass = Burn"):** Creatures have **`0` passive Victory Points** just for sitting on your board. To win, your ecosystem must venture out to **harvest Niches, hunt rival Prey, or execute rare Aspect-specific Biomass engines**.
3. **Disruption Without Hard Resets:** Interference temporarily **Stresses** organisms (snapping upward links and making dependents Dormant until re-fed or Migrated) rather than wiping boards back to zero.
4. **Escalating Deck Evolution & Tempo Pacing (`Acclimating`):** Your single 30-card deck evolves automatically across **3 Epochs** (Gen 1–2 Pioneer → Gen 3–5 Thriving → Gen 6+ Apex), scaling your **Dawn Hand Refill (`5 → 6 → 7`)** alongside a stretched `1–7M` Mana curve. Freshly played Creatures enter **Acclimating** (summoning sickness) until next Dawn—giving rivals a window to react, while making **`Swift`** and **`Ambush`** sharp tempo weapons.
5. **Measured Parity Breaks:** Rather than flooding every card with symmetric lockouts, each Aspect earns iconic, carefully costed ways to bend core rules—**Permanent Adaptations**, **Constructed Niches**, **Frost Lockouts**, **Invasive Parasites**, and **Hidden Ambushes**.
6. **Ruthless Table Readability (4-Player Ready):** 1 active Epoch ability per Biologist, clean keyword vocabulary, icon-only **Trophic Pyramid** requirement badges, **Binary `Abundant`** (max 2 Food Sockets per host), and a **Hearthstone-style Zoomed Niche Resolution Showdown**.

---

## 2. Official Lexicon

### Time & Pacing
| Term | Definition |
| :--- | :--- |
| **Turn** | One player's single action beat (take 1 Action or Hard Pass). |
| **Generation** | One full cycle: `Dawn → Daylight (alternating Turns until all pass) → Dusk Showdown → Census`. |
| **Epoch (`I`, `II`, `III`)** | The 3 escalating chapters of a match (**Gen 1–2 Pioneer**, **Gen 3–5 Thriving**, **Gen 6+ Apex**), governing Evolution Pack unlocks, Dawn Hand Refill (`5 → 6 → 7`), Niche Biomass stakes, and each Biologist's **single active ability**. |

### Organisms, Aspects, & Card Types
| Term | Definition |
| :--- | :--- |
| **Aspect** | One of the 5 ecological affinities (`Verdant`, `Arid`, `Aquatic`, `Frigid`, `Umbral`). Each Organism and Force has 1 or 2 Aspects. |
| **Organism** | Any living card on the board (`Plants`, `Prey`, and `Predators`). |
| **Plant (Flora)** | Tier 1 Organism (`1/Gen` play limit). **Exerts** for Aspect Plant Mana and opens **1–2 Food Socket(s)** above it to dock Prey. Enters Ready unless marked `entersExerted`. |
| **Wasteland** | Any card from your hand played **face-down** as your `1/Gen` Flora play (`+1` Colorless Mana, **`0` Aspect fixing, `0` Food Sockets**). Prevents mana-screw without replacing real Plants. |
| **Prey** | Tier 2 Creature. Physically **docks** onto a matching Plant socket; primary Niche **Harvesters** via **`Forage`**; opens a **Predator Socket** above it. |
| **Predator** | Tier 3 Creature. Physically **docks** onto matching Prey socket(s); Niche **Hunters & Bodyguards** via **`Threat`** (shielding allied Prey and earning **Hunt Bounty Biomass** by overwhelming rival Prey). |
| **Force** | Non-Organism spell (`Event` = one-shot, `Weather` = table-wide Generation effect, `Adaptation` = **permanent board aura**; arbitrary count allowed, balanced via cost). |

### States, Links, & Contest Terms
| Term | Definition |
| :--- | :--- |
| **Biomass (Score)** | **Permanent accumulated Victory Points** earned across Generations (first to **20** in 1v1 / **22** in 4P FFA wins at Census). Creatures provide **`0` passive Biomass** on their own. |
| **Acclimating** | Summoning sickness on freshly played Creatures: **cannot Contest Niches, Drift, or use Exert abilities** until your next Dawn. **CAN** still host higher-tier Creatures docked above them! Bypassed by **`Swift`** and **`Ambush`**. |
| **Healthy** | Normal active state: feeds docked upper tiers, satisfies Force prerequisites, can Exert/Contest (once Acclimated). |
| **Stressed** | Deactivated state: cannot Exert, Contest, or feed docked upper tiers (immediately snapping upward links). Plants automatically regrow at Dawn; Creatures recover once re-fed. |
| **Unfed / Dormant** | State of a Creature whose lower Food Link snapped (its host became Stressed). Cannot Contest Niches, activate abilities, or satisfy Force prerequisites until its host recovers or it **Migrates** to an open matching socket. |
| **Exerted** | Used for Mana or an activated ability this Generation. **Still maintains its Food Links** and refreshes automatically at Dawn if Healthy. |
| **Sheltered / Exposed** | `Sheltered` = safe at Home in your food chain. `Exposed` = committed to a central **Niche** for the Generation. |
| **Forage / Threat** | `Forage` (Prey) claims a Niche's Biomass Pool. `Threat` (Predator) shields allied Prey, suppresses opposing Forage, and earns **Hunt Bounty Biomass** when overwhelming rival Prey. *(Rare tanks like `Territorial Hippo` carry **Defensive Threat**—shielding allied Prey without dealing Scare.)* |

### Core Keywords (v0.3)
1. **Verdant — `Symbiosis`:** Rewards intact food chains and allied board presence (e.g., `Strangler Fig` Climax Biomass, `Leafcutter Column` herd bonus, `Mycelial Bloom` anti-Dormancy Adaptation).
2. **Arid — `Fierce`:** Aggressive tempo payoff—gains bonus Forage/Threat or burst Biomass when claiming a Named Slot first or Stressing a rival.
3. **Aquatic — `Drift`:** Commit a Creature **face-up** to the central Currents without choosing a Niche yet; assign it to any open Niche simultaneously at Dusk *(hides **destination**, zero deduction leak)*.
4. **Frigid — `Hardy`:** Shrugs off the first Stress it would take each Generation (and thrives under symmetric Weather / attrition).
5. **Umbral — `Ambush`:** Play a Creature **face-down straight from your hand** directly into an open Niche slot (paying its Mana now and docking it onto an open Food Socket when it flips at Dusk; bypasses `Acclimating` and hides **identity** until Dusk!).
6. **Tempo — `Swift`:** Bypasses **`Acclimating`**—this Creature can Contest Niches, Drift, or activate Exert abilities the very Generation it enters play (visible on board, unlike hidden `Ambush`).
7. **Structural — `Abundant` (Binary):** Host organism has strictly **`2` Food Sockets** instead of `1` (binary, non-stacking cap of 2 to keep tabletop food chains clean and legible).
8. **Parasitic — `Invasive`:** Docks onto an **opponent's** Healthy Plant (`Cuckoo Usurper`) or Prey (`Sea Lamprey`) across the Horizon!

---

## 3. The 5 Ecosystem Aspects & 4 Playable Biologists

Every Aspect balances **Niche Contesting ("Combat")** with distinct **Parity Breaks**, **Direct/Multiplier Biomass ("Burn")**, and **Food-Chain Manipulation**:

| Aspect | Food-Chain & Link Identity | Niche Role ("Combat") | Signature Parity Breaks & Biomass Engines |
| :--- | :--- | :--- | :--- |
| **Verdant** | **`Symbiosis`**, Binary **`Abundant`** Flora, & Wasteland reclamation (`Canopy Sprout`) | Wide **Forage** herds + **`Territorial Hippo`** defensive wall + **`The Timber Pond`** Constructed Niche | **Constructed Niche** (`Beaver Dam Engineer`), Permanent **`Mycelial Bloom`** & **`Cordyceps Bloom`**, **Climax Grove** (`Strangler Fig`), **`Venus Flytrap`** Snap-Trap |
| **Arid** | **Lean & Scrappy** — Cheapest curves; `Drought-Hardy` Prey feed even on Stressed Arid Plants | **`Fierce`** first-mover grabs, **`Swift`** shock raiders (`Secretary Bird`), high-Threat Hunts | **Predation Burn** (`Sidewinder`, `Diamondback Matriarch`, Dr. Solis Epoch III Hunt Bonus), `Flash Heat` burst Mana ritual |
| **Aquatic** | **Fluid Redundancy** — Tidal Plant refreshes, safe Sheltered retreats, & `Drift` Currents | **`Drift`** (hidden destination), **`Archerfish`** slot-denial, **`Orca Pod`** Wave-Wash | **Niche Multipliers** (`Axolotl Matriarch`), `Riptide Shift` repositioning, Daylight card draw (`Sonar Pulse`) |
| **Frigid** | **`Hardy`** — Resilient armor, slow `entersExerted` rich Flora (`Lichen Tundra Mat`), & Weather survival | High-**Threat** Predator bodyguards (`Polar Bear`, `Snow Leopard`), **`Musk Ox`** Scare shield | **Frost Lockouts** (`Snap Freeze` slot lock, `Glacier Seal` Niche freeze), **`Hibernation Den`** Adaptation, **`Polar Blizzard`** Weather |
| **Umbral** | **`Invasive` Parasitism** — Leech off rival Plants (`Cuckoo Usurper`) & Prey (`Sea Lamprey`) | **`Ambush`** (face-down **straight from hand** into Niches!) + **`Arctic Fox`** Shelter pierce | **Siphon / Drain** (`Sea Lamprey`, Dr. Vance Epoch III), `Crushing Depth` predator-gated removal |

### The 4 Playable Biologists (1 Active Epoch Ability at a Time)
Each Biologist swaps to **1 single active ability per Epoch** (losing the previous Epoch's ability when evolving at Gen 3 and Gen 6):

1. **Dr. Aris Solis** *(Arid / Savanna — Aggro Predation & Swift Raids)*
   - **Epoch I (`Field Surge`):** `1/Gen` — Stress 1 of your Healthy Plants to gain **`+1 Arid Mana`**.
   - **Epoch II (`Apex Instinct`):** Your first Predator committed to a Niche each Generation gains **`+1 Threat`**.
   - **Epoch III (`Predation Bounty`):** Whenever your Predator overwhelms opposing Prey at Dusk, gain **`+1` extra Hunt Bounty Biomass**.
2. **Dr. Mara Vance** *(Aquatic / Umbral — Hidden Ambush, Drift & Siphon)*
   - **Epoch I (`Deep Survey`):** `1/Gen` — Cycle 1 card from hand (discard 1, draw 1) & inspect the Horizon.
   - **Epoch II (`Tidal Redirect`):** `1/Gen` — Reposition a friendly Drifting or Ambushing Creature to another open slot.
   - **Epoch III (`Abyssal Siphon`):** Gain **`+1` extra Siphon Biomass** whenever an `Ambush` or `Drift` Creature wins a Niche at Dusk.
3. **Prof. Bramble** *(Verdant / Swamp & Understory — Symbiosis, Adaptations & Constructed Niches)*
   - **Epoch I (`Reclaim Soil`):** `1/Gen` (`0M` action beat) — Transform one of your face-down **Wastelands** into a Healthy **`Canopy Sprout`** (`V`, 1 Food Socket).
   - **Epoch II (`Root Network`):** Passive — Whenever you cast a **Force** or dock a Creature onto a Verdant Plant, your allied Creatures at Niches gain resilience / `+1F` synergy.
   - **Epoch III (`Climax Bloom`):** At Dusk, if you control **2+ Healthy Verdant Flora** with unbroken food chains, score **`+2` Climax Biomass**.
4. **Dr. Linnea Frost** *(Frigid / Polar & Boreal — Hardy Attrition, Weather & Frost Lockouts)*
   - **Epoch I (`Frost-Hardy Stock`):** `1/Gen` (`0M` action beat) — Grant **`Hardy`** until next Dawn to 1 of your Healthy Organisms.
   - **Epoch II (`Winter Reserve`):** Passive — Gain **`+1` Biomass** whenever an opposing Creature becomes Stressed by Weather or your Frost effects (up to 1/Gen), and keep your first `Hardy` trigger reinforced.
   - **Epoch III (`Glacial Dominance`):** At Dusk, score **`+2` Endurance Biomass** if you win a Niche containing a `Hardy` Creature or if **any** Niche was Sealed/Frozen this Generation.

---

## 4. Core Rules Spine (v0.3)

### 4.1 The 4-Phase Generation Loop

```mermaid
flowchart LR
    A["1. Dawn<br/>Clear Acclimating & Regrow · Refresh<br/>Sync Constructed Niches & Adaptations<br/>Fixed Epoch Evolution (Gen 3 & 6)<br/>Refill Hand (5 → 6 → 7) · Deal Niches"] --> B["2. Daylight<br/>Alternating 1-Action Turns<br/>(Play / Wasteland / Contest / Ambush / Pass)"]
    B --> C["3. Zoomed Dusk Showdown<br/>Drop Drifters · Flip Ambushes · Weather<br/>Step-by-Step Prey Harvest → Predator Clash<br/>Scare & Hunt Bounties → Verdict"]
    C --> D["4. Census<br/>Tally Permanent Biomass (Goal: 20)<br/>Keep Remaining Hand!"]
    D -->|No Winner| A
```

1. **Dawn (Automatic, Zero Popup Spam):**
   - **Clear Acclimating & Regrow:** Every Creature on board clears `Acclimating` (ready to Contest/Exert). Stressed Plants regrow to Healthy. `Unfed / Dormant` Creatures auto-relink (or auto-Migrate to an open matching socket). Permanent **Adaptations** apply (e.g., `Mycelial Bloom` prevents Verdant Prey Dormancy; `Hibernation Den` keeps sheltered Frigid Prey refreshed).
   - **Sync Constructed Niches:** If a Healthy `Beaver Dam Engineer` is active, **`The Timber Pond`** constructs as a **3rd Horizon Niche**; if Stressed/Dormant, the dam collapses!
   - **Fixed Epoch Evolution:** At **Gen 3 Dawn** (Epoch II) and **Gen 6 Dawn** (Epoch III), each player draws 1 guaranteed card from their newly unlocked Pack, shuffles the rest into their deck, swaps their Biologist to the new Epoch's single active ability, and scales **Dawn Hand Refill (`5 → 6 → 7`)**.
   - **Deal Niches:** Reveal 2 central Epoch Niches (Gen 1 = Setup with 0 Niches; Gen 2–5 = Epoch I–II; Gen 6+ = Apex Epoch III), plus any active Constructed Niche (up to 3 Horizon Niches).

2. **Daylight (Alternating 1-Action Turns):**
   - Take 1 Action: **Cultivate Flora (`1/Gen`, Plant or face-down Wasteland)**, **Play & Dock Creature** (enters `Acclimating` unless `Swift`), **Cast Force** (`Event`, `Weather`, or permanent `Adaptation`), **Contest / Drift / Ambush from Hand**, **Migrate / Activate Ability** (e.g., `Venus Flytrap` Snap-Trap, Biologist Epoch Coin), or **Hard Pass** (first to pass claims Initiative).

3. **Dusk (Zoomed Hearthstone-Style Animated Niche Showdown — v0.4 Apex Standoff & AoE Scare):**
   - **Territorial Predator Cap:** Each player may commit at most **1 Predator per Niche** (unless the Predator has the **`Pack`** keyword, e.g., `Orca Pod`). Extra Predators at Home unlock **Home Exert abilities** (`Sidewinder` Rally `+1T`, `Secretary Bird` Stomp `-1F`, `Archerfish` Water Jet `-1F`, `Diamondback Matriarch` Venom Strike).
   - Deterministic engine `combatSteps` replay each Niche sequentially on a full-screen zoomed arena with card lunges, per-card SVG energy projectiles, shield clash sparks, and synthesized Web Audio:
     1. **Reveals & Weather:** `Drift` drops, `Ambush` flips (docking Home afterward), `Polar Blizzard` / `Sandstorm` / `Monsoon Flood` ticks.
     2. **Apex Standoff (1v1 Predator Clash):** Both sides' Predators lunge (`1T–4T` scale) and clash directly. Opposing Threats cancel out 1-for-1 (`Breakthrough = max(0, Enemy Threat − Your Threat − Defensive Shields)`). Losing Predator returns Home **unscathed** unless defeated by a Clash-Dominance Predator (`Snow Leopard`, `Orca Pod` by `2+T`).
     3. **AoE Scare Wave & Flat Predator Hunt Bounty:** Breakthrough Threat sweeps across **every opposing Prey individually** (`Effective Forage = max(0, Raw Forage − Breakthrough)`). Only Prey reduced all the way to **`0F`** are Overwhelmed & **Stressed (`HUNTED!`)**. If a Predator overwhelms ≥1 Prey, it earns a **flat `+1` Predator Hunt Bounty Biomass** (plus card/Biologist bonuses like `Sidewinder`, `Polar Bear`, Dr. Solis III).
     4. **Surviving Prey Harvest Tally:** Every surviving Prey (`Effective Forage > 0`) lunges and sums its post-Scare Effective Forage cleanly up to the final score.
     5. **Verdict & Payout:** Highest `Effective Forage (> 0)` claims the Niche's **Biomass Pool** + Utility Bonus + Siphon/Multiplier bonuses (`Axolotl`, `Lamprey`, Vance III, Frost III, Bramble III).

4. **Census (Win Check — Keep Your Hand!):**
   - First player to reach **≥ 20 Accumulated Biomass** (1v1) or **≥ 22 Biomass** (4P FFA) wins! Players keep all unplayed cards in hand into the next Generation.

---

## 5. Power Budget System & Card Forge Studio (v0.4)

To keep all 59+ cards balanced across a stretched **`1–7M` convex Mana curve** and compressed **`1T–4T` AoE Threat scale**, every card is audited by a deterministic **Power Budget Dictionary** (`src/engine/powerBudget.ts`, CLI `bun run budget`) and editable live inside the in-app **Card Forge Studio** (`#forge`):

- **Convex Mana Budget & AoE Threat Calibration:** Higher-mana cards earn quadratically larger Power Budgets (`manaLinear + manaQuad` above `2M`). Because `1` point of Breakthrough Threat applies as an AoE to every opposing Prey and contests the 1v1 Standoff, **AoE Threat** is valued at **`2.05 BP/pt`** plus **`+0.35 BP`** Apex Dominance per point above `2T` (`3T = 6.50 BP`, `4T = 8.90 BP`), and **Defensive AoE Shield** is valued at **`1.50 BP/pt`**.
- **Tether & Prereq Credits:** Food sockets required, aspect pip density, `entersExerted` tempo tax, `min_healthy_plants` / `min_healthy_prey` / `healthy_creature` prerequisites, and Pack tier gating all contribute transparently to **Cost BP**, balanced against **Value BP** (`Forage`, `AoE Threat`, `Defensive Threat`, Binary `Abundant`, `Swift`/`Ambush`/`Hardy`/`Drift`/`Pack`/`Fierce`/`Symbiosis`, and tagged Effects).
- **Live Dev Studio (`#forge`):** 3-pane `100dvh` studio with full library filtering, live `CardFrame` multi-variant preview, real-time Cost vs. Value breakdown bars, interactive `0M→7M` convex scatter plot, 70-painting **Art Picker** (including all Expansion Art Vault paintings), live Formula Tuner (including AoE Threat & Apex Dominance sliders), and 1-click TypeScript/JSON export.

---

## 6. Empirical Playtest & Balance Telemetry (v0.4)

| Parameter | v0.4 Target / Observed | Notes |
| :--- | :--- | :--- |
| **Target Match Length** | **6–8 Generations** *(60-game AI sim avg: **6.22 Gens**)* | Acclimating + 20 Biomass goal + AoE Scare keeps matches crisp & interactive |
| **Biomass Win Goal** | **20** (1v1) · **22** (4P FFA) | Keeps Epoch III Apex cards & Climax engines decisive |
| **Predator / Prey Stat Scale** | **Predators `1T–4T`** · **Prey `2F–6F`** | Tight breakpoints make `+1T`/`-1F` tricks & `1T` bodyguards razor-sharp |
| **Card Pool** | **59 Unique Cards** (+ Tokens) across **4 Biologists** | All 5 Aspects (`V, A, Q, F, U`) fully playable |
| **4-Biologist Round-Robin (60 Games)** | `Aris` **63.3%** · `Bramble` **56.7%** · `Mara` **40.0%** · `Linnea` **40.0%** | Healthy parity across aggro, midrange, control, and ambush archetypes |
| **Deck & Pack Split** | **`10 / 10 / 10 = 30` cards** | Fixed Epoch Evolution at Gen 3 & Gen 6 (`Refill 5 → 6 → 7`) |
| **Binary `Abundant` Cap** | **Strictly Max `2` Food Sockets** | Clean board geometry and zero 3-way tether clutter |

---

## 7. Visual Identity & Art Direction

- **Card Art Style:** **Lush Painterly Traditional Oil Illustration** (visible brushwork, dramatic atmospheric ecology, high-craft digital TCG quality — zero text or frames baked into art).
- **Biologist Portraits:** **Quirky, zany field scientists painted in gritty traditional oil-on-canvas** (Rockwell/Leyendecker brushwork, realistic human features — strictly never glossy AI cartoon/Pixar).
- **Behavioral Storytelling Mandate:** Every organism illustration depicts a **real biological behavior or ecological trivia** in action (eating, stalking, yawning, leaping, defending, stealing pebbles, snapping shockwaves, constructing dams) — zero stoic static portraits.
- **Scene-First Anti-Cloned-Background Protocol:** Derive vantage point, scale, time of day, weather/lighting, micro-habitat, and color key directly from the organism's behavior using text-only Oil Style DNA (banning photography/lens jargon and never reusing full landscape images as style refs).
- **Frame 1 (Antique Brass & Field-Specimen Plaque):** 4 distinct card silhouettes (**Plant/Megaflora**, **Prey**, **Predator**, **Force** porthole), icon-only **Trophic Pyramid** requirement strip, `Acclimating` brass clock overlay, `❄ Hardy` frost ward, `❄ SEALED` / `❄ FROZEN` ice overlays, and `BEAVER DAM` constructed niche crest.
