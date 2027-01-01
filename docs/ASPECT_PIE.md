# Biomass Accumulators — Canonical 5-Aspect Pie & Phenomena Charter

> **Status:** Locked Canonical Design Reference (v1.1 — Phase 0 Council & Human Designer Ratified)  
> **Scope:** Governs all Biologist design, ground-up card creation, keyword allocation, Phenomena rules, and future Power Budget calibration.

---

## 1. Deckbuilding Norm & Universal Baseline

### Dual-Aspect Norm (10 Real-World Biomes)
- **Biologists are strictly Dual-Aspect** (`2` of `5` Aspects = **10 Biomes**).
- **Card Pool Split:** ~75–80% single-aspect modular building blocks (reusable across all 4 Biomes containing that Aspect), ~20–25% dual-aspect Biome signposts & fixing Flora.
- **Pack I Fixing Guardrail:** Single-aspect Pack I Prey should favor `1<Aspect> + 1◇` over double-pipped requirements so Dual-Aspect decks feel strategic rather than bricked.

### Universal Baseline (Every Aspect Gets This)
- Complete 3-tier ecosystem (`Flora`, `Prey`, `Predators`) and all three `Phenomena` (`Events`, `Weather`, `Adaptations`).
- Active participation in **contesting Niches** (no pure solitaire "ignore the board" Aspect), even when Aspects profit from Niches differently.
- Universal `Peat` (`+1E · 0S`) and `Fodder` (`0E · 1◇`) `1/Gen` manual pitching.
- Access to **`Displace`** in `V`, `Q`, `A`, and (late/heavy) `F` — **explicitly ZERO innate `Displace` in Umbral (`U`)** so pairing `U` with a `Displace` Aspect creates emergent Dual-Aspect `Perish` succession engines.

### Core Universal Rules & Guardrails
1. **Natural Mortality, `Perish` & Umbral-Exclusive Soil-on-Death:**
   - Stressing an already-Stressed **Creature** kills it *(Flora never dies from Stress — it stays Stressed and regrows at Dawn)*.
   - A Creature **dies** via **Double-Stress, Sacrifice/Cull, Starved/Cleansed `Invasive`, Lethal Decay, or `Displace`/`Apex Displace`** *(NOT Bounce/Recall)*.
   - Dead Creatures go straight to their **owner's Discard Pile (Decompose)** by default — firing any **`Perish`** trigger *(Strict 3-Aspect Cut: **`U` Primary**, **`Q` & `A` Secondary**, **`0` in `V` & `F`**)*. Turning into **`Fodder` (`0E · 1◇`)** or **`entersExerted` Typed `U` Flora** on death is **Umbral-exclusive**.
   - **Post-Dock `Displace` Timing:** Incoming Creature satisfies all sockets & completes docking **before** the Displaced Creature's `Perish` trigger resolves.
2. **Renamed / Refined Core Keywords & Universal Actions:**
   - **`Braced X`** *(replaces binary `Hardy`)*: Reduces incoming Predator Breakthrough Threat applied to this Prey at Dusk by `X`.
   - **`Weathered`** *(replaces `Drought-Hardy`)*: Immune to Weather hazards and `Parch`. Shared natively by Arid and Frigid to break parity under hostile climates.
   - **`Prune` (`1E` + Stress Host, Daylight Action):** Universal release valve starving an attached `Invasive` Parasite to its owner's Discard Pile (legal on `Exerted` Flora; Thermal Burst & `Displace` starve for free; Cleanse starves with `0` Host Stress).
3. **Hard Mechanical Guardrails (All 5 Aspects):**
   - **No Active Combat/Removal Abilities on Flora** (`PLANT_ACTIVE_ABILITY` ban).
   - **No Cheap Repeatable Removal** across any Aspect (repeatable Home-zone sniping is banned; sniping belongs in one-shot Events or tightly gated effects).
   - **Unanchored-Only Hostile Bounce:** Returning an opposing organism to hand may *only* target an organism with **zero dependent creatures docked on top of it** *(legally targets an `Invasive` Parasite on your board)*. Friendly Recall/Bounce stays legal on unanchored own units.
   - **`Abundant` Flora-Only Norm:** `Abundant` (`2` Food Sockets) belongs primarily to **Verdant Flora** (`entersExerted` in Pack I). `Abundant` Prey is ultra-rare globally (never in Verdant, never common).
   - **No Early Evolution:** Evolution remains tied strictly to the Epoch schedule (Gen 3 → Epoch II, Gen 6 → Epoch III).

---

## 2. The Phenomena Charter *(The Spare-Energy Loop)*

Food-Socket availability intentionally caps how fast players flood the creature board, leaving `1–3` spare Energy on many turns. **Phenomena (`0` Food Sockets)** are the dedicated, proactive Energy sink across three distinct time horizons:

| Phenomenon | Horizon | Role |
|---|---|---|
| **Events** | **Now** *(1 action / 1 Dusk)* | Tactical burst — swing Dusk math, finish a wounded creature into `Fodder`, Thermal Burst, unanchored Bounce, Cleanse. |
| **Weather** | **Medium-Term** *(2 Gens, 1 Active + Forecast)* | Global climate momentum — warp table-wide rules for 1–2 Dusks and fight over tomorrow's sky. |
| **Adaptations** | **Permanent** *(Rest of match)* | Personal evolved biology — durable, build-around upgrades to *your own* ecosystem. |

### Weather Rules: **"Dawn-Fade Climate + Forecast Front + `Lingering`"**
- The battlefield has **1 Active Weather** slot and **1 Incoming Front (Forecast)** slot.
- **Core Fade Rule:** *Active Weather fades after Dusk if it was active at Dawn, or if a Forecast is waiting.*
  - **Played into Clear Skies (Fresh):** Takes effect immediately, survives tonight's Dusk, flips to **Fades Dusk** at Dawn, and fades after its 2nd Dusk *(2 Dusks total)*.
  - **Played while Weather is Active (Forecast):** Never deletes today's Weather before Dusk. Instead, queues in the visible **Forecast** slot, causing the active Weather to fade after tonight's Dusk. At next Dawn, the Forecast rolls in as active (**1 full Generation**: active at Dawn → fades after that Dusk). Casting a 3rd Weather replaces the Forecast.
- **`Linger` / `Lingering` (Hard-Capped 1-Time Extension):**
  - *`Linger`:* Prevent a fading Weather from fading tonight *(holding back any queued Forecast for 1 Gen)*; it becomes **`Lingering`**.
  - **Hard Rule:** **`Lingering` Weather always fades** after its next Dusk and **cannot Linger again** *(still clearable early by direct clear effects)*. Design space: ultra-swingy flash storms can also be printed with native **`Lingering`** (1 Dusk, unextendable).
- **Power Budget Juice:** Because Weather is temporary (1–2 Gens), delayable by Forecast, and often symmetrical, Weather gets **~1.5×–2.0× the per-Generation BP punch** of an equivalently priced Adaptation, plus exclusive access to global hazards and climate Stax.
- **5-Aspect Weather Interaction Pie** *(all 5 Aspects get Weather, each interacting with the sky differently)*:
  - **Arid (`A`) — *Evaporator / Skybreaker*:** Directly clears active Weather early (including `Lingering` fronts) or forces an active front to fade tonight, plus hosts Drought/Sandstorm resource Stax.
  - **Frigid (`F`) — *Permafrost / `Linger`*:** Primary owner of **`Linger`** — stalls a fading Weather for 1 final Generation (holding back an incoming Forecast), plus hosts Blizzard/Freeze tempo Stax.
  - **Aquatic (`Q`) — *Jet Stream / Forecast Steerer*:** Manipulates the Forecast queue (swapping, replacing, or cycling Forecast timing) and hosts supportive Tide/Monsoon climates.
  - **Verdant (`V`) — *Canopy Shelter & Clear Skies*:** Rewards **Clear Skies**, and **`Canopy Shelter`** shields structured Canopy strictly against **Weather Stress and Weather `-F` penalties** *(never `Parch`, Stressed Hosts, Energy taxes, or commit caps)*. Hosts blooming/growth climates (*Pollen Bloom*).
  - **Umbral (`U`) — *Storm-Parasite*:** Piggybacks on *any* active Weather (friend or foe — bonus triggers under dark/stormy skies) and hosts *New Moon* / ambush-friendly climates.

### Adaptations Hard Boundaries *(Zero "Disenchant Sideboard Tax")*
Because Adaptations are permanent, instant, and require `0` Sockets, they represent **your organisms' evolved biology** and obey **4 hard bans** *(barring extreme, narrow Epoch III Aspect exceptions)*:
1. **NO Repeatable Removal / Direct Stress Engines.**
2. **NO Permanent Hard Lockouts / Unconditional Opponent Taxes** *(climate Stax belongs in 2-Gen Weather, never unremovable Adaptations).*
3. **NO Unconditional Passive Biomass Printers** *(any Biomass gain must be gated by active board/Niche play).*
4. **NO Blanket Unconditional Stat Walls** *(buffs must be conditional and identity-specific, e.g., "Your `Peat` counts as a `1A` Host" or "Your Sheltered Prey grant `+1F` to your Lone Giant").*

---

## 3. The 5 Aspect Identity Sheets

### Aspect 1/5: Verdant (`V`) — *The Living Canopy*
- **0. North Star:** Sunlit climax forest & mutualism. *Grow wide through abundant sockets and habitat engineering, then out-flank rivals across more Niches than they can defend.*
- **1. Food-Web Geometry:** **Tall Flora Base → Wide, Teeming Fauna Web.** Comfortably sustains `3–5` active Prey via `Abundant` Flora (`entersExerted` in Pack I), reclaimed `Peat`/`Fodder`, and Megaflora. Uses constructive `Displace` to build lasting habitats (and crack partner `Perish` triggers in Dual-Aspect Biomes). **No `Abundant` Prey; ZERO `Perish`.**
- **2. Rule-Breaking License:**
  - Exclusive primary home of **`Abundant` Flora** (`2` Food Sockets) & **Reclaiming `Peat`/`Fodder`** into typed Flora (one-shot, `entersExerted`).
  - Primary home of **Constructed Niches** (max `1/player`, `2B` Pack II / `3B` Pack III, Healthy Engineer maintained).
  - Shared primary **`Pack`** Predators + unique **Defensive Ward Predators** (`0–1T`, **Step-2 Breakthrough Absorption**: *"reduce opposing Breakthrough Threat here by X"* — never Step-1 Clash `-T`; **non-stacking globally**: only your highest Ward value in a Niche applies).
  - Conditional **Climax Engine Biomass** (`+1B` Pack II / `+2B` Pack III gated on unbroken Canopy & contesting `≥2` Niches).
- **3. Niche & Scoring Axis:** **Multi-Niche Coverage** (contesting 2–3 Niches at once so rival 1-Predator defenses can't cover all fronts), flock/neighbor Forage buffs, Shared Grazing, and Climax Engine payoffs.
- **4. Interaction Pattern:** Structural & defensive — reshaping the Niche map, single-target non-repeatable **Cleanse** to negate rival Stress before Double-Stress kills, Canopy Shelter (Weather-only), and `Pack`/Ward Predator protection.
- **5. Tempo & Information Posture:** Transparent, proactive, snowballing midrange engine. Takes many constructive actions (often passes second). Modest card flow tied strictly to ecosystem breadth milestones.
- **6. Defining Mechanical Blind Spots:**
  - **Weak Solo Predator Threat** (cannot drop cheap high-`T` solo bullies; relies on `Pack` or `0–1T` Ward Guardians).
  - **No Direct Stress / `Parch` Removal & Zero `Perish`** (Preservation foil to Umbral).
  - **Low Mobility** (no `Swift`, no `Drift`, no `Nomadic`).

---

### Aspect 2/5: Aquatic (`Q`) — *The Living Tide*
- **0. North Star:** Flexibility, fluid movement, universal life-support (*"All life needs water"*), and tall tidal inevitability. *Stay unpinnable with sheltered reef supports and fluid currents, then sweep Niches with colossal, AoE-resistant megafauna.*
- **1. Food-Web Geometry:** **Sheltered Home Support Fauna → Tall Solo Megafauna (Direct Foil to Verdant).** Small reef symbionts stay Sheltered at Home giving passives (and letting Predators recover from Stress!) while leaving the Niche clear for **1 massive Harvester** — culminating in **3-Socket, `0`-Predator-Socket Apex Prey** (`5–6F + Gorge 2`) or upward-`Displace` chains (*Krill → Whale*) with **Secondary `Perish`** (`1–2` cards: Scout/Draw 1, Rehydrate, Forecast Steering). **Zero `Abundant` Plants; zero Energy Banking.**
- **2. Rule-Breaking License:**
  - Primary home of **`Drift`** (hovering in Currents = **Exposed**; *open identity, hidden destination*; Daylight commits claim Named Slots first), **`Nomadic`** (fluid dodging/re-docking), and **Friendly Recall / Positional Shifting**.
  - Primary home of **Lone Giant / Solo-Prey Niche Payoffs** (*"If this is your only Prey here..."*) and **3-Socket, `0`-Predator-Socket Apex Prey** + primary **`Gorge`** (`1` Pack II → `2` Pack III).
  - **Universal Support / `1★` Omni-Water Fixing:** `1★` Universal Food Socket (strictly `1` socket, never `Abundant`) + Sheltered Supports (max 1 Pack II `1-Socket` `0F / 0` Pred-Socket Reef Symbiont) & Rehydration/Cleanse (`S`).
  - Shared primary **`Pack`** Predators (incl. Pack II `1-Socket` `1T` `Pack` Scout) + Secondary **`Perish`** (`1–2` trophic succession cards).
- **3. Niche & Scoring Axis:** Dropping **one colossal, mobile Harvester** into the highest-value Niche to shrug off `-2T` AoE Scare and **`Gorge`** the whole pool, plus last-second **`Drift`** steals after the opponent commits their Predator.
- **4. Interaction Pattern:** Positional & reactive — unanchored Bounce, slot shifts, Friendly Recall to dodge Stress, `Drift` commitment standoffs, Forecast-only **`Jet Stream`**, and `Pack` double-teams. *(No repeatable Home sniping; zero `Drift + Ambush` cards.)*
- **5. Tempo & Information Posture:** Slippery, reactive tempo → late-game inevitability. **Open Identity, Hidden Destination** (`Drift` foil to Umbral's `Ambush`). Card flow via **Scouting & Deck Selection** rather than reckless draw.
- **6. Defining Mechanical Blind Spots:**
  - **No Direct Stress / `Parch` / Burn Attrition.**
  - **No `Abundant` Flora** (cannot multiply sockets to go wide).
  - **No Turn 1–2 `Swift` / `1-Socket` Rush** (zero Pack I `1-Socket` Prey).
  - **No `Braced X`** (survives by dodging & giant Forage buffers, not armor).

---

### Aspect 3/5: Umbral (`U`) — *The Unseen Cycle*
- **0. North Star:** The unknown, cycles of death & regrowth, and parasitism. *Weaponize hidden threats, rival sockets, Stressed hosts, and `Perish` mortality so every setback — yours or theirs — fuels your rise.*
- **1. Food-Web Geometry:** **Cyclical & Parasitic (High Turnover + Borrowed Roots).** Treats its own board as compost via **Sacrifice / Cull outlets** and **Primary `Perish`** (`~4–6` cards — exclusive **`Fodder` (`0E · 1◇`)** in Pack I–II & **`entersExerted` Typed `U` Flora** in Pack II–III!) while extending sideways onto the opponent's board via **Invasive Parasites**. **ZERO innate `Displace`** (so partnering `U` with `V`/`Q`/`A`/`F` `Displace` creates emergent Dual-Aspect `Perish` engines!). Solitary, concealed Predators (zero `Pack`).
- **2. Rule-Breaking License:**
  - Primary home of **`Ambush`** (face-down from hand straight into a Niche with honest visible Home tethers: Flora=Prey, Prey=Pred — hiding **Card Identity, Stats & Dusk Triggers** within shared Energy bands; retreats Home face-up if `Unfed`; zero `2E` high-Forage Pack I `Ambush`).
  - Primary home of **`Invasive` Parasites** (Pack II+ `≥2E` on Flora; clog/curse rival sockets; universal `Prune` counterplay; starve to Owner's Discard Pile).
  - Primary home of **Saprophytes** (host-state expansion: may dock onto & stay fed on **Stressed Hosts**, surviving Dawn regrowth seamlessly, plus max 1 Pack II `1-Socket` `1T` Saprophyte Predator).
  - **Primary owner of `Perish` (~4–6 cards):** Exclusive **`Fodder` / `entersExerted` Typed `U` Flora** on death, **exclusive Retaliatory Exposed-Creature Stress**, and **Shared Decompose Compost** (exiling/consuming cards from *either* Discard Pile as finite nutrients).
  - Primary home of **Parasitic Siphon** (Pack II **Dusk Pool Interception** → Pack III earned **`Steal 1 Biomass`**).
- **3. Niche & Scoring Axis:** Forcing opponent misallocation against hidden `Ambush` identity/stat/trigger bluffs, siphoning Biomass off rival wins/hosts, and grinding down rival boards via Double-Stress & `Perish`.
- **4. Interaction Pattern:** Psychological, parasitic & opportunistic — open-Energy `Ambush` pressure, Parasite socket-clogging/curses, Storm-Parasite (`While any Weather is Active`), and **conditional wounded finishers** (*"Stress target already-Stressed or Exposed creature"*) pushing wounded units into Double-Stress death.
- **5. Tempo & Information Posture:** Deceptive, grinding mid-to-late tempo. **Hidden Identity** *(foil to Aquatic's Hidden Destination)*. Card flow via **Decompose Recursion / Composting**. Holds Energy open late to threaten `Ambush`.
- **6. Defining Mechanical Blind Spots:**
  - **Weak Raw Forage Ceilings** (loses honest stat wars if bluffs are called).
  - **No `Braced X`, No Cleanse / Chain Protection, & ZERO Innate `Displace`.**
  - **No `Abundant`, No `Pack`, No `Swift` Rush.**
  - **Dependency / Setup Tax** (Parasites need rival Hosts; Saprophytes/finishers need Stressed boards).

---

### Aspect 4/5: Arid (`A`) — *The Crucible of Scarcity*
- **0. North Star:** Urgency, high-risk thermal burst, harsh scarcity Stax, and "life finds a way" grit. *Strike before anyone else is set up, dry out the battlefield with heat and scarcity, and squeeze Biomass out of every clash and scrap.*
- **1. Food-Web Geometry:** **Lean, Fragile, Low-to-the-Ground Pyramid.** Runs fast Pack I `1-Socket` speedsters (`1–2F`, **`0` Predator Sockets**) and lean `1A + 1◇` Prey. Solves late-game slots via aggressive **`Displace` / `Apex Displace`** paired with **Secondary `Perish`** (`2–3` cards: Floating `+1A` Energy, `Parch`, Predator `+1T` Frenzy, Impulse/Rummage — zero Creature-Stress, zero Burn-on-death!), self-burn turnover, and Epoch III **Scarcity Grit**. Solitary, fast, high-Threat Predators (zero `Pack`; exclusive Pack II `1-Socket` `2T` Lean Solo Hunter `≥2E`; no `5T+Swift+Apex Displace` triple-stack).
- **2. Rule-Breaking License:**
  - Primary home of **`Swift`** (bypassing `Acclimating` to grab Gen 2–3 Niches and First-into-Slot bonuses) & **`1-Socket` Speedsters** (`0` Predator Sockets).
  - Primary home of **Thermal Burst** (stressing own Healthy Flora for immediate `+1A/+2A` Energy — also starving attached `Invasive` Parasites for free!) paired with secondary **Scorched-Earth `Nomadic`**.
  - Primary home of **`Scavenge`** (fires on Losses and Ties) & **Predation Burn / Extra Hunt Bounties** (zero unconditional face-burn Events), plus secondary **`Gorge`** & secondary **`Perish`**.
  - Primary home of **`Parch` & Resource/Scarcity Stax**, exclusive **`Evaporate`** (clearing Active Weather early while preserving queued Forecast), and shared primary **`Weathered`**.
  - Epoch III **Scarcity Grit** (docking on `Peat` / thriving on barren or lean-hand boards).
- **3. Niche & Scoring Axis:** Early Gen 2–3 Niche grabs, First-into-Slot bonuses, relentless chip via `Scavenge`, and fast high-Threat Predator Hunt Bounties before slower engines stabilize.
- **4. Interaction Pattern:** Proactive hostility — `Parch` economy squeezes, symmetrical Heat Weather pushing wounded Prey into Double-Stress Death, and fast Threat forcing opponents onto the back foot.
- **5. Tempo & Information Posture:** Hyper-proactive, open, telegraphed first-mover aggro/tempo. Spends Energy aggressively up front. **Weakest net card draw in the game** (frantic rummaging/impulse only).
- **6. Defining Mechanical Blind Spots:**
  - **Worst Net Card Advantage / Draw** (runs dry fast in long matches without a paired Aspect).
  - **No Cleanse & No `Braced X`** (`Weathered` only protects against Weather/`Parch`, never combat Scare or Decay).
  - **No `Abundant` Flora & No `Pack`.**
  - **Self-Inflicted Chain Fragility** (Thermal Burst temporarily leaves own units `Unfed`).

---

### Aspect 5/5: Frigid (`F`) — *The Glacial Bastion*
- **0. North Star:** Stoic endurance, glacial tempo Stax, patient Initiative mastery, and punishing polar apexes. *Freeze the pace of the match with lockouts and blizzards, absorb incoming Threat with `Braced` phalanxes, and dominate late through patience and retaliation.*
- **1. Food-Web Geometry:** **Compact, Fortified, Immovable Armored Core.** Fewer, durable, defensive-tall Prey (`Braced 1→2→3` with honest Forage taxes; `Braced + Weathered` banned in Pack I, max 1 `B1+W` Pack II, max 1 `B2+W` Pack III) topped by punishing Polar Apex Predators plus secondary **`Pack`** (incl. Pack II `1-Socket` `1T` `Pack` Scout) and 1–2 Pack II–III heavy Territorial `Displace` closers. **ZERO `Perish`** (Endurance/Stasis foil).
- **2. Rule-Breaking License:**
  - Exclusive primary home of **`Braced X`** (reduces incoming Predator Breakthrough Threat by `X`; zero permanent blanket `Braced` buffs).
  - Primary home of **Glacial Tempo Stax & Lockouts** (`Glacier Seal`: empty Niche only, ≥1 open floor, max `1` sealed/Gen, `≥2E` 1-Gen Event; Freeze/Exert disruption; symmetrical Blizzard friction), primary **`Linger`** on Weather, and shared primary **`Weathered`**.
  - Primary home of **Clash Punishment** (Stressing the losing opposing Predator in a Step-1 Clash — strictly `2-Socket` Predators).
  - Primary home of **Pass-First / Initiative & Hibernation Payoffs** (gated off random Gen 1 coin-flips) + ***Glacial Dominance*** (`+1B` Pack II / `+2B` Pack III, max `1/Gen`, when winning a Niche with **`0` opposing surviving Prey**).
  - Secondary **`Pack`** Predators.
- **3. Niche & Scoring Axis:** Shrinking the map (sealing one empty Niche/Slot) so opponents must collide with Frigid's fortified lane, winning cleanly behind `Braced X` Prey walls, and cashing ***Glacial Dominance*** clean-sweep payoffs.
- **4. Interaction Pattern:** Symmetrical Tempo Stax, interactive Initiative choke-point races (`Glacier Seal`), Weather `Linger`, and brutal combat retaliation (Clash-Stressing Predators, blanking AoE Scare).
- **5. Tempo & Information Posture:** Deliberate, open, patient control. **Masters of Hard Passing First** to seize Initiative and trigger restraint-gated card advantage.
- **6. Defining Mechanical Blind Spots:**
  - **Zero Tempo Acceleration & Worst Mobility** (NO `Swift`, NO `1-Socket` Prey, NO `Drift`, NO `Nomadic`, NO burst Energy).
  - **No `Abundant` Flora, Poor Multi-Niche Width, & Zero `Perish`.**
  - **No Direct Biomass Burn / Siphon / `Scavenge`** (must win Niches cleanly; vulnerable to early Biomass deficits).
  - **Vulnerable to Non-Threat Disruption** (`Braced X` blocks Predator Threat only — still vulnerable to `Parch`, Parasites, and non-combat Decay).

---

## 4. Keyword & Rule-Break Allocation Matrix

`P` = Primary · `S` = Secondary · `—` = Blind Spot / Off-Pie

| Mechanic / Rule-Break | `V` Verdant | `Q` Aquatic | `U` Umbral | `A` Arid | `F` Frigid |
|---|:---:|:---:|:---:|:---:|:---:|
| **`Abundant` Flora** *(2 Sockets; Pack I `entersExerted`)* | **P** | — | — | — | — |
| **Constructed Niches** *(1/player; 2B P2 / 3B P3)* | **P** | — | — | — | — |
| **Cleanse / Healing** *(single-target, non-repeatable)* | **P** | **S** *(Rehydrate)* | — | — | **S** *(Hibernate)* |
| **Defensive Ward Predators** *(Step-2 Breakthrough)* | **P** | — | — | — | — |
| **`Drift` & Friendly Recall** | — | **P** | — | — | — |
| **Lone Giant / 3-Socket Apex Prey** *(`≤6F + Gorge 2`)* | — | **P** | — | — | — |
| **Sheltered Supports & `1★` Omni-Water Fixing** | — | **P** | — | — | — |
| **`Pack` Predators** | **P** | **P** | — | — | **S** |
| **`Nomadic`** | — | **P** *(dodge)* | — | **S** *(scorched earth)* | — |
| **`Gorge`** *(over cap on win: `1` P2 / `2` P3)* | — | **P** | — | **S** | — |
| **`Displace` / `Apex Displace`** *(Counts as Death)* | **S** *(constructive)* | **P** *(upward)* | — | **P** *(outcompete)* | **S** *(Pack II–III heavy)* |
| **`Perish`** *(Death-Trigger; 3-Aspect Cut)* | — | **S** *(1–2 trophic)* | **P** *(4–6: Flora/Stress)* | **S** *(2–3: +1A/Parch)* | — |
| **`Ambush`** *(honest visible tethers; zero `Drift+Ambush`)* | — | — | **P** | — | — |
| **`Invasive` Parasites** *(`Prune` valve; Discard death)* | — | — | **P** | — | — |
| **Saprophytes & `Perish` `Fodder`/Flora** | — | — | **P** | — | — |
| **Conditional Wounded Finishers & Siphon** | — | — | **P** | — | — |
| **`Swift` & `1-Socket` Speedsters** | — | — | — | **P** | — |
| **Thermal Burst** *(stress own Flora)* | — | — | — | **P** | — |
| **`Scavenge` & Predation Burn** | — | — | — | **P** | — |
| **`Parch` & Resource Stax** | — | — | — | **P** | — |
| **`Weathered`** *(Weather/`Parch` proof)* | — | — | — | **P** | **P** |
| **`Braced X`** *(reduce Breakthrough by `X`)* | — | — | — | — | **P** |
| **Niche/Slot Lockout (`Glacier Seal`) & Glacial Stax** | — | — | — | — | **P** |
| **Clash-Stressing Defeated Predators** | — | — | — | — | **P** |
| **Pass-First / Initiative & *Glacial Dominance*** | — | — | — | — | **P** |
| **Weather: Clear Skies / Canopy Shelter** | **P** | — | — | — | — |
| **Weather: Forecast Steering (`Jet Stream` — Forecast only)** | — | **P** | — | — | — |
| **Weather: Storm-Parasite Payoffs** | — | — | **P** | — | — |
| **Weather: Early Clear (`Evaporate`)** | — | — | — | **P** | — |
| **Weather: `Linger` *(1-Time Extend)*** | — | — | — | — | **P** |

---

## 5. The 10 Dual-Aspect Biomes Map

| Pair | Biome | Core Identity & Complementarity | Design Watchout |
|---|---|---|---|
| **`V+A`** | **Savanna** | Wide Rush & Stampede — `V` sockets fuel `A` speed & high-Threat Predators. | Keep Pack I `A` speedsters from breaking `V` Abundant curves. |
| **`V+Q`** | **Wetland / Delta** | Constructed 3rd Niche lets `V` go wide on Niches 1–2 while `Q`'s Lone Giant sweeps Niche 3. | Zero direct Stress removal — relies on `Pack` Predators, Unanchored Bounce & 3-Niche flanking. |
| **`V+F`** | **Boreal Taiga** | Armored Canopy Fortress — `F` `Braced` walls cover `V`'s AoE-Scare weakness; `V` gives `F` width & Cleanse. | Ensure `Braced` isn't trivially mass-granted to 4 wide Prey. |
| **`V+U`** | **Mycelial Understory** | Rot-to-Bloom Engine — `V` cheap bodies → `U` sacrifice/Death `Fodder` → `V`/`U` regrowth. | Verify sacrifice→`Fodder`→Reclaim stays slower than normal pitching. |
| **`A+Q`** | **Tidal Oasis** | Hyper-Mobile Tempo — `Q` water-fixing, filtering & Recall solve `A`'s card drought & fragility. | Watch early `Swift` + Bounce tempo snowball. |
| **`A+F`** | **Alpine Steppe** | Shared `Weathered` Seasonal Stax — alternates Drought & Blizzard while `Braced` + `Winter Reserve` stabilize `A`. | Protected by **Max 1 Active Weather + Forecast** (no simultaneous Drought+Blizzard lock). |
| **`A+U`** | **Nocturnal Desert** | **Double-Stress Death** & Venom Ambush — `A` `Parch`/Weather + `U` wounded finishers & `Ambush` Predators. | Glass cannon (zero `Braced`, Cleanse, or `Abundant`) — high skill ceiling. |
| **`Q+F`** | **Polar Sea** | Frozen Currents & Giant Guardians — `F` seals Niche 2 so `Q`'s Lone Giant dominates Niche 1 + `Pack` Orcas. | Slowest Gen 1–2 pair — ensure Pack I `F` has crisp `Braced` blockers & `Q` has `1E` Sheltered Support. |
| **`Q+U`** | **Abyssal Trench** | Dual Mind-Games — `Q` `Drift` (where?) + `U` `Ambush` (what?) + Siphon & Parasites. | Keep `Q` Sheltered Supports feeding `U`'s setup smoothly. |
| **`F+U`** | **Permafrost Cavern** | Grinding Attrition — `F` Clash-Stress & Freeze feed `U` Saprophytes & Double-Stress Death. | Maintain clean `Braced` vs non-Threat counterplay. |

---

## 6. Migration Roadmap (From v0.13 → Pie-Aligned Engine)

When ready to implement in code, execute cleanly in phases:
1. **Core Rules & Keywords (`engine.ts`, `types.ts`, `powerBudget.ts`, `KeywordGlossary.tsx`):**
   - Implement **Double-Stress Natural Death → `Fodder` (`0E · 1◇`)** (Creatures only; Plants remain immune).
   - Migrate `Hardy` → **`Braced X`** (scalar Threat reduction in Dusk AoE Scare) and `Drought-Hardy` → **`Weathered`**.
   - Implement **2-Gen Weather + Incoming Forecast Front** (`activeWeather` max 1 + `forecastWeather` slot + Tabletop Horizon UI badge) & update Phenomenon Power Budget track (Weather `~1.5×–2×` per-Gen punch vs. Adaptation guardrails).
   - Enforce **Unanchored-Only Hostile Bounce** in `engine.ts`.
2. **Dual-Aspect Biologist & Card Audit (`cards.ts`, `powerBudget.ts`):**
   - Align our 4 current Biologists to strict Dual-Aspect Biomes (e.g., **Mara `Q+U`**, **Linnea `F+Q`**, **Bramble** trimmed from 3-aspect `V/Q/U` → strict 2-aspect `V+Q` or `V+U`, **Aris** upgraded from Mono `A` → `A+U` or `A+V` or `A+F`).
   - Audit existing cards against the new Pie (e.g., strip any `Abundant` off Verdant Prey, remove `Abundant` from Aquatic Flora, refactor *Archerfish* away from cheap repeatable Home sniping, introduce first **Lone Giant / Sheltered Support** Aquatic cards, **Saprophyte / Wounded Finisher** Umbral cards, **Defensive Ward** Verdant Predator, and **2-Gen Climate Weather** across all 5 Aspects).
