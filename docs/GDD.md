# Biomass Accumulators — Living Game Design Document (v0.6)

> [!NOTE]
> **Status:** v0.6 Margin Sweep, Shared Grazing, Carrying Capacity, `Gorge` & `Scavenge`  
> Replaces brutal Winner-Take-All Niche scoring with **Margin Sweep + Shared Grazing** (every Pool take strictly capped by surviving **Forage Carrying Capacity**), and splits Prey into three distinct strategic roles: high-Forage **Contesters**, fragile **`Gorge X` Capitalizers** (`+X` bonus Biomass above the Pool cap when winning & surviving `>0F`), and **`Scavenge` Opportunists** (`+1` bonus Biomass above the Pool cap when not winning & surviving `>0F`). Builds on v0.5's 3-Tier Stress, `Parched` Plants, On-Board Parasites, `Nomadic` Migration, Aspect Succession, and Option 2 Strategic Energy Payment.

---

## 1. High Concept & Design Pillars

**Biomass Accumulators** is a **digital, tactile, multiplayer competitive card game** (supporting **1v1** and **4-Player Free-For-All**) where players physically link a 3-tier ecosystem (`Plants → Prey → Predators`), leverage intact food chains to power **Forces**, and send Prey & Predators into shared central **Niches** to harvest, hunt, and accumulate **Biomass** toward victory.

### Core Design Tenets
1. **Visible, Physical Food Chains:** Organisms literally **dock and tether** onto the organisms feeding them (`Plant → Prey → Predator`), so breaking, clogging, or upgrading a link is immediately visible and strategically central.
2. **Interactive Victory ("Niches = Combat, Direct Biomass = Burn"):** Creatures have **`0` passive Victory Points** just for sitting on your board. To win, your ecosystem must venture out to **harvest Niches, hunt rival Prey, or execute rare Aspect-specific Biomass engines**.
3. **3-Tier Ecological Stress (Economy vs. Tempo vs. Defense):** Stress feels distinct at every trophic rung—**Plants** get *Parched* (far-reaching short-term stun that regrows at Dawn), **Prey** Hunted at Dusk miss a full Generation of contesting, and **Predators** require a Sheltered Prey at Home to rest and recover!
4. **Escalating Deck Evolution & Tempo Pacing (`Acclimating`):** Your single 30-card deck evolves automatically across **3 Epochs** (Gen 1–2 Pioneer → Gen 3–5 Thriving → Gen 6+ Apex), scaling your **Dawn Hand Refill (`5 → 6 → 7`)** alongside a stretched `1–7M` Energy curve. Freshly played Creatures enter **Acclimating** (summoning sickness) until next Dawn—giving rivals a window to react, while making **`Swift`** and **`Ambush`** sharp tempo weapons.
5. **Measured Parity Breaks & Ecological Counterplay:** Each Aspect earns iconic, carefully costed ways to bend core rules—**Permanent Adaptations**, **Constructed Niches**, **Frost Lockouts**, **On-Board Invasive Parasites**, **Aspect Succession**, and **Hidden Ambushes**—each with tangible counterplay.
6. **Ruthless Table Readability (4-Player Ready):** 1 active Epoch ability per Biologist, clean keyword vocabulary, icon-only **Trophic Pyramid** requirement badges, **`Abundant`** (max 2 Food Sockets per host), **Option 2 Inline Strategic Energy Payment**, and a **Hearthstone-style Zoomed Niche Resolution Showdown**.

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
| **Plant (Flora)** | Tier 1 Organism (`1/Gen` play limit). **Exerts** for Aspect Plant Energy (`+1M`, or `+2M` Megaflora whose leftover change floats as Bonus Energy Crystals) and opens **1–2 Food Socket(s)** above it to dock Prey. Enters Ready unless marked `entersExerted`. |
| **Wasteland** | Any card from your hand played **face-down** as your `1/Gen` Flora play (`+1` Colorless Energy, **`0` Aspect fixing, `0` Food Sockets**). Prevents mana-screw without replacing real Plants. |
| **Prey** | Tier 2 Creature. Physically **docks** onto a matching Plant socket; primary Niche **Harvesters** via **`Forage`**; opens **1–2 Predator Socket(s)** above it. |
| **Predator** | Tier 3 Creature. Physically **docks** onto matching Prey socket(s); Niche **Hunters & Bodyguards** via **`Threat`** (shielding allied Prey and earning **Hunt Bounty Biomass** by overwhelming rival Prey). |
| **Force** | Non-Organism spell (`Event` = one-shot, `Weather` = table-wide Generation effect, `Adaptation` = **permanent board aura**; arbitrary count allowed, balanced via cost). |

### States, Links, & Contest Terms
| Term | Definition |
| :--- | :--- |
| **Biomass (Score)** | **Permanent accumulated Victory Points** earned across Generations (first to **20** in 1v1 / **22** in 4P FFA wins at Census). Creatures provide **`0` passive Biomass** on their own. |
| **Acclimating** | Summoning sickness on freshly played Creatures: **cannot Contest Niches, Drift, or use Exert abilities** until your next Dawn. **CAN** still host higher-tier Creatures docked above them! Bypassed by **`Swift`** and **`Ambush`**. |
| **Healthy** | Normal active state: feeds docked upper tiers, satisfies Force prerequisites, can Exert/Contest (once Acclimated). |
| **Parched (Tier 1 Plant Trap)** | Opponent Plant disruption (`Scorching Drought`, `Snap Freeze` Plant mode) **Parches** a Plant: if already Exerted it **Stresses immediately**; otherwise it becomes armed (`Parched`) for the Generation and **immediately Stresses the moment you Exert it**! Eliminates stalling while making which Plant you Exert deeply strategic. |
| **Stressed (3-Tier Rules)** | Deactivated state that snaps upward links and immediately starves/detaches any Parasite on that host:<br>• **Plants (Tier 1):** Always regrow automatically at the next Dawn; dependents go **Dormant** (NOT Stressed) and wake right back up.<br>• **Prey (Tier 2):** Daylight-Stressed Prey recover at upcoming Dawn if fed. **Dusk-Stressed Prey** (Hunted to `0F`, `Sandstorm`, `Frozen Pass` Hazard) skip the immediate Dawn and stay **Stressed for 1 full Generation**, then auto-recover at the following Dawn.<br>• **Predators (Tier 3 — Rest & Feed):** Skip immediate Dawn if Dusk-Stressed, and at Dawn **only recover if ≥1 linked Prey stayed Sheltered at Home** during the Generation that just ended (or via `Cleanse` / `Hibernation Den` / Dr. Frost II). |
| **Unfed / Dormant** | State of a Creature whose lower Food Link snapped (its host became Stressed). Cannot Contest Niches, activate abilities, or satisfy Force prerequisites until its host recovers—or if **`Nomadic`**, until it Migrates to an open matching socket. |
| **Exerted** | Used for Energy or an activated ability this Generation. **Still maintains its Food Links** and refreshes automatically at Dawn if Healthy. |
| **Sheltered / Exposed** | `Sheltered` = safe at Home in your food chain (and nurses wounded Predators above it!). `Exposed` = committed to a central **Niche** for the Generation. |
| **Forage / Threat** | `Forage` (Prey) claims a Niche's Biomass Pool. `Threat` (Predator) shields allied Prey, suppresses opposing Forage, and earns **Hunt Bounty Biomass** when overwhelming rival Prey. *(Rare tanks like `Territorial Hippo` carry **Defensive Threat**—shielding allied Prey without dealing Scare.)* |

### Core Keywords (v0.6)
1. **Verdant — `Symbiosis`:** Rewards intact food chains and allied board presence (`Strangler Fig` Climax Biomass, `Leafcutter Column` herd bonus, `Mycelial Bloom` anti-Dormancy Adaptation).
2. **Arid — `Fierce`:** Aggressive tempo payoff—gains bonus Forage/Threat, sting debuffs, or burst Biomass when contesting Niches or claiming Named Slots first.
3. **Aquatic — `Drift`:** Commit a Creature **face-up** to the central Currents without choosing a Niche yet; assign it to any open Niche simultaneously at Dusk *(hides **destination**, zero deduction leak)*.
4. **Frigid — `Hardy`:** Shrugs off the first Stress it would take each Generation (and thrives under symmetric Weather / attrition).
5. **Umbral — `Ambush`:** Play a Creature **face-down straight from your hand** directly into an open Niche slot (paying its Energy now and docking it onto an open Food Socket when it flips at Dusk; bypasses `Acclimating` and hides **identity** until Dusk!).
6. **Tempo — `Swift`:** Bypasses **`Acclimating`**—this Creature can Contest Niches, Drift, or activate Exert abilities the very Generation it enters play (visible on board, unlike hidden `Ambush`).
7. **Structural — `Abundant`:** Host organism has **`2` Food Sockets** instead of `1` (max 2 sockets per host to keep tabletop food chains clean and legible).
8. **Mobility — `Nomadic`:** Food sockets are strictly locked by default (creating meaningful early-vs-late ecosystem slot tension). Only **`Nomadic`** creatures (`Dromedary Camel`, `Desert Ostrich`, `Krill Swarm`, `Mountain Goat`, `Arctic Fox`, `Orca Pod`) or unanchored `Ambush` arrivals may use **Migrate** to shift sockets!
9. **Parasitic — `Invasive`:** Enters play **directly on the opponent's board** (`Cuckoo Usurper` on rival Plant, `Sea Lamprey` on rival Prey), physically clogging an open Food Socket and cursing its host (`Cuckoo` grants caster `+1 Bonus Dawn Draw` when host Plant is Exerted; `Lamprey` inflicts `-1F` & Siphons `1 Biomass` when host Prey Contests). **Ecological Counterplay:** Stressing the host immediately starves and detaches the Parasite to its caster's discard pile; `Cleanse` effects also purge Parasites!
10. **Capitalizer — `Gorge X`:** If you **win** this Niche and this Prey survives (`>0F`), harvest **`+X` bonus Biomass ABOVE the Niche Pool cap** (`Leafcutter Column`, `Horned Lizard`, `Mountain Goat` = `Gorge 1`; `Axolotl Matriarch` = `Gorge 2`). Rewards pairing fragile Capitalizers with high-Forage Contesters and Predator escorts!
11. **Opportunist — `Scavenge`:** If you do **not** win this Niche and this Prey survives (`>0F`), still harvest **`+1` bonus Biomass ABOVE the Niche Pool cap** (`Jerboa`, `Adélie Pebble Thief`)—cannot be shut out by Margin Sweep unless hunted to `0F`!

---

## 3. The 5 Ecosystem Aspects, Succession Tools & 4 Playable Biologists

Every Aspect balances **Niche Contesting ("Combat")** with distinct **Parity Breaks**, **Aspect Succession Tools** (to free or upgrade locked sockets), **Direct/Multiplier Biomass ("Burn")**, and **Food-Chain Manipulation**:

| Aspect | Food-Chain & Succession Identity | Niche Role ("Combat") | Signature Parity Breaks & Biomass Engines |
| :--- | :--- | :--- | :--- |
| **Verdant** | **`Symbiosis`**, **`Abundant`** 2-socket Flora, & Wasteland reclamation (`Canopy Sprout`) | Wide **Forage** herds + **`Territorial Hippo`** defensive wall + **`The Timber Pond`** Constructed Niche | **Constructed Niche** (`Beaver Dam Engineer`), Permanent **`Mycelial Bloom`** & **`Cordyceps Bloom`**, **Climax Grove** (`Strangler Fig`), **`Venus Flytrap`** Snap-Trap, **`Cuckoo Usurper`** Parasite |
| **Arid** | **Lean & Scrappy + Outcompete** — `Drought-Hardy` Prey ignore Stressed Arid Plants; **`Diamondback Matriarch`** can *Outcompete* (Decompose) an earlier Pack I–II Predator to claim its Arid Prey socket (`+1T`) | **`Fierce`** first-mover grabs, **`Swift`** shock raiders, **`Nomadic`** herds, high-Threat Hunts | **Predation Burn** (`Sidewinder`, `Diamondback Matriarch`, Dr. Solis III), `Flash Heat` burst Energy ritual, `Scorching Drought` Parch |
| **Aquatic** | **Fluid Redundancy + Bounce** — **`Riptide Shift`** modal can Bounce a Sheltered friendly Creature to hand to free its socket; `Drift` Currents & `Nomadic` `Krill Swarm` | **`Drift`** (hidden destination), **`Archerfish`** slot-denial, **`Orca Pod`** Wave-Wash | **Niche Multipliers** (`Axolotl Matriarch`), `Riptide Shift` Recall/Bounce, Daylight card draw (`Sonar Pulse`) |
| **Frigid** | **`Hardy` & `Abundant` Phalanxes** — `Musk Ox Phalanx` & `Alpine Refuge` (`Abundant`), `Nomadic` `Mountain Goat` / `Arctic Fox` / `Orca Pod` | High-**Threat** Predator bodyguards (`Polar Bear`, `Snow Leopard`), **`Musk Ox`** Scare shield | **Frost Lockouts** (`Snap Freeze` Parch/Slot freeze, `Glacier Seal` Niche freeze), **`Hibernation Den`** Adaptation (Cleanse/Purge Parasite), **`Polar Blizzard`** Weather |
| **Umbral** | **Aristocrats & On-Board Parasites** — **`Crushing Depth`** optional **Decompose friendly Creature (`-2M` & frees socket!)**; **`Sea Lamprey`** & **`Cuckoo Usurper`** clog rival sockets | **`Ambush`** (face-down **straight from hand** into Niches!) + **`Arctic Fox`** Shelter pierce | **Siphon / Drain** (`Sea Lamprey`, Dr. Vance III), `Crushing Depth` predator-gated removal |

### The 4 Playable Biologists (1 Active Epoch Ability at a Time)
Each Biologist swaps to **1 single active ability per Epoch** (losing the previous Epoch's ability when evolving at Gen 3 and Gen 6):

1. **Dr. Aris Solis** *(Arid — Aggro Predation, Outcompete & Swift Raids)*
   - **Epoch I (`Burn-Botany`):** `1/Gen` — Stress 1 of your Healthy Plants to gain **`+1 Arid Energy`**.
   - **Epoch II (`Desert Ambush`):** Passive — Your first Predator to claim an empty Named Slot each Generation gains **`+1 Threat`**.
   - **Epoch III (`Apex Trophy`):** Passive — Whenever your Predator overwhelms rival Prey at Dusk, gain **`+1` extra Hunt Bounty Biomass**.
2. **Dr. Mara Vance** *(Aquatic / Umbral — Hidden Ambush, Drift, Bounce & Siphon)*
   - **Epoch I (`Abyssal Recon`):** `1/Gen` — Cycle 1 card from hand (discard 1, draw 1) & scout the next Epoch Niche.
   - **Epoch II (`Current Shift`):** `1/Gen` — Recall a Drifting/Ambushing Creature safely Home, or move it into Currents.
   - **Epoch III (`Twilight Siphon`):** Passive — Whenever an `Ambush` or `Drift` Creature helps win a Niche at Dusk, steal **`+1` Siphon Biomass** from the rival.
3. **Prof. Bramble** *(Verdant / Swamp & Understory — Symbiosis, Adaptations & Constructed Niches)*
   - **Epoch I (`Reclaim Soil`):** `1/Gen` (`0M` action beat) — Transform one of your face-down **Wastelands** into a Healthy **`Canopy Sprout`** (`V`, 1 Food Socket).
   - **Epoch II (`Root Network`):** Passive — Your first Prey to Contest a Niche each Generation gains **`+1 Forage`** (**`+2F`** if docked onto an `Abundant` Plant).
   - **Epoch III (`Climax Bloom`):** Passive — At Dusk, gain **`+2` Biomass** if you control an unbroken 3-tier chain (`Plant → Prey → Predator`).
4. **Dr. Linnea Frost** *(Frigid / Polar & Boreal — Hardy Attrition, Weather & Frost Lockouts)*
   - **Epoch I (`Frost-Hardy Stock`):** `1/Gen` (`0M` action beat) — Give a Healthy Creature **`Hardy`** this Generation.
   - **Epoch II (`Winter Reserve`):** Passive — Whenever you Hard Pass first, **Cleanse 1 Stressed organism (or purge 1 Parasite)** & gain **`+1` Bonus Dawn Draw**.
   - **Epoch III (`Glacial Dominance`):** Passive — Uncontested Niches you win (rival has `0` Effective Forage) award **`+2` extra Biomass**.

---

## 4. Core Rules Spine (v0.5)

### 4.1 The 4-Phase Generation Loop

```mermaid
flowchart LR
    A["1. Dawn (3-Tier Recovery)<br/>Plants Regrow · Prey Check Skip Flag<br/>Predators Rest & Feed (≥1 Sheltered Prey)<br/>Sync Constructed Niches & Adaptations<br/>Fixed Epoch Evolution (Gen 3 & 6) · Refill (5→6→7)"] --> B["2. Daylight<br/>Option 2 Strategic Energy Payment<br/>Alternating 1-Action Turns<br/>(Flora / Dock / Force / Contest / Nomadic / Pass)"]
    B --> C["3. Zoomed Dusk Showdown<br/>Drop Drifters · Flip Ambushes · Weather<br/>1v1 Apex Standoff → Per-Prey AoE Scare<br/>Surviving Prey Harvest & Vertical Bars"]
    C --> D["4. Census<br/>Tally Permanent Biomass (Goal: 20)<br/>Keep Remaining Hand!"]
    D -->|No Winner| A
```

1. **Dawn (Automatic 3-Tier Recovery, Zero Popup Spam):**
   - **Clear Acclimating & Refresh:** Every Creature clears `Acclimating`; all Ready Plants & Creatures clear `Exerted` and `Parched`; floating Bonus Energy resets.
   - **Tier 1 (Plants):** All Stressed Plants regrow automatically to Healthy, waking any Dormant dependents right back up!
   - **Tier 2 (Prey):** Prey with `duskStressedSkipNextDawn` (Hunted at Dusk, `Sandstorm`, Hazard) clear the flag and remain **Stressed for 1 full Generation**; all other Stressed Prey recover to Healthy if fed.
   - **Tier 3 (Predators — Rest & Feed):** Predators with `duskStressedSkipNextDawn` stay Stressed for 1 Generation. Stressed Predators without the skip flag **only recover if ≥1 of their linked Prey hosts stayed Sheltered at Home** during the Generation that just ended (unless healed by `Hibernation Den`, `Tidal Pool`, or Dr. Frost II `Winter Reserve`).
   - **Strict Socket Lock:** No free automatic Dawn relinking—creatures stay anchored to their sockets unless `Nomadic`, bounced, decomposed, or outcompeted.
   - **Sync Constructed Niches & Fixed Epoch Evolution:** Sync `The Timber Pond`; at **Gen 3 Dawn** (Epoch II) and **Gen 6 Dawn** (Epoch III) unlock the next Pack, swap Biologist Epoch ability, and scale **Dawn Hand Refill (`5 → 6 → 7`)**.

2. **Daylight & Option 2 Strategic Energy Payment:**
   - **Option 2 Consistent Energy Picker:** Clicking any Energy-costing card in hand immediately **highlights the engine's smartest pre-selected Energy payment** right on your Flora bed and Floating Energy Crystals (automatically avoiding `Parched` Plants, `Cuckoo`-infested Plants, and Plants supporting vulnerable dependents). Click any Ready Plant or Floating Crystal to toggle/swap before confirming (`✓ Play / Next →`, clicking the selected hand card a second time, or pressing `Enter`). Leftover change from exerting a `+2M` Megaflora **floats as clickable Bonus Energy Crystals** beside your Flora row until Dusk!
   - Take 1 Action per Turn: **Cultivate Flora (`1/Gen`, Plant or face-down Wasteland)**, **Play & Dock Creature** (including On-Board Parasites or `Outcompete`), **Cast Force** (`Event`, `Weather`, or permanent `Adaptation`), **Contest / Drift / Ambush from Hand**, **Nomadic Migrate / Activate Ability**, or **Hard Pass** (first to pass claims Initiative).

3. **Dusk (Zoomed Hearthstone-Style Animated Niche Showdown):**
   - **Territorial Predator Cap:** Max **1 Predator per player per Niche** (unless `Pack`, e.g., `Orca Pod`). Extra Predators at Home unlock **Home Exert abilities** (`Sidewinder` Rally `+1T`, `Secretary Bird` Stomp `-1F`, `Archerfish` Water Jet `-1F`, `Diamondback Matriarch` Venom Strike).
   - Deterministic engine `combatSteps` replay each Niche sequentially on a full-screen zoomed arena with card collisions, prominent Breakthrough Threat AoE overlays, Prey Forage reductions, and vertical Forage comparison bars:
     1. **Reveals & Weather:** `Drift` drops, `Ambush` flips (docking Home afterward), `Polar Blizzard` / `Sandstorm` / `Monsoon Flood` ticks.
     2. **Apex Standoff (1v1 Predator Clash):** Both sides' Predators collide with magnified Threat numbers (`1T–4T`). Opposing Threats subtract 1-for-1 (`Breakthrough = max(0, Enemy Threat − Your Threat − Defensive Shields)`), displaying Breakthrough Threat prominently over the losing side. Losing Predator stays unscathed unless beaten by a Clash-Dominance Predator (`Snow Leopard`, `Orca Pod` by `2+T`).
     3. **AoE Scare Wave & Flat Predator Hunt Bounty:** Breakthrough Threat sweeps across **every opposing Prey individually** (`Effective Forage = max(0, Raw Forage − Breakthrough)`). Any Prey hitting **`0F`** is Overwhelmed & **Dusk-Stressed (`HUNTED!`, misses next Generation)**; Predator collects a **flat `+1` Hunt Bounty Biomass** (plus `Sidewinder` / `Polar Bear` / Dr. Solis III bonuses).
     4. **Surviving Prey Vertical Bar Harvest — Margin Sweep, Shared Grazing & Carrying Capacity (v0.6):** Every Pool take is **strictly capped by that player's surviving `Effective Forage`** (Carrying Capacity). The Winner (strictly higher Forage) exclusively claims the **Utility Bounty** and sweeps **`1` Biomass per point of Lead (`Margin`)** first; any remaining Pool splits round-robin via **Shared Grazing** (exact ties split evenly `floor(Pool / 2)` each with no Utility Bounty). Finally, surviving **`Gorge X`** Prey on the winning side and surviving **`Scavenge`** Prey on any non-winning side pop bonus Biomass **above the Pool cap**, alongside Siphon/Engine bonuses (`Sea Lamprey`, Vance III, Frost III, Bramble III).

4. **Census (Win Check — Keep Your Hand!):**
   - First player to reach **≥ 20 Accumulated Biomass** (1v1) or **≥ 22 Biomass** (4P FFA) wins! Players keep all unplayed cards in hand into the next Generation.

---

## 5. Power Budget System & Card Forge Studio (v0.6)

Every card is audited by a deterministic **Power Budget Dictionary** (`src/engine/powerBudget.ts`, CLI `bun run budget`) and editable live inside the in-app **Card Forge Studio** (`#forge`):

- **Convex Energy Budget & Keyword Calibration:** Higher-mana cards earn quadratically larger Power Budgets (`manaLinear + manaQuad` above `2M`). **AoE Threat** is valued at **`2.05 BP/pt`** plus **`+0.35 BP`** Apex Dominance above `2T`, **Defensive AoE Shield** at **`1.50 BP/pt`**, **`Gorge 1`** at **`1.45 BP`**, **`Gorge 2`** at **`3.00 BP`**, **`Scavenge`** at **`1.15 BP`**, **`Nomadic`** at **`0.65 BP`**, **`Invasive`** at **`0.85 BP`**, and **`Abundant`** (2nd Food Socket) at **`1.10 BP`**.
- **Tether, Prereq & Succession Credits:** Food sockets required, aspect pip density, `entersExerted` tempo tax, `min_healthy_plants` / `min_healthy_prey` / `healthy_creature` prerequisites, and Pack tier gating all contribute transparently to **Cost BP**, balanced against **Value BP** (`Forage`, `AoE Threat`, `Defensive Threat`, `Abundant`, Keywords, Parasite curses, Parch disruption, and Succession modals).
- **Live Dev Studio (`#forge`):** 3-pane `100dvh` studio with full library filtering, live `CardFrame` multi-variant preview, real-time Cost vs. Value breakdown bars, interactive `0M→7M` convex scatter plot, 70-painting **Art Picker** (including all Expansion Art Vault paintings), live Formula Tuner, and 1-click TypeScript/JSON export.

---

## 6. Empirical Playtest & Balance Telemetry (v0.6)

| Parameter | v0.6 Target / Observed | Notes |
| :--- | :--- | :--- |
| **Target Match Length** | **6–8 Generations** *(60-game AI sim avg: **6.15 Gens**)* | Margin Sweep + Shared Grazing + Carrying Capacity hits crisp 6-Gen pacing |
| **First-Player Balance** | **P1 Winrate: `53.3%`** *(0 stalls across 60 games)* | Near-even initiative equity |
| **Biomass Win Goal** | **20** (1v1) · **22** (4P FFA) | Keeps Epoch III Apex cards & Climax engines decisive |
| **Niche Biomass Pools** | **Epoch I: `3`** · **Epoch II: `4`** · **Epoch III: `5–6`** · **Timber Pond: `2`** | Scaled so Shared Grazing shines from Gen 2 onward |
| **Predator / Prey Stat Scale** | **Predators `1T–4T`** · **Prey `1F–6F`** | Contesters (`3F–6F`) pair with fragile `1F–2F` `Gorge`/`Scavenge` specialists |
| **Card Pool** | **59 Unique Cards** (+ Tokens) across **4 Biologists** | All 5 Aspects (`V, A, Q, F, U`) fully playable |
| **4-Biologist Round-Robin (60 Games)** | `Aris` **60.0%** · `Mara` **56.7%** · `Linnea` **43.3%** · `Bramble` **40.0%** | Tightest parity yet — 3 of 6 matchups literally `5–5`! |
| **Deck & Pack Split** | **`10 / 10 / 10 = 30` cards** | Fixed Epoch Evolution at Gen 3 & Gen 6 (`Refill 5 → 6 → 7`) |
| **`Abundant` Cap** | **Strictly Max `2` Food Sockets** | Clean board geometry and zero 3-way tether clutter |

---

## 7. Visual Identity & Art Direction

- **Card Art Style:** **Lush Painterly Traditional Oil Illustration** (visible brushwork, dramatic atmospheric ecology, high-craft digital TCG quality — zero text or frames baked into art).
- **Biologist Portraits:** **Quirky, zany field scientists painted in gritty traditional oil-on-canvas** (Rockwell/Leyendecker brushwork, realistic human features — strictly never glossy AI cartoon/Pixar).
- **Behavioral Storytelling Mandate:** Every organism illustration depicts a **real biological behavior or ecological trivia** in action (eating, stalking, yawning, leaping, defending, stealing pebbles, snapping shockwaves, constructing dams) — zero stoic static portraits.
- **Scene-First Anti-Cloned-Background Protocol:** Derive vantage point, scale, time of day, weather/lighting, micro-habitat, and color key directly from the organism's behavior using text-only Oil Style DNA (banning photography/lens jargon and never reusing full landscape images as style refs).
- **Frame 1 (Antique Brass & Field-Specimen Plaque):** 4 distinct card silhouettes (**Plant/Megaflora**, **Prey**, **Predator**, **Force** porthole), icon-only **Trophic Pyramid** requirement strip, `Acclimating` brass clock overlay, `⚠ PARCHED` amber crackle badge, `PARASITE` / `CURSE` magenta seals, `WOUNDED` Rest-&-Feed Predator stamp, `⚡ PAY +XM` Option 2 Energy selection ribbons + Floating Energy Crystal tray, `❄ Hardy` frost ward, `❄ SEALED` / `❄ FROZEN` ice overlays, and `BEAVER DAM` constructed niche crest.

---

## 8. Future Mechanics Backlog (Ideas Vault)

Promising mechanics inspired by count-up / race-to-X card games, parked here for future sets or expansions:

- **`Cache / Hoard` (Hostage Biomass — *KeyForge* / *Netrunner*-inspired):** Organisms (e.g., squirrels, dung beetles, acorn woodpeckers) store Biomass tokens directly **on the card** rather than banking immediately. The cached Biomass converts into permanent score at the next Dawn only if the creature survives unstressed—if an opponent Stresses it before Dawn, they **steal or scatter** the cached Biomass!
- **`Trophy` / Big-Game Bounty (*Pokémon EX/VMAX*-inspired):** High-stat, undercosted apex Prey (e.g., Mammoth, Baleen Whale, Giant Elk) that dominate Niche Contests easily, balanced by a downside bounty: if a rival Predator overwhelms or Stresses it, the rival earns **`+2` extra Hunt Bounty Biomass**—painting a lucrative risk-reward target on oversized Contesters.

