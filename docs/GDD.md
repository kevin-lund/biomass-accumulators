# Biomass Accumulators — Living Game Design Document (v1.5)

> **Status:** Canonical Rules Spine (v1.5 — `DL-023`–`DL-025` Council & Human Designer Ratified)  
> **Companion Document:** [docs/ASPECT_PIE.md](ASPECT_PIE.md) *(Canonical 5-Aspect Identity Sheets, Phenomena Guardrails, Keyword Allocation Matrix, and 10 Dual-Aspect Biomes).*  
> **Scope:** Authoritative core rules, game loop, combat/scoring math, resource economy, and keyword definitions. Intentionally contains **zero legacy card lists or legacy Biologist kits** so set design starts cleanly from first principles.

---

## 1. High Concept & Design Pillars

**Biomass Accumulators** is a **digital, tactile, competitive card game** (1v1 primary, designed with clean table legibility for 4-Player Free-For-All) where players construct a physically linked 3-tier ecosystem (**Flora → Prey → Predators**) as lasting structural milestones, spend the bulk of their turn-to-turn actions slinging **Phenomena** (**Events**, **Weather**, and **Adaptations**), and commit Prey & Predators into shared central **Niches** to harvest, hunt, and accumulate **26 Biomass** to win.

### Core Design Tenets
1. **Pyramid Food Chains (2-Socket Baseline):** Organisms physically **dock and tether** onto the organisms feeding them (`Flora → Prey → Predator`). By default, Creatures require **2 Food Sockets** (e.g., `1<Aspect> + 1◇` or `2<Aspect>`), naturally creating a pyramid-shaped ecosystem where every Prey and Apex Predator feels earned—not spammed. **Zero `Abundant` Flora in Pack I** so the Epoch I food web stays strictly paced.
2. **Interactive Victory ("Niches = Combat, Direct Biomass = Burn"):** Creatures generate **`0` passive Victory Points** just for sitting on your board. To reach **26 Biomass**, your ecosystem must venture into shared **Niches** to harvest Biomass Pools, overwhelm rival Prey for Hunt Bounties, execute Rush Blitz / `Scavenge` / interactive Heat reach, or assemble Pack III Apex Haymakers.
3. **3-Tier Ecological Stress, Natural Mortality & `Perish`:**
   - **Flora (Economy):** Disrupted via **`Parched`** traps; Stressed Flora snaps upward links (rendering dependents `Unfed` without Stressing them) and regrows automatically at Dawn. **Flora never dies from Stress.**
   - **Prey (Tempo / Scoring):** Dusk-Stressed Prey miss 1 full Generation of contesting.
   - **Predators (Defense / Disruption):** Dusk-Stressed Predators skip the immediate Dawn and recover at the following Dawn **only if ≥1 linked Prey stayed Sheltered at Home** during that skipped Generation.
   - **Natural Mortality & `Perish`:** A Creature **dies** via **Double-Stress** *(taking Stress while already Stressed)*, **Sacrifice / Cull**, **Starved / Cleansed `Invasive` Parasite**, **Lethal Decay**, or **`Displace` / `Apex Displace`** *(NOT Bounce or Recall)*. Dead Creatures go to their **owner's Discard Pile (Decompose)** by default—triggering any **`Perish`** ability on that Creature *(e.g., Umbral-exclusive `Perish` cards that flip onto the Flora row as `Fodder` or Typed `U` Flora!)*.
4. **3-Epoch Deck Evolution (`36`-Card Decks):** Matches evolve across **3 Epochs** (Gen 1–2 Epoch I → Gen 3–5 Epoch II → Gen 6+ Epoch III). Players run **36-card evolving decks** (`12` Pack I / `12` Pack II / `12` Pack III), open with **7 cards**, draw **1/Gen in Epoch I → 2/Gen in Epochs II–III** (Max Hand **10**), and inject new Evolution Packs straight into their **Draw Pile** alongside **1 guaranteed new-Pack card** and **1 free Evolution Rummage**.
5. **Phenomena as the Turn-to-Turn Heartbeat:** Because Food-Socket geometry naturally paces how quickly Creatures hit the board (leaving spare Energy on socket-capped turns), **`~40%–45%`** of each constructed deck is **Phenomena** — **Events** *(Now)*, **Weather** *(Medium-Term Dawn-Fade + Forecast + `Lingering`)*, and **Adaptations** *(Permanent personal biology)* — driving the bulk of turn-to-turn play around durable Creature milestones.
6. **Strictly Dual-Aspect Biologists (10 Real-World Biomes — `DL-026`):** Every Biologist combines **2 of the 5 Aspects** (`V`, `Q`, `U`, `A`, `F`) and defines a distinct strategic archetype via **3 atomic 1-line components**: **(a) `1` Permanent Base Passive** *(strictly static/triggered; obeys all 4 Adaptation Hard Bans)*, **(b) `1` Single-Use Activated Ability** *(once per match Daylight Action with board-visible prerequisites — zero graveyard-count prereqs)*, and **(c) `1` Guaranteed Evolution Signature Card** *(replaces the random guaranteed new-Pack card on Gen 3 or Gen 6 Dawn)*.

---

## 2. Official Lexicon

### Time & Pacing
| Term | Definition |
| :--- | :--- |
| **Turn** | One player's single action beat during Daylight (take 1 Action or Hard Pass). |
| **Generation** | One full cycle: `Dawn → Daylight (alternating Turns until all pass) → Dusk Showdown → Census`. |
| **Epoch (`I`, `II`, `III`)** | The 3 escalating chapters of a match (**Gen 1–2 Epoch I**, **Gen 3–5 Epoch II**, **Gen 6+ Epoch III**), governing Pack unlocks, Dawn Draw (`1 → 2`), Niche Biomass stakes, and each Biologist's active ability. |
| **Initiative** | Turn order in Daylight. Whichever player **Hard Passes first** in a Generation claims Initiative for the next Generation. |

### Card Types, Socket Symbols & Universal Pitch Flora
| Term | Definition |
| :--- | :--- |
| **Aspect** | One of the 5 ecological affinities: **Verdant (`V`)**, **Aquatic (`Q`)**, **Umbral (`U`)**, **Arid (`A`)**, and **Frigid (`F`)**. Cards have 1 Aspect (~75–80% of the set) or 2 Aspects (~20–25% Biome signposts). |
| **Flora (Plant)** | Tier 1 Organism (**`1/Gen`** play limit). **Exerts** for Aspect **Energy** (`+1E`, or `+2E` Megaflora whose unspent change floats as Colorless Energy for the Generation) and opens **1 Food Socket** (`2` if **`Abundant`**) above it. Enters Ready unless marked `entersExerted`. Never carries active combat/removal abilities. |
| **`1★` (Omni-Water Socket)** | **1 Universal Food Socket** *(Aquatic exclusive)* that satisfies any single Aspect requirement. Strictly **1 socket** (distinct from Verdant's `2`-socket `Abundant`). |
| **`Peat` (`+1E · 0S`)** | Universal face-down Pitch Flora (`1/Gen` Flora play): discard any card from hand face-down to create a `Peat` that exerts for **`+1` Colorless Energy**, **`0` Aspect fixing**, and **`0` Food Sockets**. |
| **`Fodder` (`0E · 1◇`)** | Universal face-down Pitch Flora (`1/Gen` Flora play) — AND created exclusively by select Umbral **`Perish`** abilities: produces **`0` Energy**, but opens **`1` Neutral `◇` Food Socket** (satisfies the neutral socket of any `1<Aspect> + 1◇` Prey). |
| **Prey** | Tier 2 Creature. Physically **docks** onto Healthy Plant Food Sockets (**2-Socket baseline**: typically `1<Aspect> + 1◇` or `2<Aspect>`). Primary Niche **Harvesters** via **`Forage` (`F`)**; opens **1 Predator Socket** above it (`0` on Lone Giant / 3-Socket Apex Prey & Pack I `1-Socket` Arid speedsters). |
| **Predator** | Tier 3 Creature. Physically **docks** onto Healthy Prey Food Sockets (**2-Socket baseline**; Pack II+ differentiated `1-Socket` specialists per Aspect Pie). Territorial Niche **Hunters & Bodyguards** via **`Threat` (`T`)** (1 Predator per player per Niche unless **`Pack`**). |
| **Event** | One-shot **Phenomenon** (`0` Food Sockets) — immediate tactical swing during Daylight, then discarded. |
| **Weather** | Global **Phenomenon** (`0` Food Sockets) — alters table-wide rules via the **1 Active + 1 Forecast** sky slots (see Section 7). |
| **Adaptation** | Permanent **Phenomenon** (`0` Food Sockets) — attaches to your Biologist for the rest of the match as evolved biology, subject to the 4 Hard Bans (see Section 7). |

### Organism States, Actions & Zones
| Term | Definition |
| :--- | :--- |
| **Biomass** | Permanent accumulated Victory Points. **First player to `26` Biomass at Census wins** (tiebreaker: higher Biomass; then Niche wins this Gen; then tie). Creatures provide **`0` passive Biomass** on their own. |
| **Healthy** | Normal active state: produces Energy (Flora), maintains Food Sockets, satisfies prerequisites, and can Contest once acclimated. |
| **Acclimating** | Summoning sickness on freshly played Creatures: until your next Dawn, an Acclimating Creature **cannot Contest Niches, `Drift`, activate Exert abilities, OR serve as an open Food Socket to host upper-tier Creatures**. Bypassed by **`Swift`** and **`Ambush`**. |
| **Exerted** | Tapped for Energy (Flora) or an activated ability this Generation. **Still maintains its Food Links** and refreshes automatically at Dawn if Healthy. |
| **Parched** | Armed trap placed on a Flora by opponent disruption: if the Flora is already Exerted it **Stresses immediately**; otherwise it remains `Parched` for the Generation and **Stresses the instant you Exert it**! |
| **Stressed** | Deactivated state that snaps upward Food Links and starves any `Invasive` Parasite on that host. Taking a **2nd Stress while already Stressed kills a Creature** (sending it to its owner's Discard Pile and firing any **`Perish`** trigger). Flora never dies from Stress. |
| **Unfed (Dormant)** | State of a Creature whose lower Food Link snapped because a Host became Stressed **or a supporting Prey died** *(Orphaned Predators never cascade-die; they become `Unfed` and automatically re-tether once a matching Healthy, Acclimated Prey socket is open)*. Mid-Daylight Flora Stress (`Parch`/Thermal Burst) immediately renders committed non-`Weathered` dependents `Unfed` (`0F`/`0T`, no `Gorge`/`Scavenge`, retreats Home; an `Unfed` `Ambush` flips face-up and retreats Home). Being `Unfed` does **not** count as `Stressed`. |
| **`Cleanse`** | Removes **`Stressed`**, removes **`Parched`** (on Flora), and starves any attached **`Invasive`** Parasite (to its owner's Discard Pile). **Never** clears `Acclimating` or `Exerted`. Cleansing a Stressed Flora during the same Daylight symmetrically regrows it and immediately wakes its `Unfed` dependents! |
| **`Prune`** | Universal Daylight Action (`1E` + **Stress the Host**, legal even on an `Exerted` Healthy Flora): starves an attached **`Invasive`** Parasite on your board (sending it to its owner's Discard Pile). *(Note: Stressing a parasitized Flora via Thermal Burst or `Displace`ing a parasitized Creature also starves the Parasite for free; Unanchored Bounce may also target an `Invasive` Parasite on your board.)* |
| **`Scout X`** | Look at the top `X` cards of your Draw Pile; put any number of them on the bottom of your Draw Pile and the rest back on top in any order. |
| **Sheltered / Exposed** | **Sheltered** = safe at Home in your food chain (and able to nurse a Stressed Predator docked above it!). **Exposed** = committed to a central **Niche** OR hovering in central **Currents (`Drift`)** for the Generation. |

---

## 3. Canonical Keyword Vocabulary

All keywords are owned and distributed according to [docs/ASPECT_PIE.md](ASPECT_PIE.md):

| Keyword | Rules Meaning |
| :--- | :--- |
| **`Swift`** | Enters Ready — skips `Acclimating` (can Contest Niches and host Predators on the same Generation). **Opening Burst (`DL-024`):** If this is a **Prey**, it also gains **`+1F`** on the Generation it enters play. |
| **`Ambush`** | Play face-down **straight from hand** into an open Niche slot, paying real Energy upfront and visibly docking onto matching Home sockets (**Flora tether = Prey, Prey tether = Predator**; hides Card Identity, Stats & Dusk Triggers until Dusk; bypasses `Acclimating`). If an `Ambush` Creature becomes `Unfed` before Dusk, it flips face-up and retreats Home as `Unfed`. **Never combined with `Drift` on the same card.** |
| **`Drift`** | Commit face-up to central **Currents** during Daylight (counts as **Exposed** — does not nurse Stressed Predators), then assign simultaneously to any unlocked Niche at Dusk (must drop if an unlocked Niche exists). Daylight-committed Creatures always claim Named Slot bonuses before Dusk `Drift` drops. |
| **`Braced X`** | Reduces incoming Predator Breakthrough Threat applied to this Prey at Dusk by **`X`** *(e.g. `Braced 1`, `Braced 2`, `Braced 3`)*. |
| **`Weathered`** | Immune to Weather hazards and `Parch`. Stays fed even while a linked Arid/Frigid Flora is Stressed. |
| **`Abundant`** | Provides **`2` Food Sockets** instead of `1` (can feed two separate Creatures OR satisfy both sockets of a 2-Socket Creature alone). **Pack II+ Flora-only** (`0` Pack I `Abundant` Flora; Pack II `Abundant` costs `1V` and produces **`0` Energy**, trading Energy output for double sockets; never on Verdant Prey). |
| **`Pack`** | Bypasses the 1-Predator-per-Niche territorial cap — may join alongside another friendly Predator in the same Niche. |
| **`Nomadic`** | May **Migrate** once per Generation during Daylight to open matching Healthy Food Sockets. (Sockets are otherwise locked.) |
| **`Invasive`** | Deploys onto a **rival's** open Food Socket as an on-board Parasite (Flora-targeting Parasites are Pack II+, `≥2E`). Occupies the slot and cannot Contest; starves to its **owner's Discard Pile** if its Host is Stressed, Cleansed, or `Prune`d (`1E` + Stress Host). |
| **`Gorge X`** | If you **win** this Niche and this Prey survives (`>0F`), harvest **`+X` bonus Biomass ABOVE the Niche Pool cap**. |
| **`Scavenge`** | If you do **not** win this Niche **(Losses and Ties)** and this Prey survives (`>0F`), still skim **`+1` bonus Biomass ABOVE the Niche Pool cap**. |
| **`Displace`** | *Optional:* When playing this Creature, you may kill (Decompose) a friendly same-kind Creature at Home to free its sockets. **Counts as Death** (triggers **`Perish`**!). **Post-Dock Timing & Safety:** The incoming Creature must legally satisfy all required sockets *(existing open sockets + target's freed sockets)*, transfer any docked dependents onto valid open sockets *(illegal if a dependent would have no legal socket)*, and complete docking **BEFORE** the Displaced Creature's `Perish` trigger resolves. |
| **`Apex Displace`** | *Mandatory:* **Must** kill (Decompose) a friendly same-kind Creature at Home to enter play, following the exact same Death, safety, and Post-Dock timing rules as **`Displace`**. |
| **`Perish`** | Triggers whenever this Creature **dies** *(via Double-Stress, Sacrifice/Cull, Starved/Cleansed `Invasive`, Lethal Decay, or `Displace`/`Apex Displace` — NOT Bounce/Recall)*. Owned strictly by **Umbral (`U` Primary)**, **Aquatic (`Q` Secondary)**, and **Arid (`A` Secondary)** — **zero** in Verdant (`V`) and Frigid (`F`). *(Note: An Umbral `Perish` card that flips onto the Flora row as `Fodder` or `U` Flora stays on board instead of entering Discard.)* |
| **`Lingering`** | A Weather stamped **`Lingering`** cannot be made to `Linger` again and **always fades** after its Dusk. *(When `Linger` is applied to a fading Weather during Daylight, it skips tonight's fade—holding back any Forecast—then fades after next Dusk.)* |

---

## 4. Deck Architecture, Economy & Curve

### Deck & Opening Hand
- **36-Card Evolving Deck (`12` / `12` / `12`):** Split into **Pack I** (`12` cards, starting library), **Pack II** (`12` cards, unlocks Gen 3 Dawn → Epoch II), and **Pack III** (`12` cards, unlocks Gen 6 Dawn → Epoch III). Constructed decks target **`~40%–45%` Phenomena** (`~9–10` Flora · `~11–12` Creatures · `~14–15` Phenomena) and **`2×` Pack II `1-Socket` Predators** so Epoch II combat arrives on **Gen 4.5** and spells drive turn-to-turn play.
- **Opening Hand:** Each player begins Gen 1 with **7 cards** (guaranteeing **`≥2` Flora** in the opening 7 to prevent Turn 1–2 Flora screw).
- **Maximum Hand Size:** **10 cards**.

### Dawn Draw & Evolution Injection (`v1.5` / `DL-023`)
- **Dawn Draw:** Draw **1 card** at Dawn in **Epoch I** (Gen 2); draw **2 cards** at Dawn in **Epochs II & III** (Gen 3+), plus any Bonus Dawn Draws earned from Niches or effects. *(Keeps hands lean at `~5–7` cards, eliminates 10-card cap bloat, and makes `Peat`/`Fodder` pitching and Utility Bounties meaningful.)*
- **Draw-Pile-Only Evolution (Gen 3 → Epoch II, Gen 6 → Epoch III):**
  1. Your Biologist swaps to its next Epoch ability.
  2. **1 guaranteed card** from the new Pack goes straight to your hand (counting as 1 of your 2 Dawn draws).
  3. The remaining cards of the new Pack shuffle **into your Draw Pile only** (your Discard Pile stays separate so new Pack cards appear cleanly and Shared Compost stays intact).
  4. **Free Evolution Rummage:** Once at the start of Gen 3 and Gen 6, you may optionally discard 1 card from hand to draw 1 card (smoothing your hand into the new Epoch without bloating hand size).

### Energy Payment & Expected Pyramid Curve
- **1 Flora Play / Generation:** Each Generation you may play **1 real Flora** OR pitch any card face-down as **`Peat` (`+1E · 0S`)** or **`Fodder` (`0E · 1◇`)**.
- **Strategic Energy Payment:** Playing cards costs **Energy** (Colorless + Aspect Pips, or `anyOf` dual pips). Players explicitly see and may customize which Flora they Exert—critical because Exerting a `Parched` Flora Stresses it and snaps the chain above it.
- **Floating Energy:** Megaflora (`+2E`) and Energy rituals leave unspent change in your **Floating Energy** pool until Dusk (resets at Dawn; banked Dusk Energy arrives cleanly at next Dawn).
- **Baseline Pyramid Tempo:** Because Flora is `1/Gen` (zero Pack I `Abundant`), baseline Creatures require `2` Sockets, and `Acclimating` blocks both contesting and hosting:
  - **Gen 1:** Play Flora #1 *(0 Niches — pure setup, or Arid `1-Socket` `Dune Jerboa` / Pack I Weather)*.
  - **Gen 2:** Play Flora #2 → dock first `2`-Socket Prey *(Acclimating; 1 `3B` Rush Momentum Niche open — contested by Arid `Jerboa`/`Pronghorn`, Umbral high-risk `Death-Cap Hopper` `Ambush`, or resource-committed `1–2E` Pack I Phenomena!)*.
  - **Gen 3 (Epoch II):** First Prey contests `4B` Niche 1; play Flora #3; Pack II **`1-Socket` Specialist / `Pack` / Ward Predators** dock onto your Acclimated Prey *(waking Gen 4)* while spare Energy funds Phenomena!
  - **Gen 4:** Play Flora #4 → dock second Prey; **`1` Single Centerpiece `5B` Niche** creates high-stakes Gen 4 combat *(while `Dam-Building Beaver`'s `The Timber Pond` uniquely opens a 2nd lane early!)*.
  - **Gen 5:** **2nd Niche opens as `1 Pure Biomass (5B)` + `1 Low-Biomass Utility (2B)`**; first `2`-Socket Predators & Wandering Predators enter combat!
  - **Gen 6+ (Epoch III):** **`1 Pure Biomass (6B)` + `1 Low-Biomass Utility (2B)`**, `4–5E` Pack III Haymakers, Apex Predators, 3-Socket Megafauna, and Weather showdowns close out interactive matches cleanly in **Gen 8–9.5** toward **26 Biomass**.

---

## 5. The 4-Phase Generation Loop

1. **Dawn (Automatic Recovery, Weather Rollover & Evolution):**
   - Clear `Acclimating`, `Exerted`, `Parched`, and unbanked Floating Energy; deliver any banked Dusk Energy.
   - **Wandering Predator Lifecycle (`DL-023`):** Previous Generation's ephemeral **Wandering Predator** tokens vanish cleanly at End of Census (zero Discard, zero `Perish`), then newly earned Wandering Predator tokens (`2T` Mid / `3T` Climax) spawn **Ready at Home** (`0` Sockets, counts toward the 1-Predator-per-Niche cap, no `Pack`, cannot be `Displace`d or Sacrificed).
   - **3-Tier Stress Recovery:**
     - *Flora:* All Stressed Flora regrow to Healthy (waking `Unfed` dependents; Saprophytes docked on them stay fed seamlessly).
     - *Prey:* Dusk-Stressed Prey clear their skip flag and stay Stressed 1 full Gen; Daylight-Stressed Prey recover if fed.
     - *Predators:* A Dusk-Stressed Predator (Stressed Gen N) skips Gen N+1 Dawn (staying Stressed all Gen N+1), then recovers at Gen N+2 Dawn **iff ≥1 linked Prey stayed Sheltered at Home during Gen N+1**.
   - **Weather Rollover:** Active Weather fades if it was active at Dawn or if a Forecast is waiting—**unless** it was made to `Linger` tonight (which delays the Forecast 1 Gen, then hard-fades next Dusk). If active Weather fades (or skies were cleared early via `Evaporate`), any queued Forecast rolls in as active at Dawn (1 full Gen).
   - **Epoch Evolution (Gen 3 & Gen 6):** Swap Biologist ability, deliver 1 guaranteed Pack card, shuffle Pack into Draw Pile, unlock Free Evolution Rummage.
   - **Dawn Draw:** Draw `1` (Epoch I) or `2` (Epochs II–III) + Bonus Dawn Draws.
   - **Deal Active Niches** from the **`16`-Card Core Set Tiered Utility Niche Deck (`DL-023` / `DL-024`)**:
     - **Gen 1:** `0` Niches *(Setup)*
     - **Gen 2:** `1` Rush Momentum Niche (**`3B` Pool + pure Gen 3 Momentum Bounty** — `Sunlit Clearing` [+1F/+1T on first Gen 3 commit] or `Alkali Mirage Pan` [Rummage 1 + Gen 3 Impulse 1]; zero permanent scaling!)
     - **Gen 3:** `1` Transitional Niche (**`4B` Pool + Utility** — `Tidal Pool` [Scout 1 + Bank `+1C`] or `Blooming Oasis` [Cleanse 1 or Scout 1])
     - **Gen 4:** `1` Centerpiece Niche (**`5B` Pool + Utility** — `Baobab Watering Hole` [Draw 1], `Mangrove Labyrinth` [Cleanse 1 + Scout 1], or `Bioluminescent Understory` [gain `1` `Fodder`])
     - **Gen 5:** **Strictly `1` Pure Biomass (`5B` `Great Stampede`) + `1` Low-Biomass Utility (`2B`)** drawn from `{Carrion Ridge [2T Wandering Predator], Wind-Scoured Ridge [Seize Initiative + Draw 1], Flooded Loam Bank [Fodder or Peat]}`
     - **Gen 6+:** **Strictly `1` Pure Biomass (`6B` `Sunken Reef`) + `1` Low-Biomass Utility (`2B`)** drawn without replacement from `{Frozen Pass [3T Wandering Predator], Moonlit Bone-Bed [Reclaim Discard], Abyssal Upwelling [Scout 2 + Draw 1 + Trailing Cleanse 1], Gale-Cut Gorge [Bank +2C + optional Forecast Flush]}`
     - *(Plus any active **Constructed Niche** maintained on the board — max 1 per player, `2B` Pack II / `3B` Pack III. If its Habitat Engineer becomes Stressed, `Unfed`, or leaves play during Daylight, the Constructed Niche collapses **immediately** and returns committed Creatures Home without scoring.)*
2. **Daylight (Alternating 1-Action Turns):**
   - Starting with the **Initiative** player, players alternate taking **1 Action** (Play Flora / Pitch `Peat` or `Fodder`, Dock Creature, Cast Phenomenon, Commit Creature to Niche or `Drift`, Activate Ability, `Nomadic` Migrate, `Prune` Parasite, Evolution Rummage, or **Hard Pass**).
   - Once you **Hard Pass**, you take no more actions this Generation; the **first player to Hard Pass** earns Initiative for the next Generation *(unless overridden by `Wind-Scoured Ridge`'s Seize Initiative bounty)*. Daylight ends when both players have Hard Passed.
3. **Dusk Showdown (Niche Resolution):**
   - Resolve simultaneous `Drift` drops (from Currents into unlocked Niches) and flip face-down `Ambush` cards.
   - Resolve each active Niche sequentially (see Section 6).
   - Resolve End-of-Dusk Weather hazards, Climax/Engine triggers, and `Death-Cap Hopper` Ambush self-Stress.
4. **Census:**
   - Tally permanent **Biomass**. If either player reaches **`≥26` Biomass**, the match ends immediately (higher Biomass wins). Otherwise, return unused Exposed Creatures to Home and advance to next **Dawn**.

---

## 6. Dusk Niche Showdown & Scoring Math

Each active Niche has a **Biomass Pool** (`2–6` Biomass), an optional **Utility Bounty** for the Niche winner (e.g., Wandering Predator token, Seize Initiative, Discard Reclaim, Cleanse, Draw, `Fodder`/`Peat`, Momentum Boon), and **Named Slots** (granting small tactical bonuses to the first eligible Daylight-committed Creature placed there).

### Territorial 1-Predator Limit
- Each player may commit at most **1 Predator per Niche** (bypassed only by **`Pack`**).
- Players may commit any number of eligible Prey to a Niche.

### 4-Step Niche Resolution Order
1. **Step 1 — Predator Clash (1v1 Standoff):**
   - Sum each side's total Predator **Threat (`T`)** (modified by Named Slots and buffs).
   - Compare totals: **Winning Predator Breakthrough Threat = `max(0, Winner_T - Loser_T)`**.
   - **Loser stays Unscathed by default** (Stressing a defeated Predator in a Clash is a specific Frigid/card mechanic, not a base rule).
2. **Step 2 — Per-Prey AoE Scare, Defensive Ward Absorption & Hunt Bounty:**
   - First subtract any **Defensive Ward Absorption** on the defending side from the winning Predator's Breakthrough Threat: `Net_Breakthrough = max(0, Breakthrough_T - Ward_Absorb)`. *(Wards strictly reduce Step-2 Breakthrough, never Step-1 Clash Threat, and are **non-stacking**: only your highest Ward value in a Niche applies!)*
   - Apply `Net_Breakthrough` simultaneously as an **AoE reduction** against **each opposing Prey's Forage (`F`)** in that Niche, minus each Prey's **`Braced X`** armor:
     - `Effective_Forage = max(0, Base_Forage - max(0, Net_Breakthrough - Braced_X))`
   - Any opposing Prey reduced to **`0` Effective Forage** is **Overwhelmed → Stressed** *(Dusk-Stressed; or **killed** if somehow already Stressed!)*.
   - **Flat Hunt Bounty:** If the winning Predator overwhelms **≥1** opposing Prey in that Niche, its controller earns a flat **`+1` Biomass Hunt Bounty** *(regardless of whether it scared 1 Prey or 4 Prey)*.
3. **Step 3 — Surviving Prey Harvest (Carrying Capacity + Margin Sweep + Shared Grazing):**
   - Sum each side's surviving **`Effective_Forage`** (`f1`, `f2`).
   - **Carrying Capacity Cap:** No player may harvest more Biomass *from the Niche Pool* than their own surviving total `Effective_Forage`.
   - **Margin Sweep & Shared Grazing:**
     - If `f1 === f2 > 0` (**Tie**): Neither player wins the Niche or Utility Bounty; both split the Pool evenly via Shared Grazing (`min(f, floor(Pool / 2))` each).
     - Otherwise, the player with higher `Effective_Forage` **wins the Niche** (claiming any Utility Bounty):
       1. **Margin Sweep:** Winner first claims `min(Pool, fWinner - fLoser)` Biomass from the Pool (capped by `fWinner`).
       2. **Shared Grazing:** Any remaining Pool splits **1-for-1 round-robin** (Winner first, then Loser) until the Pool is empty or a player hits their `Effective_Forage` Carrying Capacity.
4. **Step 4 — Above-Cap Prey Payoffs (`Gorge` & `Scavenge`):**
   - **`Gorge X`:** Each surviving (`>0F`) `Gorge X` Prey on the **winning** side harvests **`+X` bonus Biomass ABOVE the Pool cap**.
   - **`Scavenge`:** Each surviving (`>0F`) `Scavenge` Prey on a **non-winning** side **(Losses and Ties)** harvests **`+1` bonus Biomass ABOVE the Pool cap**.

---

## 7. Phenomena Charter & Core Hard Guardrails

### Weather: Dawn-Fade + Forecast Front + `Lingering`
- The table has **1 Active Weather** slot and **1 Forecast** slot.
- **Core Fade Rule:** *Active Weather fades after Dusk if it was active at Dawn, or if a Forecast is waiting.*
  - **Cast into Clear Skies (Fresh):** Active immediately; survives tonight's Dusk → flips to `activeAtDawn` at Dawn → fades after its 2nd Dusk *(2 Dusks total)*.
  - **Cast into Active Weather (Forecast):** Never erases today's Weather before Dusk. Queues in **Forecast**, causing the active Weather to fade tonight; rolls in at Dawn for **1 full Generation** (`activeAtDawn = true`, fades after that Dusk). A 3rd Weather replaces the Forecast.
- **`Linger` / `Lingering`:** Prevents a fading Weather from fading tonight *(holding back any queued Forecast for 1 Gen)* and stamps it **`Lingering`**. **`Lingering` Weather always fades after its next Dusk and cannot Linger again** *(still clearable early by Arid `Evaporate`)*.
- **5-Aspect Weather Interaction Pie (5-Way Sky Compact):**
  - **Arid (`A`) — `Evaporate`:** Exclusively clears Active Weather early (even `Lingering`), yielding Clear Skies tonight while leaving any queued Forecast intact for Dawn.
  - **Frigid (`F`) — `Linger`:** Primary owner of stalling a fading Weather 1 final Gen.
  - **Aquatic (`Q`) — `Jet Stream`:** Strictly manipulates the **Forecast** slot (Divert/Flush, Swap/Replace, Scout; never erases an Active Weather before Dusk).
  - **Verdant (`V`) — `Canopy Shelter` & Clear Skies:** Shields structured Canopy against hostile Weather hazards only (never `Parch`/Stressed hosts).
  - **Umbral (`U`) — `Storm-Parasite`:** Checks `"While any Weather is Active"`.

### Adaptations: 4 Hard Bans *(Zero "Disenchant Tax")*
Adaptations are permanent personal biology (`0` Food Sockets) and obey **4 hard bans** *(barring extreme, narrow Epoch III Aspect exceptions)*:
1. **NO Repeatable Removal / Direct Stress Engines.**
2. **NO Permanent Hard Lockouts / Unconditional Opponent Taxes** *(climate Stax belongs in Weather)*.
3. **NO Unconditional Passive Biomass Printers** *(Biomass must require active board/Niche play)*.
4. **NO Blanket Unconditional Stat Walls** *(buffs must be conditional and Aspect-specific)*.

### Universal Engine Guardrails
- **No Active Combat/Removal Abilities on Flora.**
- **No Cheap Repeatable Removal** *(repeatable Home-zone sniping is banned; sniping belongs in one-shot Events or tightly gated effects)*.
- **Unanchored & Exposed/Stressed Hostile Bounce (`DL-020`):** Returning a rival Organism to hand may **only** target an unanchored Creature (`0` dependent Creatures docked on top of it) that is **`Exposed` (in a Niche or Currents)** or **`Stressed`** *(plus `Invasive` Parasites on your board; Friendly Recall at Home remains legal)*.
- **`Abundant` Flora-Only Norm:** `Abundant` (`2` Food Sockets) belongs primarily to Verdant Flora (`Pack II+`, zero Pack I `Abundant` per `DL-017`); `Abundant` Prey is ultra-rare globally and never in Verdant.
- **No Early Evolution:** Evolution occurs strictly on Gen 3 (Epoch II) and Gen 6 (Epoch III).

---

## 8. Set Design & Complexity Pacing Principles

- **Complexity Scales with Pack Tier:**
  - **Pack I (Epoch I):** Clean, legible building blocks—vanilla workhorses, single-keyword staples, crisp 1-line rules. Aspect identity shines through **stat allocation, cost/socket geometry, and core keywords**, not paragraphs of text.
  - **Pack II (Epoch II):** Synergy engines, build-arounds, differentiated `1-Socket` specialist Predators, Weather fronts, Parasites, and tactical Events.
  - **Pack III (Epoch III):** Iconic Apex Predators, 3-Socket Megafauna, climactic Weather/Adaptations, and Ecosystem-defining finishers.
- **Justifying Power Outliers (3-Part Test):** Any intentionally pushed card must earn its strength by being **(1) Fun to play with and against**, **(2) Requiring real setup or deckbuilding effort**, and **(3) Deeply in-identity for its Aspect**.
- **Full Aspect & Biome Specifications:** See **[docs/ASPECT_PIE.md](ASPECT_PIE.md)** for the 7-part Identity Sheets for all 5 Aspects (`V`, `Q`, `U`, `A`, `F`), the Keyword Allocation Matrix, and the 10 Dual-Aspect Biomes.

---

## 9. Scene-First Painterly Art Direction Protocol (Anti-Cloned Backgrounds)

To ensure every card has an unmistakable silhouette, color key, and sense of place while preserving unified tabletop oil-painted card craft (`640×480` 4:3 WebP for cards, `480×640` 3:4 WebP for Biologist portraits):
1. **Never pass full landscape cards as `ImagePaths` references:** Landscape references leak their horizon line, cliff silhouettes, and lighting direction across unrelated cards. Lock painterly cohesion using a shared **text-only Oil Style DNA**: *"Expressive hand-painted oil illustration in the tradition of classic tabletop fantasy card art and James Gurney natural-history paintings, bold visible painterly brushwork, stylized sculptural form, rich saturated oil pigments — strictly painterly illustration, never photographic."*
2. **Ban photography / camera-lens jargon:** Never use words like `"macro"`, `"bokeh"`, `"lens"`, `"camera"`, `"photorealistic"`, `"photograph"`, or `"realistic anatomy"` — they pull image models toward photorealism instead of stylized hand-painted illustration. Use painterly composition terms instead (*"intimate foreground study against a loose impressionistic oil wash"*, *"steep plunging bird's-eye vantage"*, *"split-waterline cross-section study"*).
3. **Reason Scene-First from Real Biology:** Start with the organism's specific ecological behavior or trivia (*when, where, and how does this moment actually happen?*), then derive the vantage point, scale, time of day, weather/lighting, micro-habitat, palette key, and background depth that best dramatize **that exact scene** — while maintaining Aspect-wide and Biome-wide variety so no two cards share the same vista, silhouette, or lighting cliché.
4. **Hill-Climb via Visual Inspection:** Inspect every generated image visually before promoting it to `public/art/`. Reject and re-roll any candidate exhibiting photorealistic skin/fur texture, muddy silhouettes at card scale, anatomical glitches, text/borders/frames, or compositional overlap with sibling cards.

