# Phase 1 Round 2 — Cross-Aspect Adversarial Card Pool Audit (Umbral `U`)

> **Auditor:** Umbral (`U`) Aspect Advocate & Lead Designer  
> **Scope:** Adversarial first-principles audit of Verdant (`V`), Aquatic (`Q`), Arid (`A`), and Frigid (`F`) Mono-Aspect Core Pools (`64` rival cards)  
> **Evaluation Anchors:** [GDD.md v1.1](../../GDD.md) · [ASPECT_PIE.md v1.1](../../ASPECT_PIE.md) · [EXECUTIVE.md](../EXECUTIVE.md) (`P0-01`–`P0-08` & 4 Adaptation Hard Bans)

---

## 1. Audit of Verdant (`V` — `POOL_VERDANT.md`)

### A. Pie-Bleed, Blind-Spot & Precedent Violations
1. **Cleanse Saturation (`25%` of Mono Pool! — `P0-06` Spirit Breach):** Verdant packed Cleanse onto **4 distinct cards**—`Morning Dew` (`1V` Event), `Root Reclamation` (Mode 2 Cleanse + Draw), `Pollen Bloom` (free Clear-Skies ETB Cleanse on Weather!), and `Silverback Guardian` (free ETB Cleanse on Apex Ward!). Even though each is technically single-target and one-shot, stapling free Cleanse onto Weather and Predators Verdant was already casting creates de facto anti-Stress saturation—blanking Umbral's Double-Stress & `Cordyceps Tendril`, Arid's `Parch`, and Frigid's Clash-Stress almost every Generation. **Fix:** Cut Cleanse to **2–3 intentional slots max** (strip the free ETB Cleanse off `Pollen Bloom` and/or `Silverback Guardian`).
2. **`Cathedral Redwood` (`2E`, Enters Ready, `+2E`, `Abundant` — Megaflora Parity Outlier):** Every other Aspect's Megaflora (`Giant Kelp`, `Ancient Permafrost Pine`, `Titan Corpse-Flower`) costs `1E` and **`entersExerted`** with `1` socket. `Cathedral Redwood` is **net-`0E` on Gen 6** (costs `2E`, immediately Exerts for `+2E`!) while simultaneously opening **`2V` Sockets (`Abundant`)** and permanently generating `+2E` thereafter. **Fix:** Either make it `entersExerted` (at `1E`) or cost `3E` so Gen 6 Megaflora actually pays real tempo.
3. **`Timber Wolf` (`2E`) + `Canopy Owl` (`0T` Ward) Offensive Loophole (`P0-07d`):** `Timber Wolf` (`2E`, `2T`) gains `+1T` beside *any* friendly Predator—including `1E` `0T` `Canopy Owl`, turning a `0T` defensive Ward into a `3T` Pack II hunter on Gen 4–5 (and two `Timber Wolves` hit `6T` in Pack II, beating Pack III Apexes!). **Fix:** Trigger `+1T` only beside another **`Pack`** Predator (or cost `Timber Wolf` at `3E`).

### B. Most Oppressive / Least Fun-to-Play-Against Pattern
- **`Silverback Guardian` (`1T` / Ward 3 + ETB Cleanse) + `Primeval Climax` (`+2B`/Gen) + 4-Card Cleanse Wall:**
  - *Concrete Scenario (Gen 6–7):* Verdant plays net-`0E` `Cathedral Redwood`, `Silverback Guardian`, and `Primeval Climax`. On Gen 7, Umbral drops its marquee Pack III Apex **`Nocturne Shrike`** (`4E`, exiles 3 Discard → `5T`) into Verdant's main lane: `Silverback` absorbs `1T` Clash + `3` Ward → only `1T` leaks onto Verdant's `3–4F` flock (`0` Overwhelms, `0` Hunt Bounty, `0` `Steal 1`, `0` Stress). If Umbral casts `Festering Wound` in Daylight to Stress 1 Exposed Prey and turn off `Primeval Climax`, Verdant effortlessly wipes it with any of its 4 Cleanse cards (e.g., `1V` `Morning Dew`) and collects **BOTH `Understory Canopy` (`+draw 1`) AND `Primeval Climax` (`+2B`)** on top of sweeping 2–3 Niches!
  - *Fix:* Trim Cleanse density to 2–3 cards so a single Daylight Stress actually threatens `Primeval Climax` and `Understory Canopy`.

### C. Power Outliers & `V+U` Cross-Biome Check
- **`V+U` (*Mycelial Understory*) Check:** Verdant's honest `P0-06` compliance on `Root Reclamation` (`2E` one-shot `entersExerted`) makes `Dam-Building Beaver` (`Displace`) + `Burying Beetle` (`Perish` → `Fodder`) + `Root Reclamation` a **fair, rewarding engine** with zero degenerate ramp!
- **Rules Edge Case on `Dam-Building Beaver` (*The Timber Pond*):** Text says *"If this becomes Stressed, `Unfed`, or leaves play, The Timber Pond collapses **at Dusk**."* Clarify that it **collapses immediately** (returning any committed Creatures Home without scoring that Niche), otherwise Daylight `Parch` or `Festering Wound` fails to deny *this* Generation's Pond!

### D. Complexity & Pack-I Bloat Flags
- Pack I is **exemplary**—all 5 cards parse instantly. Minor Pack II trim: removing Clear-Skies ETB Cleanse from `Pollen Bloom` fixes both 2-clause bloat and Cleanse saturation.

### E. Top 2 Favorite Keeper Designs
1. **`Dam-Building Beaver`** (Pack II) — Iconic 3rd-Niche map engineering on a fragile `2F` body with constructive `Displace` that makes `V+U`, `V+Q`, and `V+A` sing.
2. **`Banyan Sapling`** (Pack I) — `0E`, `Abundant`, `entersExerted` is textbook Gen 1–4 socket-curve design with crisp `Parch` counterplay.

---

## 2. Audit of Aquatic (`Q` — `POOL_AQUATIC.md`)

### A. Pie-Bleed, Blind-Spot & Precedent Violations
1. **Stackable Global Solo-Prey `+1F` Auras Shattering `P0-03` Ceilings (`High Tide` + `Cleaner Wrasse` + `Pelagic Mastery`):**
   - Aquatic printed **THREE stackable `"solo Prey has +1F"` buffs** (`High Tide`, `1E` `Cleaner Wrasse`, `Pelagic Mastery`)!
   - *Gen 4–5 Math:* `Leatherback Voyager` (`4F` solo) + `Cleaner Wrasse` (`+1F`) + `High Tide` (`+1F`) = **`6F` + `Drift` + `Gorge 1` in Epoch II**, shattering `P0-03`'s `4F` Pack II Lone Giant cap!
   - *Gen 6–7 Math:* `Blue Whale` (`6F`) + `Cleaner Wrasse` + `Pelagic Mastery` + `High Tide` = **`9F` + `Drift` + `Gorge 2`**—utterly destroying the Council's deliberate `P0-03` nerf capping Blue Whale at `6F` so `4–5T` Apexes can dent it!
   - Furthermore, **`Cleaner Wrasse`** (`1E`, `1-Socket`, `0F`, Cannot Contest) sits permanently Sheltered at Home—immune to Predator Threat AND Umbral's `Exposed`-only Stress—delivering *both* an ETB Cleanse AND a permanent global `+1F` aura (`P0-05` violation of `"strictly fixing/scouting/support"`). **Fix:** Replace `Cleaner Wrasse`'s `+1F` aura with `Scout 1` or `1★` fixing, and strip `+1F` off `Pelagic Mastery` (Adaptation Hard Ban #4 creep—let it grant strictly `Drift` + `Gorge 1` floor!).
2. **`Hammerhead Shark` (`2E`, `3T`, `Drift`, `Nomadic`) Undercosted & Overloaded (`P0-03`):** Every other Aspect's Pack II `3T` Predator costs **`3E`** (`Trapdoor Huntsman`, `Caracal Striker`, `Snow Leopard`). `Hammerhead Shark` costs **`2E`** (`1Q+1◇`), trivially reaches `3T` (with `Krill Swarm` or `Cleaner Wrasse` Sheltered), AND gets **BOTH `Drift` AND `Nomadic`**! **Fix:** Price at **`3E` (`2Q+1◇`)** and drop `Nomadic` (or cap at `2T`).
3. **`Tidal Surge` (`1E`) Triple-Mode Undercosted Escape Hatch (`P0-06`):** `1E` for Cleanse OR pulling an *already-committed* Prey out of a Niche into `Drift` Currents OR Flush Forecast + Scout 2! Yanking a committed Prey out of a Niche for `1E` after the opponent committed an `Ambush`/`Swift` Predator wrecks Daylight commitment chicken—and gives Aquatic Secondary Cleanse *two* cheap `1E` Cleanse cards (`Cleaner Wrasse` + `Tidal Surge`). **Fix:** Cost at **`2E`** and restrict Mode 2 to **Home only** (or drop Mode 1 Cleanse).

### B. Most Oppressive / Least Fun-to-Play-Against Pattern
- **`Pelagic Mastery` + `Cleaner Wrasse` (`Q+F` Un-Killable Drifting Mammoth / `9F` Whale):**
  - *Concrete Scenario (Gen 6–7):* In `Q+F`, Aquatic has `1E` `Cleaner Wrasse` tucked untouchably at Home (`0F`, never Exposed) and casts `Pelagic Mastery`. On Gen 7, Frigid commits **`Woolly Mammoth`** (`4F / Braced 3` → **`6F / Braced 3 / Gorge 1 / Drift`**!) into Currents! No Predator can dent `6F / Braced 3`, `Drift` dodges unfavorable lanes, and Umbral can't touch `Cleaner Wrasse` with `Festering Wound` or `Reaper's Toll`. Even in mono-`Q`, a `8–9F` `Drift` Whale ignores `5T` Apexes effortlessly.
  - *Fix:* Strip `+1F` from BOTH `Cleaner Wrasse` and `Pelagic Mastery`!

### C. Power Outliers & `Q+U` Cross-Biome Check
- **`Orca Matriarch` (`4E`, `4T`, `Pack`, free ETB Unanchored Bounce, Pod `+1F`):** Over-pushed relative to solitary `4E` Apexes (`Nocturne Shrike`, `Martial Eagle`, `Polar Bear`). Getting `4T`, `Pack` (pairs with `1E` `Orca Outrider` for `6T`!), a free `2E` `Riptide` ETB Bounce, AND a `+1F` aura demands **zero setup**. **Fix:** Drop base stats to **`3T`** (honoring `Pack` Predators' lower solo Threat) OR gate the ETB Bounce on controlling another Predator / `Displace`.
- **`Q+U` (*Abyssal Trench*) Check:** Big applause for explicitly writing `(without Ambush)` on `Tidal Surge`, `Jet Stream`, and `Pelagic Mastery` (`P0-07`)! `Krill Swarm` (`Perish: Draw 1` + `1★` Pred Socket) + `Mycelial Network` and `Blue Whale` (`Displace`) + `Burying Beetle` feel **amazing** and fair.

### D. Complexity & Pack-I Bloat Flags
- Pack I is remarkably clean! Only Pack II–III flags: `Tidal Surge` (3 crammed modes at `1E`) and `Jet Stream` Weather (verify Daylight movement cannot yank an already-committed Prey *out* of a Niche after the opponent Hard Passed!).

### E. Top 2 Favorite Keeper Designs
1. **`Krill Swarm`** (Pack I) — `1E`, `1★` Predator Socket, `Perish: Draw 1` is pure ecological genius and 4-Biome glue.
2. **`Blue Whale`** (Pack III) — `3-Socket`, `0`-Pred-Socket, `6F`, `Drift`, `Gorge 2`, `Displace` + Forecast Flush is an unforgettable Epoch III climax (once the stackable `+1F` auras are pruned!).

---

## 3. Audit of Arid (`A` — `POOL_ARID.md`)

### A. Pie-Bleed, Blind-Spot & Precedent Violations
1. **`Alkali Saltpan` (`0E` Pack II Megaflora!) — Free Energy Ramp Outlier:** Every other Aspect's Megaflora costs `1E–2E` (`Giant Kelp`, `Ancient Permafrost Pine`, `Titan Corpse-Flower`, `Cathedral Redwood`). Giving the aggro Aspect a **`0E` `+2A` Megaflora** in Pack II—on top of `0E` `Solar Surge` AND `Sun-Cracked Scrub` (`0E` Pack I Flora that *also* becomes `+2E` at `≤2` cards!)—floods Arid with effortless Energy! **Fix:** Price `Alkali Saltpan` at **`1E` (`1A`)** and strip the `+2E` Megaflora passive off `0E` Ready Pack I `Sun-Cracked Scrub`.
2. **`Martial Eagle` (`+2B` Overwhelm + `+1B` Hunt Bounty = `+3B` Above-Cap! + Consolation Clash Burn — `P0-06` Breach):**
   - Look at the real Gen 1–6 clock: `Dune Jerboa` (`2B` Gen 2) → `Pronghorn` (`5B` Gen 3) → `Sidewinder` + `Jackal` (`10–11B` Gen 4) → `Caracal Striker` (`3T` `Swift`, `+1B` Burn + `1` Hunt Bounty = `18–19B` Gen 5!) → **`Martial Eagle`** (`4T` `Swift` `Apex Displace`, `+2B` Burn + `1` Hunt Bounty = **`+3B` Above-Cap** → **`26–27B` on Gen 6 BEFORE rivals' Pack III Apexes even wake up!!**).
   - Worse, giving `Martial Eagle` **`+1B` consolation Burn even when blocked from Overwhelming** punishes Verdant's `Silverback Guardian` and Frigid's `Woolly Mammoth` for successfully blocking it!
   - **Fix:** Cap `Martial Eagle` at **`+1B` on Overwhelm** (total `+2B` with Hunt Bounty, matching `P0-06` parity!) and **remove the consolation Clash Burn** so Wards and `Braced 3` genuinely stop Arid's Burn!
3. **`Red-Dust Haboob` (Pack III Weather) Clones `New Moon` Asymmetrically + 2-Gen Auto-Execution:** Combining **asymmetric `-1F`** (cloning Umbral's `New Moon` while `Weathered` ignores it!) **AND** 2 consecutive Dusks of board-wide End-of-Dusk execution on every Sheltered Stressed non-`Weathered` Creature is wildly overstuffed for `3E`. **Fix:** Drop the `-1F` clause OR stamp `Red-Dust Haboob` with native **`Lingering`** (1 dramatic Dusk, unextendable per `GDD.md §7`!).

### B. Most Oppressive / Least Fun-to-Play-Against Pattern
- **`Martial Eagle` (`Swift` `Apex Displace` off `Sidewinder Stalker` → Daylight `Perish: Parch`) + `Red-Dust Haboob`:**
  - *Concrete Scenario (Gen 6):* You prepped `Silverback Guardian` or `Woolly Mammoth` on Gen 5 specifically to weather Arid's Gen 6 Apex. On Gen 6 Daylight, Arid casts `Martial Eagle` (`Apex Displace` killing `Sidewinder Stalker`): `Sidewinder`'s Post-Dock `Perish: Parch` fires **immediately in Daylight**, snapping your Exerted Flora and turning your blocker `Unfed`—then `4T` `Swift` `Martial Eagle` immediately sweeps for `8B` (winning on Gen 6 before your Pack III Apex un-acclimates!). And even if you kept your anchor Flora un-Exerted and stopped the Overwhelm, `Martial Eagle` *still* burns you for `+1B`!
  - *Fix:* Cap `Martial Eagle` at `+1B` Overwhelm (zero Clash consolation Burn) and give `Red-Dust Haboob` native `Lingering` (no `-1F`).

### C. Power Outliers & `A+U` Cross-Biome Check
- **`A+U` (*Nocturnal Desert*) Check:** `Solar Surge` waking Umbral Saprophytes (`Marrow Millipede` → `3F`!) and `Collared Peccary` (`Displace`) cracking `Burying Beetle` / `Death-Cap Hopper` are **electric, fair synergies**. Watch `Sidewinder Stalker` (`2E`, `Perish: Parch`) + `Mycelial Network` (`1/Gen` Sacrifice + Recur): recurring `Sidewinder` every turn via `Mycelial Network` costs `2E` + 2 exiled Discard cards + 1 Prey socket, so finite Compost prevents infinite `Parch` locks—healthy and high-skill!

### D. Complexity & Pack-I Bloat Flags
- **`Sun-Cracked Scrub` (Pack I Flora):** Lean-hand `≤2` Megaflora passive adds unnecessary Pack I text/tracking and sneaky early ramp—simplify to a clean `0E` Ready `+1A` workhorse.
- **`Gemsbok Charger` (Pack III Prey):** 3 keywords (`Nomadic`, `Gorge 1`, `Perish`) + a 2-part `Perish` trigger (`+1T` Frenzy + Daylight Impulse 1) = 4 separate mechanics on one Prey. Trim either `Gorge 1` or Impulse 1!

### E. Top 2 Favorite Keeper Designs
1. **`Solar Surge`** (Pack I Event) — Nine words of perfection connecting Thermal Burst, `Weathered`, `Nomadic`, Umbral Saprophytes, and starving `Invasive` Parasites.
2. **`Scorching Drought`** (Pack II Weather) — *"3rd+ non-`Weathered` Flora Exert `Parch`es"* is peak interactive, skill-testing resource Stax.

---

## 4. Audit of Frigid (`F` — `POOL_FRIGID.md`)

### A. Pie-Bleed, Blind-Spot & Precedent Violations
1. **Stacking *Glacial Dominance* (`Whiteout Blizzard` `+1B` + `Permafrost Reign` `+2B` = `+3B` Above-Cap! — `P0-06` Breach):**
   - Look at the rules text of `#11 Whiteout Blizzard` (`+1B`, max 1/Gen) and `#16 Permafrost Reign` (`+2B` + free `Linger`, max 1/Gen): **nothing stops them from stacking on the same Niche!**
   - *Gen 6–7 Math:* Frigid casts `Whiteout Blizzard` + `Permafrost Reign`, wins Niche 1 cleanly → `6` Pool + `1` Hunt Bounty + **`1` Blizzard** + **`2` Permafrost Reign** = **`10` Biomass in ONE Niche**, and `Permafrost Reign` **free-`Linger`s `Whiteout Blizzard`** to do it again next Gen! That cleanly breaches `P0-06`'s `+2B` Pack III Above-Cap ceiling.
   - **Fix:** Add explicit non-stacking wording (*"max `+2` total Glacial Dominance Biomass per Generation"*) OR drop the `+1B` from `Whiteout Blizzard` (making `Whiteout Blizzard` purely climate tax + a small non-Biomass Utility bonus, leaving `Permafrost Reign` as Frigid's clean `+2B` closer!).
2. **`Polar Vortex` (Pack III Weather) + `Linger` = 3-Generation Global 2-Creature Prison Lock:**
   - Capping non-`Weathered` opponents to **at most `2` Exposed Creatures globally across ALL Niches & Currents** for **3 straight Generations** (Fresh 2 Dusks + `Linger` via `Musk Ox`/`Permafrost Reign`!) completely locks out Verdant (`0` `Weathered` — shuts off multi-Niche play, `Understory Canopy`, and `Primeval Climax`!) and Umbral (`0` `Weathered` — cannot even pair 2 `Ambush` Prey + 1 Predator!) while Frigid's `Weathered` `Polar Bear` and `Tundra Caribou` bypass the cap completely.
   - **Fix:** Change `Polar Vortex` to **"at most `2` non-`Weathered` Creatures *per Niche*"** (stops wide single-lane floods while keeping 2-Niche play alive!) **OR** stamp `Polar Vortex` with native **`Lingering`** (1 dramatic Dusk, unextendable!).
3. **`Boreal Spruce` (`0E` Ready Pack I Flora) Breaks `P0-03` Pack I `≤2F/B1` Stat Ceiling:**
   - Giving a Prey docked on `0E` Ready `Boreal Spruce` **`+1F` in a Named Slot** turns `1E` `Dall Ram` into **`3F / Braced 1`** on Gen 3 (and `Tundra Caribou` into **`4F / Weathered`** in Pack I!), sneaking past `P0-03`'s strict `≤2F/B1` Pack I cap for `0E` tempo cost.
   - **Fix:** Add **`entersExerted`** to `Boreal Spruce` (paying real Gen 1–2 tempo for its Named-Slot bonus) OR make it a clean vanilla `0E` Ready Flora.

### B. Most Oppressive / Least Fun-to-Play-Against Pattern
- **`Polar Vortex` (3-Gen Global 2-Creature Cap) + `Glacier Seal` + `Permafrost Reign` (`+3B` Stacking):**
  - *Concrete Scenario (Gen 6–8):* Frigid casts `Polar Vortex` (Fresh) and `Linger`s it on Gen 7 via `Musk Ox` / `Permafrost Reign`, capping non-`Weathered` Umbral or Verdant to **2 Exposed Creatures total** across Gen 6–8 while sealing Niche 2 with `Glacier Seal` and parking `Woolly Mammoth` (`4F/B3`) + `Polar Bear` (`5T` `Weathered` Clash-Stress!) in Niche 1. Opponents can neither flank Niche 2 nor deploy enough bodies to contest Niche 1, turning Epoch III into a 3-turn lock while Frigid harvests `9–10B` per lane.
  - *Fix:* Change `Polar Vortex` to **`per Niche`** (or native `Lingering` 1-Dusk) AND cap *Glacial Dominance* strictly at `+2B/Gen` non-stacking.

### C. Power Outliers & `F+U` Cross-Biome Check
- **`F+U` (*Permafrost Cavern*) Check:** `Snow Leopard` / `Polar Bear` (Clash-Stress + `Displace`) paired with Umbral's `Festering Wound`, `Reaper's Toll`, and `Perish` Creatures (`Burying Beetle`, `Marrow Jackal`, `Spore-Crown Stag`) is **phenomenal, high-effort synergy**—no nerf needed once `Polar Vortex` and Dominance stacking are fixed!
- **Friendly Parity Note (`Arctic Wolf`):** Frigid priced its `P0-01` `1-Socket` `1T` `Pack` Scout (`Arctic Wolf`) at `2E`, while Aquatic priced its identical `Orca Outrider` at `1E`—recommend aligning both at `1E` (or both at `2E`).

### D. Complexity & Pack-I Bloat Flags
- Pack I is very crisp (`Dall Ram`, `Tundra Caribou`, `Permafrost Lichen`, `Hoarfrost Shell` all sing!). Minor Pack II trim: tighten `Glacier Seal` Mode 2's 3-clause prose (*Exert Flora or freeze Named Slot + optional Linger*).

### E. Top 2 Favorite Keeper Designs
1. **`Musk Ox`** (Pack II Prey) — `3F / Braced 2` + Sheltered `Exert: Linger` is one of the smartest "One Line, Three Ripples" designs in the entire Core Set!
2. **`Winter Reserve`** (Pack II Adaptation) — Clean 1-sentence Pass-First + Sheltered draw engine that makes Hard Passing first genuinely thrilling.

---

## 5. Summary: Umbral's Top 4 Cross-Pool Priority Flags for Executive Director

1. **Aquatic (`Q`) Stackable Global Solo-Prey `+1F` Auras (`Cleaner Wrasse` + `High Tide` + `Pelagic Mastery`):** Breaks `P0-03` ceilings violently (`6F` Pack II `Leatherback`, `8–9F` `Blue Whale`, `6F/B3/Drift` `Woolly Mammoth` in `Q+F`), while `1E` `Cleaner Wrasse` hides untouchably at Home giving a permanent `+1F` aura + ETB Cleanse. *Strip `+1F` off `Cleaner Wrasse` and `Pelagic Mastery`, and push `Hammerhead Shark` from `2E → 3E`.*
2. **Frigid (`F`) Stacking *Glacial Dominance* (`+3B` Above-Cap) & 3-Gen Global `Polar Vortex` Lock:** `Whiteout Blizzard` (`+1B`) + `Permafrost Reign` (`+2B` + free `Linger`) stack to `10B` in one lane (`P0-06` breach), while `Linger`ing a global 2-Creature cap (`Polar Vortex`) locks non-`Weathered` `V` & `U` out of Epoch III for 3 Gens. *Make Dominance non-stacking (`+2B` max) and change `Polar Vortex` to `"2 per Niche"` (or native `Lingering`).*
3. **Arid (`A`) Gen 6 `Swift` Burn Clock Compression (`Martial Eagle` `+3B` Total Above-Cap + Consolation Clash Burn) & Free Energy (`0E` `Alkali Saltpan` + `0E` `Sun-Cracked Scrub`):** Stacking `+2B` Overwhelm + `+1` Hunt Bounty (`+3B`) + `Sidewinder` `Perish: Parch` closes games on Gen 6 before rival Pack III Apexes wake up, while Clash consolation Burn invalidates `Silverback` & `Braced 3`. *Cap `Martial Eagle` at `+1B` Overwhelm (zero Clash consolation Burn), price `Alkali Saltpan` at `1E`, simplify `Sun-Cracked Scrub`, and stamp `Red-Dust Haboob` native `Lingering` (no `-1F`).*
4. **Verdant (`V`) 4-Card Cleanse Saturation (`25%` of Mono Pool) & Net-`0E` Ready `Cathedral Redwood`:** Free ETB Cleanse riders on `Pollen Bloom` and `Silverback Guardian` alongside `Morning Dew` and `Root Reclamation` drown Stress/Parasite strategies, while `Cathedral Redwood` is the only Megaflora entering Ready at net-`0E` with `Abundant`. *Trim Cleanse to 2–3 dedicated cards, add tempo cost to `Cathedral Redwood`, clarify `Beaver` Pond collapses immediately on Daylight disruption, and restrict `Timber Wolf`'s `+1T` to `Pack` partners.*
