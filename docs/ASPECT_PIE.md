# Biomass Accumulators — Canonical 5-Aspect Pie & Phenomena Charter

> **Status:** Locked Canonical Design Reference (v1.0 — Dec 31, 2026)  
> **Scope:** Governs all future Biologist design, card creation, keyword allocation, Phenomena rules, and 4-Track Power Budget weights.

---

## 1. Deckbuilding Norm & Universal Baseline

### Dual-Aspect Norm (10 Real-World Biomes)
- **Biologists are strictly Dual-Aspect** (`2` of `5` Aspects = **10 Biomes**).
- **Card Pool Split:** ~75–80% single-aspect modular building blocks (reusable across all 4 Biomes containing that Aspect), ~20–25% dual-aspect Biome signposts & fixing Flora.
- **Pack I Fixing Guardrail:** Single-aspect Pack I Prey should favor `1<Aspect> + 1◇` over double-pipped requirements so Dual-Aspect decks feel strategic rather than bricked.

### Universal Baseline (Every Aspect Gets This)
- Complete 3-tier ecosystem (`Flora`, `Prey`, `Predators`) and all three `Phenomena` (`Events`, `Weather`, `Adaptations`).
- Active participation in **contesting Niches** (no pure solitaire "ignore the board" Aspect), even when Aspects profit from Niches differently.
- Universal `Peat` (`+1C · 0S`) and `Fodder` (`0E · 1◇`) pitching.
- Selective access to **`Displace`** (flavored per Aspect's geometry).

### Core Universal Rules & Guardrails
1. **Double-Stress Natural Death → `Fodder`:**
   - Stressing an already-Stressed **Creature** kills it *(Plants never die from Stress — they stay Stressed and regrow at Dawn)*.
   - Whenever a Creature **dies** (Double-Stress, self-sacrifice, starved Parasite, or lethal decay — **NOT** `Displace` or Bounce), it **flips face-down onto its owner's Flora row as `Fodder` (`0E · 1◇`)**.
   - *Design rationale:* Creates organic mortality without 1-shot combat blowouts, zero Energy ramp, and softens losses by recycling nutrients back into soil.
2. **Renamed / Refined Core Keywords:**
   - **`Braced X`** *(replaces binary `Hardy`)*: Reduces incoming Predator Threat applied to this Prey at Dusk by `X`. Keeps Double-Stress interactive via non-Threat disruption while giving Frigid clean, legible armor math.
   - **`Weathered`** *(replaces `Drought-Hardy`)*: Immune to Weather and `Parch` effects. Shared natively by Arid and Frigid to break parity under hostile climates.
3. **Hard Mechanical Guardrails (All 5 Aspects):**
   - **No Active Combat/Removal Abilities on Plants** (`PLANT_ACTIVE_ABILITY` ban).
   - **No Cheap Repeatable Removal** across any Aspect (repeatable Home-zone sniping is banned; sniping belongs in one-shot Events or tightly gated effects).
   - **Unanchored-Only Hostile Bounce:** Returning an opposing organism to hand may *only* target an organism with **zero dependent creatures docked on top of it** (never backdoor-nuking an entire 3-tier chain). Friendly Recall/Bounce stays legal on unanchored own units.
   - **`Abundant` Flora-Only Norm:** `Abundant` (`2` Food Sockets) belongs almost exclusively to **Verdant Flora**. `Abundant` Prey is ultra-rare globally (never in Verdant, never common) because it short-circuits the Prey layer.
   - **Early Evolution:** Explicitly tabled for now; Evolution remains tied to the Epoch schedule (Gen 3 → Epoch II, Gen 6 → Epoch III).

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
  - **Verdant (`V`) — *Canopy Shelter & Clear Skies*:** Rewards **Clear Skies** (or shields own Flora/Prey beneath the Canopy from hostile Weather) and hosts blooming/growth climates (*Pollen Bloom*).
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
- **1. Food-Web Geometry:** **Tall Flora Base → Wide, Teeming Fauna Web.** Comfortably sustains `3–5` active Prey via `Abundant` Flora, reclaimed `Peat`/`Fodder`, and Megaflora. Uses selective constructive `Displace` (*Beaver Dam*) to build lasting habitats. **No `Abundant` Prey.**
- **2. Rule-Breaking License:**
  - Exclusive primary home of **`Abundant` Flora** (`2` Food Sockets) & **Reclaiming `Peat`/`Fodder`** into typed Flora.
  - Primary home of **Constructed Niches** (*The Timber Pond* — adding a 3rd Niche to stretch enemy defenses).
  - Shared primary **`Pack`** Predators + unique **Defensive Ward Predators** (`0–1T`, *"reduce opposing Threat here by X"* — protects wide Prey without granting proactive AoE Scare).
  - Conditional **Climax Engine Biomass** (Dusk Biomass gated on healthy, unbroken structures/chains).
- **3. Niche & Scoring Axis:** **Multi-Niche Coverage** (contesting 2–3 Niches at once so rival 1-Predator defenses can't cover all fronts), flock/neighbor Forage buffs, Shared Grazing, and Climax Engine payoffs.
- **4. Interaction Pattern:** Structural & defensive — reshaping the Niche map, **Cleanse / Healing** to negate rival Stress before Double-Stress kills, and `Pack`/Ward Predator protection.
- **5. Tempo & Information Posture:** Transparent, proactive, snowballing midrange engine. Takes many constructive actions (often passes second). Modest card flow tied strictly to ecosystem breadth milestones.
- **6. Defining Mechanical Blind Spots:**
  - **Weak Solo Predator Threat** (cannot drop cheap high-`T` solo bullies; relies on `Pack` or `0–1T` Ward Guardians).
  - **No Direct Stress / `Parch` Removal** (weak offensive reach against lone megafauna).
  - **Low Mobility** (no `Swift`, no `Drift`, no `Nomadic`).

---

### Aspect 2/5: Aquatic (`Q`) — *The Living Tide*
- **0. North Star:** Flexibility, fluid movement, universal life-support (*"All life needs water"*), and tall tidal inevitability. *Stay unpinnable with sheltered reef supports and fluid currents, then sweep Niches with colossal, AoE-resistant megafauna.*
- **1. Food-Web Geometry:** **Sheltered Home Support Fauna → Tall Solo Megafauna (Direct Foil to Verdant).** Small reef symbionts stay Sheltered at Home giving passives (and letting Predators recover from Stress!) while leaving the Niche clear for **1 massive Harvester** — culminating in **3-Socket, `0`-Predator-Socket Apex Prey** (*Blue Whale*, *Whale Shark*) or upward-`Displace` chains (*Krill Swarm → Whale*). **Zero `Abundant` Plants; zero Energy Banking.**
- **2. Rule-Breaking License:**
  - Primary home of **`Drift`** (hovering in Currents; *open identity, hidden destination*), **`Nomadic`** (fluid dodging/re-docking), and **Friendly Recall / Positional Shifting**.
  - Primary home of **Lone Giant / Solo-Prey Niche Payoffs** (*"If this is your only Prey here..."*) and **3-Socket, `0`-Predator-Socket Apex Prey** + primary **`Gorge`**.
  - **Universal Support / Omni-Water Fixing:** Water Flora & Sheltered Supports providing flexible/omni-aspect Energy or Sockets and Rehydration/Cleanse (`S`).
  - Shared primary **`Pack`** Predators (*Orca Pods*).
- **3. Niche & Scoring Axis:** Dropping **one colossal, mobile Harvester** into the highest-value Niche to shrug off `-2T` AoE Scare and **`Gorge`** the whole pool, plus last-second **`Drift`** steals after the opponent commits their Predator.
- **4. Interaction Pattern:** Positional & reactive — unanchored Bounce, slot shifts, Friendly Recall to dodge Stress, `Drift` commitment standoffs, and `Pack` double-teams. *(No repeatable Home sniping.)*
- **5. Tempo & Information Posture:** Slippery, reactive tempo → late-game inevitability. **Open Identity, Hidden Destination** (`Drift` foil to Umbral's `Ambush`). Card flow via **Scouting & Deck Selection** rather than reckless draw.
- **6. Defining Mechanical Blind Spots:**
  - **No Direct Stress / `Parch` / Burn Attrition.**
  - **No `Abundant` Flora** (cannot multiply sockets to go wide).
  - **No Turn 1–2 `Swift` / `1-Socket` Rush** (early Prey are low-Forage Home supports).
  - **No `Braced X`** (survives by dodging & giant Forage buffers, not armor).

---

### Aspect 3/5: Umbral (`U`) — *The Unseen Cycle*
- **0. North Star:** The unknown, cycles of death & regrowth, and parasitism. *Weaponize hidden threats, rival sockets, Stressed hosts, and Double-Stress `Fodder` death so every setback — yours or theirs — fuels your rise.*
- **1. Food-Web Geometry:** **Cyclical & Parasitic (High Turnover + Borrowed Roots).** Treats its own board as compost (self-sacrifice, cannibalistic `Displace`, upgrading dead `Fodder` into typed `U` soil) while extending sideways onto the opponent's board via **Invasive Parasites**. Solitary, concealed Predators (zero `Pack`).
- **2. Rule-Breaking License:**
  - Primary home of **`Ambush`** (face-down from hand straight into a Niche while visibly tethered to Hosts — *hidden identity*).
  - Primary home of **Invasive Parasites** (*Cuckoo*, *Lamprey*, *Cordyceps* — breaking the "own board only" socket rule to clog/curse rival hosts).
  - Primary home of **Saprophytes** (breaking the "Healthy Host only" rule — docking onto & thriving on **Stressed Hosts**).
  - Primary harvester of **Double-Stress Natural Death → `Fodder`** (triggering deaths via self-sacrifice & conditional wounded-finishers, upgrading `Fodder` into `U` Flora, and **Shared Decompose Compost Digestion** using *either* player's discard pile as nutrients).
  - Primary home of **Parasitic Siphon / Steal Biomass**.
- **3. Niche & Scoring Axis:** Forcing opponent misallocation against hidden `? Prey` vs `? Pred` `Ambush` traps, siphoning Biomass off rival wins/hosts, and grinding down rival sockets while recycling dead bodies.
- **4. Interaction Pattern:** Psychological, parasitic & opportunistic — open-Energy `Ambush` pressure, Parasite socket-clogging/curses, and **conditional finishers** (*"Stress target already-Stressed or Exposed creature"*) that organically push wounded units into Double-Stress `Fodder` death without being unconditional hard removal.
- **5. Tempo & Information Posture:** Deceptive, grinding mid-to-late tempo. **Hidden Identity** *(foil to Aquatic's Hidden Destination)*. Card flow via **Decompose Recursion / Composting** (treating Decompose as a resource/second hand). Holds Energy open late to threaten `Ambush`.
- **6. Defining Mechanical Blind Spots:**
  - **Weak Raw Forage Ceilings** (loses honest stat wars if bluffs are called).
  - **No `Braced X` & No Cleanse / Chain Protection** (recycles losses instead of preventing them; tethered `Ambush` hosts snap easily).
  - **No `Abundant`, No `Pack`, No `Swift` Rush.**
  - **Dependency / Setup Tax** (Parasites need rival Hosts; Saprophytes/finishers need Stressed boards).

---

### Aspect 4/5: Arid (`A`) — *The Crucible of Scarcity*
- **0. North Star:** Urgency, high-risk thermal burst, harsh scarcity Stax, and "life finds a way" grit. *Strike before anyone else is set up, dry out the battlefield with heat and scarcity, and squeeze Biomass out of every clash and scrap.*
- **1. Food-Web Geometry:** **Lean, Fragile, Low-to-the-Ground Pyramid.** Runs fast `1-Socket` speedsters balanced by structural downsides (e.g., *Jerboa*: `0` Predator Sockets) and lean `1A + 1◇` Prey. Solves late-game slots via aggressive `Displace` / `Apex Displace`, self-burn turnover, and Epoch III **"Thriving in Scarcity"** (living directly off `Peat`/`Fodder` and harsh boards). Solitary, fast, high-Threat Predators (zero `Pack`).
- **2. Rule-Breaking License:**
  - Primary home of **`Swift`** (bypassing `Acclimating` to grab Gen 2–3 Niches and First-into-Slot bonuses) & **`1-Socket` Speedsters** (with real downsides).
  - Primary home of **Thermal Burst** (stressing own Healthy Plants for immediate `+1A/+2A` Energy) paired with secondary **Scorched-Earth `Nomadic`** (migrating off your own burned/Parched Plants!).
  - Primary home of **`Scavenge`** (scoring Biomass even on Niche losses) & **Predation Burn / Extra Hunt Bounties**, plus secondary **`Gorge`**.
  - Primary home of **`Parch` & Resource/Scarcity Stax** (drying out Flora/Energy and Dusk heat Weather like *Sandstorm* that threatens Double-Stress Death) + shared primary **`Weathered`** to break parity.
  - Epoch III **Scarcity Grit** (docking on `Peat` / thriving on barren or empty-hand boards).
- **3. Niche & Scoring Axis:** Early Gen 2–3 Niche grabs, First-into-Slot bonuses, relentless chip via `Scavenge`, and high-Threat Predator Hunt Bounties/Burn before slower engines stabilize.
- **4. Interaction Pattern:** Proactive hostility — `Parch` economy squeezes, symmetrical Heat Weather pushing wounded Prey into Double-Stress Death, and fast Threat forcing opponents onto the back foot.
- **5. Tempo & Information Posture:** Hyper-proactive, open, telegraphed first-mover aggro/tempo. Spends Energy aggressively up front. **Weakest net card draw in the game** (frantic rummaging/impulse only).
- **6. Defining Mechanical Blind Spots:**
  - **Worst Net Card Advantage / Draw** (runs dry fast in long matches without a paired Aspect).
  - **No Cleanse & No `Braced X`** (`Weathered` only protects against Weather/`Parch`, never combat Scare or Decay).
  - **No `Abundant` Flora & No `Pack`.**
  - **Self-Inflicted Chain Fragility** (Thermal Burst temporarily leaves own units `UNFED`).

---

### Aspect 5/5: Frigid (`F`) — *The Glacial Bastion*
- **0. North Star:** Stoic endurance, glacial tempo Stax, patient Initiative mastery, and punishing polar apexes. *Freeze the pace of the match with lockouts and blizzards, absorb incoming Threat with `Braced` phalanxes, and dominate late through patience and retaliation.*
- **1. Food-Web Geometry:** **Compact, Fortified, Immovable Armored Core.** Fewer, durable, defensive-tall Prey (*Musk Ox*, *Walrus*, *Adélie Penguin*) that stay relevant from early to late game — immovable walls rather than wide floods (`V`) or mobile solo sweepers (`Q`). Topped by punishing Polar Apex Predators plus secondary **`Pack`** (*Arctic Wolves*).
- **2. Rule-Breaking License:**
  - Exclusive primary home of **`Braced X`** (reduces incoming Predator Threat on this Prey by `X`, shielding Frigid phalanxes from Dusk Scare and Double-Stress Death).
  - Primary home of **Glacial Tempo Stax & Lockouts** (*Glacier Seal* sealing a Niche/Slot, Freeze/Exert disruption, symmetrical Blizzard friction) + shared primary **`Weathered`** to break parity.
  - Primary home of **Clash Punishment** (*Snow Leopard* — breaking the "defeated Predator goes unscathed" rule by Stressing the losing opposing Predator, threatening Double-Stress Death!).
  - Primary home of **Pass-First / Initiative & Hibernation Payoffs** (*Winter Reserve*, *Hibernation Den* — earning draw, Cleanse, or buffs by passing early / sheltering).
  - Secondary **`Pack`** Predators.
- **3. Niche & Scoring Axis:** Shrinking the map (sealing one Niche/Slot) so opponents must collide with Frigid's fortified lane, winning cleanly behind `Braced X` Prey walls, and cashing **Uncontested Niche** payoffs (*Glacial Dominance*).
- **4. Interaction Pattern:** Symmetrical Tempo Stax, choke-point lockouts, and brutal combat retaliation (Clash-Stressing Predators, blanking AoE Scare).
- **5. Tempo & Information Posture:** Deliberate, open, patient control. **Masters of Hard Passing First** to seize Initiative and trigger restraint-gated card advantage (*Winter Reserve*).
- **6. Defining Mechanical Blind Spots:**
  - **Zero Tempo Acceleration & Worst Mobility** (NO `Swift`, NO `1-Socket` rush, NO `Drift`, NO `Nomadic`, NO burst Energy).
  - **No `Abundant` Flora & Poor Multi-Niche Width** (struggles against 2–3 open Niches without Lockout).
  - **No Direct Biomass Burn / Siphon / `Scavenge`** (must win Niches cleanly; vulnerable to early Biomass deficits).
  - **Vulnerable to Non-Threat Disruption** (`Braced X` blocks Predator Threat only — still vulnerable to `Parch`, Parasites, and non-combat Decay).

---

## 4. Keyword & Rule-Break Allocation Matrix

`P` = Primary · `S` = Secondary · `—` = Blind Spot / Off-Pie

| Mechanic / Rule-Break | `V` Verdant | `Q` Aquatic | `U` Umbral | `A` Arid | `F` Frigid |
|---|:---:|:---:|:---:|:---:|:---:|
| **`Abundant` Flora** *(2 Sockets)* | **P** | — | — | — | — |
| **Constructed Niches** | **P** | — | — | — | — |
| **Cleanse / Healing** | **P** | **S** *(Rehydrate)* | — | — | **S** *(Hibernate)* |
| **Defensive Ward Predators** *(`0–1T`)* | **P** | — | — | — | — |
| **`Drift` & Friendly Recall** | — | **P** | — | — | — |
| **Lone Giant / 3-Socket Apex Prey** | — | **P** | — | — | — |
| **Sheltered Supports & Omni-Water Fixing** | — | **P** | — | — | — |
| **`Pack` Predators** | **P** | **P** | — | — | **S** |
| **`Nomadic`** | — | **P** *(dodge)* | — | **S** *(scorched earth)* | — |
| **`Gorge`** *(over cap on win)* | — | **P** | — | **S** | — |
| **`Ambush`** *(hidden from hand)* | — | — | **P** | — | — |
| **Invasive Parasites** *(rival sockets)* | — | — | **P** | — | — |
| **Saprophytes & Death/`Fodder` Harvest** | — | — | **P** | — | — |
| **Conditional Wounded Finishers & Siphon** | — | — | **P** | — | — |
| **`Swift` & `1-Socket` Speedsters** | — | — | — | **P** | — |
| **Thermal Burst** *(stress own Plant)* | — | — | — | **P** | — |
| **`Scavenge` & Predation Burn** | — | — | — | **P** | — |
| **`Parch` & Resource Stax** | — | — | — | **P** | — |
| **`Weathered`** *(Weather/`Parch` proof)* | — | — | — | **P** | **P** |
| **`Braced X`** *(reduce Threat by `X`)* | — | — | — | — | **P** |
| **Niche/Slot Lockout & Glacial Stax** | — | — | — | — | **P** |
| **Clash-Stressing Defeated Predators** | — | — | — | — | **P** |
| **Pass-First / Initiative Payoffs** | — | — | — | — | **P** |
| **Weather: Clear Skies / Canopy Shelter** | **P** | — | — | — | — |
| **Weather: Forecast Steering (`Jet Stream`)** | — | **P** | — | — | — |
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
