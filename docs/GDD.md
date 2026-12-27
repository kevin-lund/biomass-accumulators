# Biomass Accumulators — Living Game Design Document (v0.2)

> [!NOTE]
> **Status:** v0.2 Core Loop Redesign (Post-v0.1 Playtest Overhaul)  
> Built directly from real v0.1 playtests to fix the 8 structural issues uncovered: invisible food chains, passive-VP solitaire races, Turn-4 blowouts, Dusk draw-wipe bugs, hand-wipe cadence friction, Biologist/keyword cognitive overload, and board-leaked Lurk deduction.

---

## 1. High Concept & Design Pillars

**Biomass Accumulators** is a **digital, tactile, multiplayer competitive card game** (supporting **1v1** and **4-Player Free-For-All**) where players physically link a 3-tier ecosystem (`Plants → Prey → Predators`), leverage intact food chains to power **Forces**, and send Prey & Predators into shared central **Niches** to harvest, hunt, and accumulate **Biomass** toward victory.

### Core Design Tenets
1. **Visible, Physical Food Chains:** Organisms literally **dock and tether** onto the organisms feeding them (`Plant → Prey → Predator`), so breaking or reinforcing a link is immediately visible and strategically central.
2. **Interactive Victory ("Niches = Combat, Direct Biomass = Burn"):** Creatures have **`0` passive Victory Points** just for sitting on your board. To win, your ecosystem must venture out to **harvest Niches, hunt rival Prey, or execute rare Aspect-specific Biomass engines**.
3. **Disruption Without Hard Resets:** Interference temporarily **Stresses** organisms (snapping upward links and making dependents Dormant until re-fed or Migrated) rather than wiping boards back to zero.
4. **Escalating Deck Evolution Without Hand-Wipe Frustration:** Your single 30-card deck evolves automatically across **3 Epochs** (Gen 1–2 Pioneer → Gen 3–5 Thriving → Gen 6+ Apex), scaling your **Dawn Hand Refill (`5 → 6 → 7`)** right alongside your Mana engine, while **any card can be played face-down as a Wasteland** to banish mana-screw.
5. **Ruthless Table Readability (4-Player Ready):** 1 active Epoch ability per Biologist, 5 iconic Aspect keywords (1 per Aspect), icon-only **Trophic Pyramid** requirement badges, and clean 2–3 slot Niches.

---

## 2. Official Lexicon

### Time & Pacing
| Term | Definition |
| :--- | :--- |
| **Turn** | One player's single action beat (take 1 Action or Hard Pass). |
| **Generation** | One full cycle: `Dawn → Daylight (alternating Turns until all pass) → Dusk → Census`. |
| **Epoch (`I`, `II`, `III`)** | The 3 escalating chapters of a match (**Gen 1–2 Pioneer**, **Gen 3–5 Thriving**, **Gen 6+ Apex**), governing Evolution Pack unlocks, Dawn Hand Refill (`5 → 6 → 7`), Niche Biomass stakes, and each Biologist's **single active ability**. |

### Organisms, Aspects, & Card Types
| Term | Definition |
| :--- | :--- |
| **Aspect** | One of the 5 ecological affinities (`Verdant`, `Arid`, `Aquatic`, `Frigid`, `Umbral`). Each Organism and Force has 1 or 2 Aspects. |
| **Organism** | Any living card on the board (`Plants`, `Prey`, and `Predators`). |
| **Plant (Flora)** | Tier 1 Organism (`1/Gen` play limit). **Exerts** for Aspect Plant Mana and opens **Food Socket(s)** above it to dock Prey. |
| **Wasteland** | Any card from your hand played **face-down** as your `1/Gen` Flora play (`+1` Colorless Mana, **`0` Aspect fixing, `0` Food Sockets**). Prevents mana-screw without replacing real Plants. |
| **Prey** | Tier 2 Creature. Physically **docks** onto a matching Plant socket; primary Niche **Harvesters** via **`Forage`**; opens a **Predator Socket** above it. |
| **Predator** | Tier 3 Creature. Physically **docks** onto matching Prey socket(s); Niche **Hunters & Bodyguards** via **`Threat`** (shielding allied Prey and earning **Hunt Bounty Biomass** by ambushing/overwhelming rival Prey). |
| **Force** | Non-Organism spell (`Event`, `Weather`, or `Adaptation`), costing Plant Mana plus optional **Trophic Pyramid** healthy-tier prerequisites. |

### States, Links, & Contest Terms
| Term | Definition |
| :--- | :--- |
| **Biomass (Score)** | **Permanent accumulated Victory Points** earned across Generations (first to **15** in 1v1 / **18** in 4P FFA wins at Census). Creatures provide **`0` passive Biomass** on their own. |
| **Healthy** | Normal active state: feeds docked upper tiers, satisfies Force prerequisites, can Exert/Contest. |
| **Stressed** | Deactivated state: cannot Exert, Contest, or feed docked upper tiers (immediately snapping upward links). Plants automatically regrow at Dawn; Creatures recover once re-fed. |
| **Unfed / Dormant** | State of a Creature whose lower Food Link snapped (its host became Stressed). Cannot Contest Niches, activate abilities, or satisfy Force prerequisites until its host recovers or it **Migrates** to an open matching socket. |
| **Exerted** | Used for Mana or an activated ability this Generation. **Still maintains its Food Links** and refreshes automatically at Dawn if Healthy. |
| **Sheltered / Exposed** | `Sheltered` = safe at Home in your food chain. `Exposed` = committed to a central **Niche** for the Generation. |
| **Forage / Threat** | `Forage` (Prey) claims a Niche's Biomass Pool. `Threat` (Predator) shields allied Prey, suppresses opposing Forage, and earns **Hunt Bounty Biomass** when overwhelming rival Prey. |

### The 5 Signature Aspect Keywords (1 Per Aspect)
1. **Verdant — `Symbiosis`:** Gains a bonus while physically linked in an intact food chain (e.g., Plant grants extra Mana or shields its docked Prey; Megaflora scores Climax Biomass if its chain stayed unbroken).
2. **Arid — `Fierce`:** Aggressive tempo payoff—gains bonus Forage/Threat or direct burst Biomass when claiming a Named Slot first or Stressing a rival.
3. **Aquatic — `Drift`:** Commit a Creature **face-up** to the central Currents without choosing a Niche yet; assign it to any open Niche simultaneously at Dusk *(hides **destination**, zero deduction leak)*.
4. **Frigid — `Hardy`:** Shrugs off the first Stress it would take each Generation (and thrives under symmetric Weather / attrition).
5. **Umbral — `Ambush`:** Play a Creature **face-down straight from your hand** directly into an open Niche slot (paying its Mana now and docking it onto an open Food Socket on your board when it flips at Dusk!) *(hides **identity** genuinely—fixing the v0.1 board-leak flaw!)*.

*(Plus compact utility tags where needed: `Abundant N` for 2+ Food Sockets on a Plant/Prey, and `Invasive` for rare parasitic creatures that dock onto an **opponent's** Plant/Prey!)*

---

## 3. The 5 Ecosystem Aspects & Strategic Identities

Every Aspect balances **Niche Contesting ("Combat")** with distinct, rare **Direct/Multiplier Biomass ("Burn")** and **Evolution/Link Manipulation**:

| Aspect | Food-Chain & Link Identity | Niche Role ("Combat") | Rare Direct / Bonus Biomass ("Burn") | Evolution & Deck Twist |
| :--- | :--- | :--- | :--- | :--- |
| **Verdant** | **`Symbiosis`** — Lush `Abundant 2` Plants, reinforced chains, & free Migration buffers | Wide **Forage** herds flooding Grazing slots | **Climax Grove:** Megaflora/chains generate +1–2 Biomass at Dusk *if unbroken all Generation* | **Accelerate Evolution:** Early Epoch II/III triggers |
| **Arid** | **Lean & Scrappy** — Cheapest curves; Drought-hardy Prey can stay fed on Stressed Arid Plants | **`Fierce`** first-mover slot grabs & high-tempo Predator raids | **Predation Burn:** +1–2 direct Biomass when Stressing rival Creatures or winning Hunt Bounties | Aggressive Wasteland pitching & fast burst Mana |
| **Aquatic** | **Fluid Redundancy** — Tidal Plant refreshes & safe Sheltered retreats | **`Drift`** (hidden destination) & Slot Displacement | **Niche Multipliers:** Bonus Biomass on Niche wins or skimming 1 Biomass as runner-up | Daylight card-draw tempo & hand sculpting |
| **Frigid** | **`Hardy`** — Slow, unbreakable high-Threat pyramids & symmetric table Weather | High-**Threat** Predator bodyguards & harsh attrition Niches | **Endurance Climax:** Denies rival Niche pools while scoring from surviving Weather / uncontested harsh Niches | **Stagnate:** Can delay rival Evolution / slow tempo |
| **Umbral** | **`Invasive` Parasitism** — Leech off rival Plants/Prey & snipe bottom-tier links | **`Ambush`** (face-down **straight from hand** into Niches!) | **Siphon / Drain:** Steal 1 Biomass from a leader or drain Biomass off an opponent's healthy chain | Disruption Forces gated by Predator-tier Pyramid badges |

### Pure Aspects & 10 Dual-Aspect Biomes
- **Pure Aspects:** Verdant *(deer, oak, honeybees)* · Arid *(camels, horned lizards, cacti, rattlesnakes)* · Aquatic *(dolphins, coral, kelp)* · Frigid *(musk oxen, snowy owls, lichen)* · Umbral *(moles, cave beetles, blind crickets)*.
- **10 Dual Biomes:**
  - **V+Q:** Swamps, Mangroves, Rainforests *(crocodiles, frogs, Venus flytraps, hippos)*
  - **V+A:** Savannas, Scrublands *(lions, giraffes, acacia, elephants)*
  - **V+F:** Taiga, Boreal Forests *(wolves, moose, pine trees, wolverines)*
  - **V+U:** Dense Understory, Night Forests *(owls, jaguars, bats, cordyceps/mushrooms)*
  - **Q+A:** Tidal Flats, Oases, Rocky Reefs *(flamingos, pistol shrimp, palms)*
  - **Q+F:** Polar Seas, Glaciers *(polar bears, penguins, orcas, krill)*
  - **Q+U:** Abyssal Trenches, Flooded Caves *(anglerfish, giant squid, axolotls, bioluminescent jellies)*
  - **A+F:** High Alpine Peaks, Cold Deserts *(snow leopards, mountain goats, Bactrian camels)*
  - **A+U:** Desert Caves, Nocturnal Dunes *(scorpions, fennec foxes, trapdoor spiders, sidewinders, jerboas)*
  - **F+U:** Ice Caves, Polar Night *(hibernating bears, Arctic foxes, ice worms)*

---

## 4. Core Rules Spine (v0.2)

### 4.1 The 4-Phase Generation Loop

```mermaid
flowchart LR
    A["1. Dawn<br/>Regrow & Re-Link · Refresh<br/>Fixed Epoch Evolution (Gen 3 & 6)<br/>Refill Hand (5 → 6 → 7) · Deal Niches"] --> B["2. Daylight<br/>Alternating 1-Action Turns<br/>(Play / Wasteland / Contest / Ambush / Pass)"]
    B --> C["3. Dusk Theatre<br/>Drop Drifters · Flip Ambushes<br/>Resolve Niches (Forage vs Threat + Hunt Bounties)"]
    C --> D["4. Census<br/>Tally Permanent Biomass (Goal: 15)<br/>Keep Remaining Hand!"]
    D -->|No Winner| A
```

1. **Dawn (Automatic, Zero Popup Spam!)**
   - **Regrow & Re-Link:** Stressed Plants automatically regrow to Healthy. Any `Unfed / Dormant` Creature automatically re-tethers to its recovered host (or auto-Migrates to a spare open matching socket if available); any Creature still lacking a Healthy host remains Dormant.
   - **Refresh:** Clear `Exerted` from all Healthy cards.
   - **Fixed Epoch Evolution:** At **Gen 3 Dawn** (Epoch II) and **Gen 6 Dawn** (Epoch III)—unless accelerated/delayed by a card—each player **draws 1 guaranteed card from their newly unlocked Pack**, shuffles the rest of that Pack into their draw pile, swaps their Biologist to the new Epoch's **single active ability**, and permanently increases their **Dawn Hand Refill (`5 → 6 → 7`)**!
   - **Escalating Hand Refill:** Keep all unplayed cards in your hand from the previous Generation, then draw back up to your Epoch Refill cap (**5 / 6 / 7**), plus any **`+Bonus Dawn Draw`** earned from Dusk Niche Bounties!
   - **Deal Niches:** Reveal this Generation's central **Contested Niches** *(Gen 1 = Setup with 0 Niches; Gen 2–5 = Epoch I–II Niches; Gen 6+ = Apex Epoch III Niches)*.

2. **Daylight (Alternating 1-Action Turns)**
   - Going clockwise from Initiative, each player takes **1 Action**:
     - **Cultivate Flora (`1/Gen`):** Play a Plant card from hand (for Aspect Mana + Food Sockets) **OR** play **any card from hand face-down as a Wasteland** (`+1` Colorless Mana, `0` Aspect, `0` Food Sockets).
     - **Play & Dock a Creature:** Pay Plant Mana and physically snap the Prey onto an open matching Plant socket (or Predator onto matching Prey socket(s)).
     - **Cast a Force:** Pay Plant Mana and satisfy its **Trophic Pyramid** healthy-tier badge.
     - **Contest / Drift / Ambush:** Move a Healthy Sheltered Creature into an open Niche slot (or into Currents if `Drift`), **OR** pay Mana to play an **`Ambush`** creature **face-down straight from hand** into an open Niche slot!
     - **Migrate / Activate:** Shift an Unfed Creature's tether to a spare open socket, activate an Innate Creature ability, or trigger your Biologist's **1 active Epoch ability**.
     - **Hard Pass:** Done for this Generation (first to pass claims Initiative + tiebreaker next Generation).

3. **Dusk (Step-by-Step Animated Dusk Theatre)**
   - **Step 1 · Reveals & Weather:** Drifters drop into Niches simultaneously; `Ambush` cards played from hand flip face-up (and dock onto open board sockets when returning Home, or return Stressed if no socket is open!). Weather triggers resolve.
   - **Step 2 · Niche Showdowns (`Forage vs. Threat` + Hunt Bounties):**
     - **Predator Escort / Scare:** `Unshielded Threat = max(0, Highest Opposing Threat − Your Threat)`.
     - **Harvesting:** `Effective Forage = max(0, Your Forage − Unshielded Threat)`.
     - **Niche Biomass Pool:** Highest **Effective Forage (> 0)** wins the Niche's **Biomass Pool** (permanently added to their Biomass total!) plus its utility Bounty *(e.g. `+1 Bonus Dawn Draw`, Cleanse, Extra Flora play)*.
     - **Predator Hunt Bounty:** Whenever your Predator's Unshielded Threat **overwhelms** opposing Prey (driving their Effective Forage to `0`, or catching an exposed Prey in a Hunt slot), those Prey become **Stressed** AND your Predator scores **`+1` to `+2` Hunt Bounty Biomass** directly! *(If nobody has Forage > 0, no harvest occurs—Predators can only score by hunting Prey or guarding their own Harvesters!)*
   - **Step 3 · Climax/Engine Triggers & Return Home:** Any rare Aspect-specific Dusk Biomass triggers (e.g. Verdant intact Climax Grove) score, and surviving Creatures return Home along their tethers.

4. **Census (Win Check — Keep Your Hand!)**
   - **Win Condition:** First player to reach **≥ 15 Accumulated Biomass** (1v1) or **≥ 18 Biomass** (4P FFA) at Census wins! *(Highest total wins if multiple cross simultaneously; exact tie triggers Sudden Death.)*
   - **NO Hand Wipe:** Players keep all unplayed cards in hand into the next Generation!

---

### 4.2 Physical Food-Chain Columns & Link Mechanics

- **Visual Pyramids on the Board:** Each Plant anchors a vertical trophic column (`Plant → Prey → Predator`). Glowing botanical/amber tethers visually connect every linked organism.
- **Immediate Link Breakage:** If a Plant gets **Stressed**, its upward tether snaps red and any Prey docked directly onto it immediately becomes **Unfed / Dormant** (which in turn makes any Predator docked *only* on that Prey Dormant too!).
- **Redundancy Pays Off:** Keeping an extra open Healthy Plant gives you a live safety net—Unfed Prey can **Migrate** their tether onto the spare Plant (automatically at Dawn, or immediately via a Migrate beat / Verdant card). Greedy tall pyramids with zero spare Plants are high-reward, high-vulnerability targets!
- **Invasive Cross-Board Tethers:** Rare `Invasive` organisms literally stretch a crimson tether across the Horizon onto an **opponent's** Plant or Prey, leeching their ecosystem unless they disrupt their own base or cleanse it.

---

### 4.3 Biologist Commanders (1 Active Epoch Ability at a Time)

Each deck is led by an eccentric Field Biologist defining its 1–2 Aspects. Rather than stacking 3 passive abilities (cognitive overload), **each Biologist swaps to 1 single active ability per Epoch**—losing the old one as you evolve:
- **Epoch I (Pioneer):** Setup / foundation ability *(e.g. Dr. Aris Solis: 1/Gen Stress your Plant for +1 Arid Mana; Dr. Mara Vance: 1/Gen Cycle 1 card & peek upcoming Niche)*.
- **Epoch II (Thriving):** Midgame Niche / tactical interaction *(e.g. Solis: +1 Threat on your first Predator to contest each Gen; Vance: 1/Gen reposition a Drifting or Ambushing creature)*.
- **Epoch III (Apex):** Endgame Biomass closer *(e.g. Solis: +1 extra Hunt Bounty Biomass whenever your Predator overwhelms a rival Prey; Vance: +1 Siphon Biomass whenever an Ambush or Drift creature flips to win a Niche)*.

---

### 4.4 Simplified Named Niche Slots & Escalating Stakes

Each Niche has **2–3 clean, punchy slots** (zero paragraph rules per slot!) and awards **Permanent Biomass + a crisp Utility Bonus**:
- **Epoch I (Gen 2) — Skirmish Niches (`2` Biomass Pool + Utility):**
  - *The Sunlit Clearing:* `Lush Patch (+1F)` · `Tree Line (+2T, Predator)` · `Open Meadow` → **2 Biomass + Next Dawn Draw +1**
  - *The Tidal Pool:* `Shallow Rim (+1F/+1T)` · `Open Basin` → **2 Biomass + Cleanse 1 Organism & Refresh 1 Plant**
- **Epoch II (Gen 3–5) — Thriving Niches (`3–4` Biomass Pool + Utility):**
  - *The Blooming Oasis:* `Water's Edge (+2F)` · `Dune Crest (+2T, Predator)` · `Open Sands` → **3 Biomass + Next Dawn Draw +1**
  - *The Frozen Pass:* `Sheltered Ledge (Safe)` · `Open Trail (Losers Stress)` → **4 Biomass**
- **Epoch III (Gen 6+) — Apex Climax Niches (`5–6` Biomass Pool):**
  - *The Great Stampede:* `Stampede Path (Prey, Bold)` · `Apex Overlook (+3T)` · `Open Plains` → **5 Biomass**
  - *The Sunken Reef:* `Crown Spire (+2F/+2T)` · `Shadow Trench (+3T, Predator)` · `Open Waters` → **6 Biomass**

---

### 4.5 Unified Card Anatomy & Trophic Pyramid Requirement Badge

- **Top-Left:** Total Mana circle + Aspect Pips + Epoch Tier (`I`, `II`, `III`). *(Plants show a `1/Gen` sprout badge.)*
- **Top-Right:** Subtype ribbon on Forces (`Event` / `Weather` / `Adaptation`) or **`+Bio`** badge *only* on rare cards with direct/engine Biomass abilities (normal Creatures have no passive Biomass clutter!).
- **Mid-Banner:** Card Name · **Trophic Pyramid Requirement Badge** (an icon-only 3-tier mini-pyramid lighting up the Flora / Prey / Predator tier in its required Aspect color—solid link icon for Creature docking sockets, presence check icon for Force/Megaflora healthy-tier prerequisites; hovering highlights matching board units!).
- **Bottom-Right:** **`Forage`** (wheat-sheaf, Prey) or **`Threat`** (fang, Predator).
- **Bottom Box:** 1 bold Aspect keyword (`Symbiosis`, `Fierce`, `Drift`, `Hardy`, `Ambush`) + 1–2 crisp lines of ability text.

---

## 5. Playtest Baseline Numbers (v0.2)

| Parameter | v0.2 Target | Rationale |
| :--- | :--- | :--- |
| **Target Match Length** | **6–8 Generations** | Escalating Niche Biomass (`2 → 3–4 → 5–6`) prevents Turn-4 blowouts while guaranteeing crisp endings |
| **Biomass Win Goal** | **15** (1v1) · **18** (4P FFA) | Permanent accumulated score; makes every Niche skirmish and Predator hunt feel decisive |
| **Deck & Pack Split** | **`10 / 10 / 10 = 30` cards** | Fixed Epoch Evolution at Gen 3 & Gen 6 (+1 guaranteed draw from newly unlocked Pack) |
| **Dawn Hand Refill** | **`5 → 6 → 7`** (No Hand-Wipe!) | Keeps unplayed plans, fixes Dusk draw bounties, scales card flow with late-game Mana |
| **Flora / Wasteland Limit** | **`1/Gen`** (Plant *or* face-down Wasteland) | Eliminates mana-screw while keeping real Plants vital for Aspect fixing & Food Sockets |
| **Biologist Abilities** | **1 Active per Epoch** (swaps on Evolve) | Zero stacking overload across 2–4 players |
| **Core Keywords** | **5 Aspect Signatures** (`Symbiosis`, `Fierce`, `Drift`, `Hardy`, `Ambush`) | Cuts v0.1's 9-keyword sprawl in half |

---

## 6. Visual Identity & Art Direction

- **Card Art Style:** **Style B — Lush Painterly Traditional Oil Illustration** (rich visible brushwork, dramatic atmospheric ecology, high-craft digital TCG quality matching our approved *Diamondback Matriarch* and *Abyssal Anglerfish* anchors).
- **Biologist Portraits:** **Quirky, zany field scientists painted in gritty traditional oil-on-canvas** (Rockwell / Leyendecker painterly brushwork, realistic human features, eccentric field gear and mischievous personality—matching our oil-painted *Dr. Mara Vance* anchor; strictly **never** glossy AI-cartoon/Pixar).
- **Behavioral Storytelling Mandate (No Stoic Standing Portraits!):** Every organism illustration depicts a **distinct real-world animal behavior, ecological niche action, or fun trivia**—eating, hunting, stalking, yawning, leaping, defending, stealing nest pebbles, squirting defensive blood, snapping shockwaves, or interacting with its habitat—avoiding generic static poses. Supporting/other animals may appear in the scene when natural to the action, as long as the **main subject remains the unmistakable focal point**.
- **Card Frame System — Frame 1 (Antique Brass & Field-Specimen Plaque) with 4 Distinct Silhouettes:**
  - **Plant / Megaflora:** Grounded flat botanical-plate window with brass leaf filigree *(ornate gilded canopy crown on Epoch III Megaflora)*.
  - **Prey:** Softly dome-arched brass art window + wheat-sheaf **`FORAGE`** badge bottom-right.
  - **Predator:** Angular notched-corner apex brass window + bone/fang **`THREAT`** badge bottom-right.
  - **Force (`Event` / `Weather` / `Adaptation`):** Circular riveted brass porthole window + top-right subtype ribbon.
- **Physical Food-Chain Tabletop Presentation:** Board columns visually stack `Plant → Prey → Predator` with luminous glowing energy tethers (snapping crimson with pulsing `UNFED` warning when a lower link is Stressed, and stretching crimson across the Horizon for `Invasive` parasites!).

### 6.1 Scene-First Painterly Art Direction Protocol (Anti-Cloned-Backgrounds)
To ensure every card has an unmistakable silhouette, color key, and sense of place while preserving unified oil-painted card craft:
1. **Never pass full landscape cards as `ImagePaths` references:** Lock painterly cohesion using a shared **text-only Oil Style DNA** (*"Expressive hand-painted oil illustration in the tradition of classic tabletop fantasy card art and James Gurney natural-history paintings, bold visible painterly brushwork, stylized sculptural form, rich saturated oil pigments — strictly painterly illustration, never photographic"*).
2. **Ban photography / camera-lens jargon:** Never use `"macro"`, `"bokeh"`, `"lens"`, `"camera"`, `"photorealistic"`, or `"realistic anatomy"`. Use painterly composition terms instead.
3. **Reason Scene-First from Real Biology:** Derive vantage point, scale, time of day, weather/lighting, micro-habitat, palette key, and background depth directly from the organism's real biological behavior while ensuring deck-wide variety.
