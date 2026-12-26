# Biomass Accumulators — Living Game Design Document (v0.1)

> [!NOTE]
> **Status:** Early Design / Core Spine Locked (v0.1)  
> This is a living document capturing our agreed-upon pillars, lexicon, rules spine, and open questions for iteration and playtesting.

---

## 1. High Concept & Design Pillars

**Biomass Accumulators** is a **digital, tactile, multiplayer competitive card game** (supporting **1v1** and **4-Player Free-For-All**) where players cultivate a bottom-up 3-tier ecosystem (`Plants → Prey → Predators`), leverage their living food web to cast **Forces**, and contest shared central **Niches** for escalating **Bounties**.

### Core Design Tenets
1. **Bottom-Up Ecosystem Growth:** Climb a 3-tier trophic pyramid where each tier supports the next and unlocks stronger abilities and Forces.
2. **Disruption Without Hard Resets:** Interference temporarily **Stresses** organisms rather than wiping boards back to zero, keeping games marching toward a decisive finish.
3. **Multiplayer-First Incentives:** Core creature interaction centers on competing for shared positive-sum **Niches**, avoiding the 4-player FFA "1-for-1 removal penalty."
4. **Implicit Synergy Over Type Luck:** Niches favor different strategies through *mechanics and slots*, never parasitic color-matching bonuses.
5. **Digital, Tactile Readability:** Visual channels cleanly separate ecological health (`Healthy / Stressed`), resource expenditure (`Ready / Exerted`), and spatial exposure (`Sheltered / Exposed`).

---

## 2. Official Lexicon

### Time & Pacing
| Term | Definition |
| :--- | :--- |
| **Turn** | One player's single action beat (take 1 Action or Hard Pass). |
| **Generation** | One full gameplay cycle: `Dawn → Daylight (alternating Turns until all pass) → Dusk → Census`. |
| **Epoch** *(TBD: Era / Season)* | The 3 escalating tiers of the central Niche deck (`Pioneer → Thriving → Apex`). |

### Organisms, Aspects, & Card Types
| Term | Definition |
| :--- | :--- |
| **Aspect** | One of the 5 ecological affinities (`Verdant`, `Arid`, `Aquatic`, `Frigid`, `Umbral`). Each Organism and Force has 1 or 2 Aspects. |
| **Organism** | Any living card on the board (`Plants`, `Prey`, and `Predators`). |
| **Creature** | Tier 2 and Tier 3 Organisms (`Prey` and `Predators`). Creatures provide **Biomass** and can Contest Niches. |
| **Plant** *(alt: Flora / Producer)* | Tier 1 Organism. Plays 1/Generation by default; **Exerts** for Plant Mana; feeds Prey; `0` Biomass by default. |
| **Prey** | Tier 2 Creature. Feeds on Plants; stakes claims in Niches via **`Forage`**; feeds Predators; provides Biomass. |
| **Predator** | Tier 3 Creature. Feeds on Prey; intimidates rival Prey & escorts allied Prey in Niches via **`Threat`**; provides high Biomass / powerful abilities. |
| **Force** *(alt: Phenomenon)* | Non-Organism spell cards, split by duration: **`Event`** (one-shot), **`Weather`** / **`Condition`** (rest of Generation), and **`Adaptation`** (permanent). |

### States, Zones, & Contest Terms
| Term | Definition |
| :--- | :--- |
| **Biomass** | Victory score determined solely by the current total Biomass of your **Healthy Creatures** on the board. |
| **Healthy** | Normal active state: counts for Biomass, feeds upper tiers, unlocks Forces, can Exert/Contest. |
| **Stressed** | Deactivated state: `0` Biomass, cannot feed upper tiers, cannot unlock Forces, cannot Exert or Contest. Recovers via **Dawn Feeding** (or Plants Regrowing). |
| **Exerted** | Used up for the Generation (e.g., spent for Plant Mana or an Innate Ability). **Still counts for Biomass and still feeds upper tiers.** Refreshes at Dawn if Healthy. |
| **Sheltered** | Creature remaining safely at Home in your ecosystem. Protected from Niche hazards and basic Exposed-only disruption. |
| **Exposed** | Creature committed to a central **Niche** for the Generation. |
| **Niche** | Shared central arena with locked **Named Slots** fought over during Dusk. |
| **Expedition / Contest** | Committing Healthy Creatures to central Niches. |
| **Forage** | Prey stat used to claim a Niche. |
| **Threat** | Predator stat used to suppress opposing Forage and shield allied Prey in a Niche. |
| **Bounty** | The reward granted to the winner of a Niche. |

### Key Mechanics / Keywords (Draft)
- **`Abundant N`** — Overrides default support capacity (`1`) so a Plant or Prey can feed `N` organisms of the next tier.
- **`Decompose`** — One-time use (`Exhaust`); removes a played Force from the current match's discard cycle to prevent infinite late-game loops.
- **`Retain`** — Allows a card to stay in hand at the end of a Generation instead of being discarded.
- **`Invasive`** — Special keyword allowing specific disruptive organisms (*Kudzu, Cane Toad, Cordyceps*) to attach to or clog an opponent's food chain.
- **`Drift`** *(Aquatic signature)* — Commit a Creature **face-up** to the central Currents without choosing a Niche yet; assign it simultaneously at the start of Dusk *(opponents know WHAT, not WHERE)*.
- **`Lurk`** *(Umbral signature)* — Commit a Creature **face-down** into a specific Niche slot; flip it face-up at Dusk *(opponents know WHERE, not WHAT)*.

---

## 3. The 5 Ecosystem Aspects & Dual-Combination Matrix

Each Organism and Force belongs to **1 or 2** of the 5 Core **Aspects**.

### The 5 Core Aspects
- **Verdant** — Flora, canopy, growth, and abundant surface life *(forests, jungles, grasslands)*.
- **Arid** — Dryness, heat, rocky terrain, and scarcity *(deserts, badlands, plateaus, scrub)*.
- **Aquatic** — Water, fluidity, and surface/shallow aquatic habitats *(oceans, reefs, rivers, lakes)*.
- **Frigid** — Cold, ice, snow, and high altitude *(polar regions, glaciers, alpine peaks)*.
- **Umbral** — Darkness, depth, hiddenness, and nighttime *(caves, underground burrows, deep sea, nocturnal niches)*.

### 5-Aspect Mechanical Identity Pie
Rather than mirroring Magic's color pie 1-to-1, each Aspect is anchored in *Biomass Accumulators*' unique systems (**Dawn Feeding, Named-Slot Niches, Succession Packs, `Draw 5 / Decompose / Retain`, and Exposure**).

> [!TIP]
> **Primary vs. Secondary Principle:** Aspects aren't rigidly walled off from core game levers (like ramp, card draw, or Stress). Each Aspect has **Primary** mechanics it does cleanly and unconditionally, plus **Secondary / On-Aspect Conditional Access**—meaning it can tap into other levers *only through its own thematic hoop or cost* (kept restrained so Aspect identities stay distinct).

| Aspect | Primary Identity & BA Twist | Resource Engine | Signature Niche Hook | Secondary / On-Aspect Twist | Key Weaknesses |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Verdant** | **Symbiosis, Trophic Stacks, & Compost** *(Pollinators buff Plants; rewards complete chains & `Decompose`/Compost)* | **Grow More:** Extra Plant plays + `Abundant N` food webs | Wide **Forage** swarms flooding Grazing slots | Defensive/overgrowth Stress *(e.g. choking slots or punishing lean boards)* | Lower raw Predator Threat; weak Sheltered disruption |
| **Arid** | **Lean Aggro & Cheating Dawn Feeding** *(Cheapest curve, fastest Succession; Drought-Adapted creatures feed on Stressed Plants!)* | **Need Less + Burn Hot:** Ultra-lean costs + Stress own Plants for burst Mana | Early-Generation Niche bullying & Scare-resistant Prey | Momentum **Card Draw** *(e.g. draw when winning a Niche or Stressing your own Plant)* | Lower late-game scaling; thinner fuel if table stabilizes |
| **Aquatic** | **Currents, Slot Mastery, & Megafauna** *(Sliding between Niches, Displacing locked slots, safe Sheltered retreats)* | **Flow & Reuse:** Tidal Plant refreshes + Epoch I–II Bounty snowballs | **`Drift`** *(face-up unassigned hover → drop at Dusk)* + Displacement | **Ramp** earned specifically from winning Bounties or shifting Niches | Fragile food webs *(low Cleansing)*; relies on timing |
| **Frigid** | **Hibernation, Stockpiling, & Symmetric Winter** *(Self-Stressing creatures wake stronger; `Retain` hoarding; table-wide `Weather`)* | **Bank & Slow:** Carry over unused Plant Mana / discounts + Frost rivals | High-**Threat** Apex Predators & harsh endurance Niches | **Biomass bursts / Ramp** unlocked by waking from Hibernation or banking energy | Slow Epoch I start; vulnerable to early rush/Bounty snowballs |
| **Umbral** | **Echolocation (Scouting), `Lurk`, & `Invasive` Parasitism** *(Peek upcoming Niches, sculpt `Draw 5`/Succession; leech rival food)* | **Steal & Subvert:** `Invasive` food-leeching + Creature-Exert alt costs | **`Lurk`** *(face-down in a specific Niche slot → flip at Dusk)* | **Ramp / Biomass** triggered by opponent interaction *(e.g. when a rival Creature gets Stressed)* | Weak raw Forage; loses honest open Biomass races without disruption |

### Pure Aspects (Single-Tag Examples)
- **Verdant:** Deer, monkeys, oak trees, songbirds, honeybees.
- **Arid:** Camels, horned lizards, cacti, rattlesnakes, ostriches.
- **Aquatic:** Dolphins, tuna, coral, sea turtles, kelp.
- **Frigid:** Musk oxen, Arctic hares, snowy owls, lichen.
- **Umbral:** Moles, earthworms, cave beetles, cockroaches, blind crickets.

### The 10 Dual-Combinations
| Aspect Pair | Biome Identity | Example Organisms |
| :--- | :--- | :--- |
| **Verdant + Aquatic** | Swamps, Marshes, Mangroves, Rainforests | Crocodiles, frogs, willow trees, Venus flytraps, hippos |
| **Verdant + Arid** | Savannas, Scrublands, Dry Steppes | Lions, giraffes, acacia trees, elephants, prairie dogs |
| **Verdant + Frigid** | Taiga / Boreal Forests, Cloud Forests | Wolves, moose, pine trees, wolverines, lynx |
| **Verdant + Umbral** | Dense Understory, Night Forests, Fungus Beds | Owls, jaguars, raccoons, bats, mushrooms, ferns |
| **Aquatic + Arid** | Tidal Flats, Salt Lakes, Oases, Rocky Reefs | Flamingos, crabs, palm trees, desert pupfish, sea stars |
| **Aquatic + Frigid** | Polar Seas, Glaciers, Frozen Coasts | Polar bears, penguins, narwhals, leopard seals, krill |
| **Aquatic + Umbral** | Abyssal Trenches, Flooded Caves, Twilight Zones | Anglerfish, giant squid, axolotls, bioluminescent jellies, blind cave fish |
| **Arid + Frigid** | High Alpine Peaks, Cold Deserts, Barren Rock | Snow leopards, mountain goats, yaks, Bactrian camels, alpine moss |
| **Arid + Umbral** | Desert Caves, Canyons, Burrows, Nocturnal Dunes | Scorpions, fennec foxes, trapdoor spiders, sidewinders, jerboas |
| **Frigid + Umbral** | Ice Caves, Polar Night, Permafrost Burrows | Hibernating bears, Arctic lemmings, ice worms, winter Arctic foxes |

---

## 4. Core Rules Spine

### 4.1 The 4-Phase Generation Loop

```mermaid
flowchart LR
    A["1. Dawn<br/>Top-Down Feed · Regrow<br/>Refresh · Succession · Draw 5"] --> B["2. Daylight<br/>Alternating 1-Action Turns<br/>Until All Players Pass"]
    B --> C["3. Dusk<br/>Resolve Niches (Forage vs Threat)<br/>Award Bounties · Overwhelm Stress"]
    C --> D["4. Census<br/>Check Healthy Biomass >= X<br/>Discard Remaining Hand"]
    D -->|No Winner| A
```

1. **Dawn (Upkeep & Setup)**
   - **Stateless Top-Down Feeding:**
     1. **Predators feed** on currently Healthy Prey *(fed → Healthy; unfed → Stressed)*.
     2. **Prey feed** on currently Healthy Plants *(fed → Healthy; unfed → Stressed)*.
     3. **Plants Regrow / Bloom** *(all Stressed Plants automatically become Healthy)*.
   - **Refresh:** Clear `Exerted` from all Healthy cards.
   - **Succession Choice (TBD timing):** Player may choose to shuffle their next Succession Pack into their draw pile.
   - **Draw & Niches:** Draw **5 cards** (reshuffling discard pile when empty) and reveal this Generation's central **Niches**.
2. **Daylight (Alternating 1-Action Turns)**
   - Going clockwise from the Initiative player, each player takes **1 Action** on their Turn:
     - **Play a Plant** *(capped at 1 per Generation by default)*
     - **Play a Creature** *(pay Plant Mana + meet Healthy food-pool requirements)*
     - **Cast a Force** *(pay Plant Mana + satisfy Healthy Creature prerequisites + optional Creature-Exert extra/alt costs)*
     - **Activate an Innate Ability** *(Exert the card / pay listed cost)*
     - **Contest a Niche** *(move a Healthy Creature from Sheltered → Exposed into an open Named Slot)*
     - **Hard Pass** *(done acting for this Generation; first player to pass claims Initiative / tiebreaker for next Generation)*
   - Daylight ends once all players have passed.
3. **Dusk (Niche Resolution)**
   - Resolve each central Niche using **`Forage vs. Threat`** and award its **Bounty**.
   - Any Exposed Prey whose Effective Forage is driven to **`0`** by opposing Threat (or any Creature hit by a Niche hazard) becomes **Stressed**.
   - Surviving Creatures return Home (`Sheltered`).
4. **Census (Win Check & Cleanup)**
   - Count each player's total **Healthy Biomass** on the board.
   - **Win Condition:** Any player ending Census with **≥ `X` Healthy Biomass** wins immediately! *(If multiple players meet `X`, highest Healthy Biomass wins; exact tie triggers 1 Sudden Death Generation.)*
   - Discard all remaining non-`Retain` cards from hand.

---

### 4.2 Stateless Top-Down Pool Sustenance

Instead of persistent card-to-card tethers (avoiding link spaghetti and manual Migration rules), sustenance is a **pool-based supply check** at Dawn:
- **Invisible Default Capacity = `1`:** Every Plant supports `1` Prey and every Prey supports `1` Predator unless a card explicitly states **`Abundant N`**.
- **Dual-Aspect Flexibility:** A dual-Aspect organism (e.g., `Verdant + Arid` Lion) can be fed by either one dual-Aspect `Verdant + Arid` Prey *or* two separate single-Aspect Prey (`1 Verdant` + `1 Arid`).
- **Zero-Memory Ecological Ripple:** Because Feeding *is* Recovery, Stress propagates upward **1 tier per Generation** with zero duration counters:
  - *Gen 4 Daylight:* Opponent Blights your `Oak Tree` → `Oak` is Stressed (loses Plant Mana in Gen 4).
  - *Gen 5 Dawn:* `Wolf` feeds on Healthy `Deer` (stays Healthy) → `Deer` can't feed on Stressed `Oak` (**`Deer` becomes Stressed for Gen 5**) → `Oak` regrows to Healthy.
  - *Gen 6 Dawn:* Unless you fixed `Deer` during Gen 5, `Wolf` can't feed on Stressed `Deer` (**`Wolf` becomes Stressed for Gen 6**) → `Deer` eats Healthy `Oak` and recovers!
- **Defender Agency & Stability:** If you fall short of food for multiple creatures, *you choose* which ones starve. Building redundant extra Plants/Prey naturally buffers your ecosystem against Blights.

---

### 4.3 Resource & Force Economy (Plant Mana + Creature Prerequisites)

- **Plant Mana & Cost Notation (`Total, Aspect Pips`):** Only **Plants** Exert for mana by default. Costs display **two sections**: a **Total Mana** number plus **Aspect Pips** *(e.g. `4, 1V 1U` = pay 4 total Plant Mana, at least 1 Verdant and 1 Umbral; dual-Aspect Plants can pay either Aspect pip, generating 1 Mana unless upgraded Climax Flora)*.
- **Tiered Succession Flora & `Barren Soil` Fallback:** Plants evolve across all 3 Succession Packs so Plant density stays smooth (~33%) and late-game Plant draws feel rewarding—**gated by ecological soil prerequisites** so players cannot blindly rush Pack II/III on Gen 2–3 for free elite Plants:
  - **Pack I (Pioneer Flora):** Basic single-Aspect Plants (`1` Mana, Capacity `1`). **No prerequisite**—grows on bare ground on Gen 1.
  - **Pack II (Thriving Flora):** Dual-Aspect Plants, `Abundant 2` producers, and utility Plants. **Requires `≥ 2` Healthy Plants** *(or `1` Plant Mana to cultivate)*—unplayable if you rush Pack II too early!
  - **Pack III (Climax Flora / Megaflora):** Cornerstone flora (`2` Plant Mana, `Abundant 2–3`, or synergy/Biomass bonuses). **Requires `≥ 4` Healthy Plants** *(or `2` Plant Mana)*—and select **Megaflora** can even require **Healthy Prey or Predators** *(e.g. pollinators, seed-dispersers, or apex predators keeping grazers in check)*, closing the ecological feedback loop while preventing premature Pack III rushes!
  - **`Barren Soil` Fallback:** If you don't play a Plant card on a Generation, you may still use your 1/Gen Plant action to place a **`Barren Soil`** token (`1` colorless Plant Mana, **`0` Food Supply, `0` Aspects**)—preventing mana-screw whiffs without ever letting decks skip real Plant cards.
- **Creatures:** Playing a Creature costs **Plant Mana** *and* requires sufficient open Healthy food supply matching its explicit `Feeds on:` strip—creating a crisp per-Generation tempo choice between expanding your board vs. casting Forces.
- **Forces (Spells):** Cost **Plant Mana** *and* require controlling specific **Healthy Creatures** as prerequisites (e.g., `3, 1V 1U` — *Requires a Healthy Umbral Predator*).
  - Occasional high-impact Forces may ask you to **Exert (or Stress) a Healthy Creature** as an additional or alternative cost.
  - Stressing an opponent's lone Predator immediately shuts off their Predator-tier Forces even if all their Plants are Ready!

---

### 4.4 Deck Construction, Succession Packs, & Biologist Commanders

- **Draw 5 & Discard:** Each Generation you draw 5 fresh cards and discard unused non-`Retain` cards at Census, reshuffling your discard pile when your draw pile empties.
  - **Natural Deck Thinning:** Played Organisms remain permanently on the board, progressively thinning your deck down to Forces and late-game finishers.
  - **`Decompose` Guardrail:** Reserve `Decompose` primarily for heavy **Pack II / Pack III** Forces to prevent infinite late-game loops. Be very cautious placing `Decompose` on cheap **Pack I** value Forces—in a cycling deck, letting an early value card remove itself is a major hidden *upside* (free deck thinning!) and must be priced accordingly or avoided.
- **3 Intrinsic Succession Packs (Fixed Deck Size):** Constructed decks have a fixed size split across **3 Packs** (`Pack I: Pioneer` / `Pack II: Thriving` / `Pack III: Apex`, working baseline `10 / 10 / 10 = 30`, with `30` vs. `36` [`12 / 12 / 12`] as a primary playtest dial once Organisms thin out).
  - Every card carries an intrinsic **Minimum Succession Tier (`I`, `II`, or `III`)**, preventing Pack-I-only thinning exploits and acting as an Aspect balance dial (e.g., Arid can access Tier I Predators while Frigid's giants live in Tier III).
  - **Dawn Toggle:** At Dawn (before drawing 5), a player may toggle **Advance Succession** (once per Dawn) to shuffle their next Pack into their draw pile.
- **Biologist Commanders (Off-Board, 3 Progressive Stages):**
  - Each deck is led by an eccentric **Field Biologist / Ecologist** presiding beside the board (not played onto the food chain).
  - Your Biologist defines your deck's **1 or 2 Aspect Identity** (celebrating both the 5 Pure Aspects and all 10 Dual-Aspect Biomes).
  - **3 Progressive Research Stages:** Each Biologist has **3 effects** that unlock successively as you advance through your Succession Packs (`Stage I` active at game start → `Stage II` unlocks on Pack II → `Stage III` unlocks on Pack III), giving the Dawn Succession toggle immediate tactical stakes! *(Design guardrail: keep Stages I–II concise—or have Stage II upgrade Stage I—so 4-player tables stay readable.)*

---

### 4.5 Central Contested Niches (`Forage vs. Threat` + Named Slots)

#### Resolution Formula
Inside each Niche, each player sums their committed **Forage** (from Prey + slot bonuses) and **Threat** (from Predators + slot bonuses):
1. **Predator Escort / Shielding:** `Unshielded Threat = max(0, Highest Opposing Threat − Your Threat)`
2. **Suppression:** `Effective Forage = max(0, Your Forage − Unshielded Threat)`
3. **Winner:** Highest **Effective Forage** wins the Bounty! *(If all players drop to `0` Effective Forage, highest **Threat** claims the Niche.)*
4. **Exposure Risk:** Committing a Creature does **not** Exert it—instead, moving from `Sheltered` to `Exposed` risks **Scare-Overwhelm** (Prey driven to `0` Effective Forage returns home **Stressed**), Niche hazards, and Exposed-only disruption Forces.

#### Named Slots, Commitment, & Escalating Epochs
- **Open Commitment by Default:** Creatures commit face-up into a specific open slot during Daylight. Two Aspects break this rule in symmetric ways:
  - **Aquatic (`Drift`):** Commit face-up above all Niches; drop into any open Niche simultaneously at the start of Dusk *(trading away early dibs on locked Named Slots for final-second flexibility; Initiative breaks slot ties)*.
  - **Umbral (`Lurk`):** Commit face-down into a specific Niche slot; flip face-up at Dusk.
- Named Slots are **locked once claimed** by default (creating strong first-mover urgency that combats pass-stalling), with **Displacement** reserved as a rare twist on special Apex slots and Aquatic effects.
- **Epoch Pacing (Target 7–9 Generations):**
  - **Gen 1 *(Foundation)*:** No Niches *(testing Gen 1 only vs. Gen 1–2 setup)*.
  - **Gen 2–5 *(Value Niches — Epoch I–II)*:** Extra Plant plays, in-Generation draw, Stress cleansing, Capacity boosts, `+Biomass` counters.
  - **Gen 6+ *(Biomass Niches — Epoch III)*:** High-Biomass self-sustaining prize Megafauna (`+5` to `+8` Biomass)—making **Expedition-first** a viable win condition and guaranteeing decisive finishes.

#### Illustrative Prototype Niches
- **The Sunlit Clearing (Epoch I):** `2× Lush Patch` *(Prey: +1 Forage)*, `Open Meadow` *(unlimited Prey)*, `1× Tree Line` *(Predator: +2 Threat, unlocks once ≥1 Prey is present)*. **Bounty:** Play 1 extra Plant & Draw 1.
- **The Frozen Pass (Epoch II):** `1× Sheltered Ledge` *(Any Creature: cannot be Stressed)*, `Open Trail` *(Unlimited: losing Creatures here become Stressed)*. **Bounty:** Claim *Alpine Refuge* (+3 Biomass Habitat).
- **The Great Stampede (Epoch III):** `1× Apex Overlook` *(Predator: Threat also counts as Forage; higher Threat can Displace)*, `2× Stampede Path` *(Prey: Immune to Scare)*. **Bounty:** Recruit *Migrating Megafauna* (+6 Biomass, self-sustaining).

---

### 4.6 Card Frame Anatomy

Every main-deck card uses a unified, low-clutter 4-zone layout (max 3 numbers on any Creature):
- **Top-Left:** Total Plant Mana circle + Aspect Pips (`4 | V U`) + Succession Tier badge (`I`, `II`, or `III`). *(Plants display a `1/Gen` sprout badge instead of a mana cost.)*
- **Top-Right:** **Biomass** (`🧬`) on Creatures (and rare showcase Plants); Subtype tag (`Event` / `Weather` / `Adaptation`) on Forces.
- **Mid-Banner:** Card Name · Type & Aspect(s) · unified **Requirement Strip** (`Feeds on:` for Creatures, `Requires:` for Forces and Pack II/III Flora).
- **Bottom-Right:** **`Forage`** *(Prey)* or **`Threat`** *(Predator)* contest stat—visually separated from Biomass and positioned where players instinctively check combat/contest strength.
- **Bottom Box:** Bold keywords (`Drift`, `Lurk`, `Abundant N`, `Retain`, `Decompose`, `Invasive`) + concise ability text.

---

## 5. Initial Playtest Baseline Numbers

> [!NOTE]
> All numbers below are **v0.1 starting targets** explicitly intended to be stress-tested and tuned in early playtesting.

| Parameter | v0.1 Baseline | Playtest Watch-Out |
| :--- | :--- | :--- |
| **Target Match Length** | **7–9 Generations** | Watch whether 4P FFA runs longer than 1v1 |
| **Biomass Win Threshold (`X`)** | **25 Healthy Biomass** | Test if 4P FFA wants `25` or `30` |
| **Deck & Pack Split** | **`10 / 10 / 10 = 30` cards** | Test `30` vs. `36` (`12/12/12`) once ~12–14 Organisms permanently thin out onto the board |
| **Draw per Generation** | **5 cards** *(discard unused non-`Retain`)* | Watch late-game Force loop speed after thinning |
| **Simultaneous Niches** | **2 (1v1)** · **3 (4P FFA)** | Tune Gen 1 setup vs. Gen 1–2 setup |
| **Plants** | `0` Mana *(1/Gen)* · `0` Bio · Capacity `1` *(or `Abundant N`)* | Ensure Plants feel active via Plant Mana & Dawn ripples |
| **Prey** | `1–5` Mana · `1–6` Bio · `1–7` Forage | Balance wide swarms vs. tall Predator escorts |
| **Predators** | `2–6` Mana · `3–8` Bio · `2–6` Threat | Ensure Herbivore/Prey decks still value support Predators |
| **Forces** | `1–5` Mana *(+ Healthy Creature prereq)* | Enforce `Decompose` guardrail on low-tier value Forces |
| **Summoning Timing** | **No summoning sickness** *(can Contest same Gen)* | Already costs 2 separate Daylight Turns (Play, then Contest) |

---

## 6. Open Design Questions & Playtest Dials

> [!IMPORTANT]
> Key questions to evaluate through paper/digital prototyping and playtesting.

1. **Post-Thinning Deck Size (`30` vs. `36` cards):** After ~12–14 Organisms leave the deck onto the board by Gen 7, verify whether `30` cards cycles too tightly (causing repetitive Force loops) and test `12 / 12 / 12 = 36` if needed.
2. **Card Copy Limits:** Max 2 copies vs. max 3 copies per card (and whether basic single-Aspect Plants have a higher copy cap).
3. **Biologist Stage Structure:** Cumulative 3 short effects vs. `Stage I → Stage II upgrade → Stage III capstone` (keeping 4-player table readability sharp).
4. **Pass-Stalling Fine-Tuning:** Exact reward for passing first (Initiative next Gen, Niche tiebreaker, or small bonus) + testing whether locked Named Slots alone curb stalling.
5. **Early-Game Scare-Overwhelm Edge Case:** Whether a lone Prey (with no Predator above it and not yet near Census win) needs a minor extra penalty when spooked during Dusk, since it otherwise recovers on its Healthy Plant at Dawn.
6. **Niche Start Generation:** Confirming **Gen 1 Setup → Gen 2–5 Value → Gen 6+ Biomass** vs. **Gen 1–2 Setup → Gen 3–5 Value**.

---

## 7. Visual Identity & Art Direction

- **Card Art Style:** **Style B — Lush Painterly Traditional Oil Illustration** (rich visible brushwork, dramatic atmospheric ecology, high-craft digital TCG quality matching our approved *Diamondback Matriarch* and *Abyssal Anglerfish* anchors).
- **Biologist Portraits:** **Quirky, zany field scientists painted in gritty traditional oil-on-canvas** (Rockwell / Leyendecker painterly brushwork, realistic human features, eccentric field gear and mischievous personality—matching our oil-painted *Dr. Mara Vance* anchor; strictly **never** glossy AI-cartoon/Pixar).
- **Behavioral Storytelling Mandate (No Stoic Standing Portraits!):** Every organism illustration should depict a **distinct real-world animal behavior, ecological niche action, or fun trivia**—eating, hunting, stalking, yawning, leaping, defending, stealing nest pebbles, squirting defensive blood, snapping shockwaves, or interacting with its habitat—avoiding generic static poses. Supporting/other animals may appear in the scene when natural to the action (e.g., prey, rivals, symbionts, nestmates), as long as the **main subject remains the unmistakable focal point**.
- **Card Frame System — Frame 1 (Antique Brass & Field-Specimen Plaque) with 4 Distinct Card Silhouettes:**
  - **Plant / Megaflora:** Grounded flat botanical-plate window with brass leaf filigree *(ornate gilded canopy crown on Pack III Megaflora)*.
  - **Prey:** Softly dome-arched brass art window + wheat-sheaf **`FORAGE`** badge bottom-right.
  - **Predator:** Angular notched-corner apex brass window + bone/fang **`THREAT`** badge bottom-right.
  - **Force (`Event` / `Weather` / `Adaptation`):** Circular riveted brass porthole window + top-right subtype ribbon.
- **Icon-Only Requirement Strip:** Replace textual `"Feeds on:"` / `"Requires:"` with engraved brass symbols: upward trophic chevron (`^`) for feeding and lock/key for prerequisites, paired with **Tier-shaped Aspect Coins** (with plain-English hover/tap tooltips for accessibility).
- **Board vs. Hand Density:** Full illustrated cards with rules text in Hand/Inspect; compact art-first tiles on the Board with clear visual channels for `Ready`, `Exerted` (recessed amber seal, full color), `Stressed` (desaturated wilt/crackle, `0 Bio`), `Drifting` (floating Currents aura), and `Lurking` (custom Umbral Shadow Card Back).

### 7.1 Scene-First Painterly Art Direction Protocol (Anti-Cloned-Backgrounds)
To ensure every card has an unmistakable silhouette, color key, and sense of place while preserving unified oil-painted card craft:
1. **Never pass full landscape cards as `ImagePaths` references:** Landscape references leak their horizon line, cliff silhouettes, and lighting direction across unrelated cards. Lock painterly cohesion using a shared **text-only Oil Style DNA** (*"Expressive hand-painted oil illustration in the tradition of classic tabletop fantasy card art and James Gurney natural-history paintings, bold visible painterly brushwork, stylized sculptural form, rich saturated oil pigments — strictly painterly illustration, never photographic"*).
2. **Ban photography / camera-lens jargon:** Never use words like `"macro"`, `"bokeh"`, `"lens"`, `"camera"`, `"photorealistic"`, or `"realistic anatomy"` — they pull image models toward photorealism instead of stylized hand-painted illustration. Use painterly composition terms instead (*"intimate foreground study against a loose impressionistic oil wash"*, *"steep plunging bird's-eye vantage"*).
3. **Reason Scene-First from Real Biology:** Start with the organism's specific ecological behavior or trivia (*when, where, and how does this moment actually happen?*), then derive the vantage point, scale, time of day, weather/lighting, micro-habitat, palette key, and background depth that best dramatize **that exact scene** — while keeping a deck-wide eye on variety so no two cards in the same deck share the same vista or lighting cliché.

