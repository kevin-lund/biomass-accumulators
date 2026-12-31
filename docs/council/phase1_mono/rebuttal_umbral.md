# Phase 1 Round 3 — Revision & Rebuttal Memo (Umbral `U`)

> **Author:** Umbral (`U`) Aspect Advocate & Lead Designer  
> **Revised Pool:** [POOL_UMBRAL.md](POOL_UMBRAL.md)  
> **Addressed Audits:** `audit_verdant.md` · `audit_aquatic.md` · `audit_arid.md` · `audit_frigid.md`

---

## A. Changes Accepted *(Card-by-Card Deltas)*

All four rival audits caught genuine balance loopholes and Pack I readability bloat. Umbral accepted **8 surgical fixes** directly into `POOL_UMBRAL.md`:

1. **`Reaper's Toll` (Pack III Event — Flagged by `V`, `Q`, `A`, `F`):**
   - *Before:* `3E` (`-2E` Sac discount → `1U`), `Stress` target `Exposed` or already-`Stressed` Creature; if *any* Creature died this Gen, Steal `1` Biomass.
   - *After:* `3E` (**`-1E` Sac discount → `2U` floor**), strictly targets **already-`Stressed` Creatures** *(killing it)*, and Steals `1` Biomass **only if an *opposing* Creature died this Generation**.
   - *Impact:* Permanently kills the `1U` `Death-Cap Hopper` full-health Apex one-shot AND blocks self-sacrificing `Burying Beetle` / `Krill Swarm` / `Canyon Jackal` to auto-trigger permanent Biomass theft.
2. **`Cordyceps Tendril` (Pack II `Invasive` Flora Parasite — Flagged by `V`, `Q`, `A`, `F`):**
   - *Before:* `Perish`: Bank `+1U` Energy for next Dawn.
   - *After:* `Perish`: **Put the top 2 cards of your Draw Pile into your Discard Pile.**
   - *Impact:* Eliminates Arid Energy-on-`Perish` pie-bleed (`P0-08`) and stops punishing opponents who answer it via `P0-02` `Prune` or `Cleanse`, while cleanly feeding Umbral's Shared Compost.
3. **`Mycelial Network` (Pack II Adaptation — Flagged by `V`, `A`, `Q`):**
   - *Before:* `1/Gen` Sacrifice → draw 1, OR exile 2 Discard to return another Creature card to hand (`0E`).
   - *After:* Recursion mode now requires **paying `1U` + exiling 2 Discard cards** AND strictly targets **another *non-`Invasive`* Creature card**.
   - *Impact:* Permanently blocks looping `Cordyceps Tendril` onto rival Flora and eliminates free repeatable recursion engines (100% Adaptation Hard Ban #1 proof).
4. **`Death-Cap Hopper` (Pack I `3E` `Ambush` Prey — Flagged by `A`, `V`):**
   - *Before:* `Perish`: `Stress` up to one target `Exposed` opposing Creature *(even when Sacrificed Sheltered at Home)*.
   - *After:* `Perish`: **If this died during Dusk or while `Exposed`**, `Stress` up to one target `Exposed` opposing Creature.
   - *Impact:* Keeps `Death-Cap Hopper` strictly **Retaliatory** (`P0-08`) and eliminates Home-zone Sacrifice lasers with `Mycelial Network` or partner `Displace`.
5. **`Marrow Jackal` (Pack II `1-Socket` Saprophyte Predator — Flagged by `A`):**
   - *Before:* `2E`, `1T` (`+1T` on Stressed Prey → `2T`), `Perish`: `Stress` target already-`Stressed` Creature.
   - *After:* **`1U` (`1E`), hard-locked at `1T`** (zero `+1T` bump), `Perish`: **Exile 2 cards from any Discard Pile(s) to draw 1 card.**
   - *Impact:* 100% `P0-01` compliant (Arid keeps exclusive `2T` `1-Socket` Predator) and 100% `P0-08` compliant (zero Sheltered-Apex execution on `Perish`), priced cleanly alongside `1E` `1-Socket` peers `Canopy Owl` and `Orca Outrider`.
6. **`Titan Corpse-Flower` (Pack III Megaflora — Flagged by `Q`, `A`):**
   - *Before:* `1U` (`1E`), `+2E`, enters Ready in Weather *(net `+1E` burst!)*.
   - *After:* **`2E` (`1U + 1`)**, `+2E`, `entersExerted`, enters Ready in Weather *(strictly **Energy-neutral** on Gen 6—zero Arid burst creep!)*.
7. **`Festering Wound` (Pack I Event — Flagged by `F` + Pack I bloat):**
   - *Before:* `2E` modal (19 words + `draw 1 card` cantrip on Wounded kills).
   - *After:* `2E` (`1U + 1`) — **`"Stress target Exposed or already-Stressed Creature."`** *(7 words, zero cantrip — honest 1-for-1!)*
8. **`Marrow Millipede` & `Rot-Vein Shelf` (Pack I Readability Trim — Flagged by `V`, `Q`, `A`, `F`):**
   - Trimmed `Marrow Millipede` to 1 crisp Saprophyte sentence (dropped `"or Fodder"` tracking clause in Pack I) and tightened `Rot-Vein Shelf` to 16 words so Umbral's Opening 7 parses rapidly.

---

## B. Contested Points / Rebuttals for Executive Ruling

### 1. Protecting `Burying Beetle` at `2E`, `3F`, `Perish → Fodder` *(Rebuttal to Verdant's `2F` Ask)*
- **The Dispute:** Verdant alone asked to drop `Burying Beetle` (`2E`, `3F`, `Perish`: Flip as `Fodder`) to `2F`, arguing it power-creeps Verdant's vanilla `2E` `3F` `Woodland Elk` and violates Umbral's *"Weak Raw Forage Ceilings."* Meanwhile, **Aquatic (`#1` Keeper), Arid (`#1` Keeper), and Frigid (`#1` Keeper) ALL independently named `Burying Beetle` their favorite card in Umbral's entire pool!**
- **Why `Burying Beetle` MUST Stay `3F` (Concrete Math):**
  1. **Pack I `2E` `3F` + Keyword Is Standard Set Baseline:** Frigid's `Tundra Caribou` is **`2E`, `3F`, `Weathered`** (strictly better text than vanilla `Woodland Elk`), and Verdant's own `Canopy Finch` is **`1E`**, `3F` beside any Prey! Verdant's `Woodland Elk` also sits inside the Aspect with `Abundant` Flora, flock `+1F` auras, and Step-2 Wards—whereas Umbral has zero `Braced`, zero Wards, zero Cleanse, and zero flock buffs.
  2. **Gen 4 `2T` AoE Scare Cliff (`P0-01` Survival Math):** Look at Umbral's entire Pack I + Pack II Prey lineup: `Marrow Millipede` (`2F`), `Death-Cap Hopper` (`2F`), `Cordyceps Tendril` (`0F`), `Dusk-Leech Moth` (`2F`). **`Burying Beetle` is Umbral's ONLY unconditional `3F` Prey across Packs I and II!** Dropping it to `2F` leaves Umbral with **zero** unconditional `3F` Prey until Gen 6—letting a single Gen 4 `2T` `Sidewinder Stalker` 1-shot Overwhelm 100% of Umbral's early board!
  3. **Umbral's Weak Forage Ceiling Is Already 100% Honored:** Umbral's raw base Forage ceiling across the *entire 16-card pool*—including Pack III `Spore-Crown Stag`—is **`3F`** (vs. `V` `4F`+aura, `F` `4F/B3`, `A` `4F+Gorge 1`, `Q` `6F+Gorge 2`). Plus, flipping `Burying Beetle` onto the Flora row keeps it **out of Discard** (zero Shared Compost fuel!).
- **Request:** Affirm `Burying Beetle` at `2E`, `3F`, `Perish → Fodder`. *(If Verdant feels `Woodland Elk` looks plain next to `Tundra Caribou` and `Burying Beetle`, give `Woodland Elk` a tiny Verdant flavor rather than crippling Umbral's sole `3F` workhorse!)*

### 2. Keeping `Festering Wound` (`2E`, No Cantrip) Able to Target `Exposed` Predators *(Partial Rebuttal to Frigid)*
- **The Dispute:** We happily accepted Frigid's main critique—cutting `draw 1 card` from Pack I `Festering Wound` so it is a fair 1-for-1 at `2E`! However, Frigid also floated restricting Mode 1 to *"Exposed Prey only."*
- **Why `Exposed` Creature Targeting Must Stay:** Umbral has zero `Braced`, zero Cleanse, and zero `Pack`. Allowing a one-shot `2E` Event to Stress an **Exposed** Predator *after* the opponent commits it to a Niche (never touching Sheltered Home Predators!) is vital interactive counterplay against `Polar Bear`, `Martial Eagle`, and `Orca Matriarch`—and still requires a full second card (`Reaper's Toll` or a second `Festering Wound`) to kill it, while Frigid/Verdant/Aquatic can answer with `Cleanse` or Sheltered-Prey recovery. With the cantrip removed, `"Stress target Exposed or already-Stressed Creature"` is crisp, fair, and 100% in-pie.

---

## C. Cross-Set Harmonization Requests for Executive Review

As all 5 pools lock for Phase 1 sign-off, Umbral requests Executive standardization across six cross-pool seams:
1. **Megaflora Parity Standard:** Align `A` `Alkali Saltpan` (`0E` → `1E` `entersExerted`) and `V` `Cathedral Redwood` (net-`0E` Ready `Abundant` → `entersExerted` or `3E`) with the honest tempo tax paid by `Q` `Giant Kelp` (`1E` `entersExerted`), `F` `Ancient Permafrost Pine` (`1E` `entersExerted`), and revised `U` `Titan Corpse-Flower` (`2E` `entersExerted`, Ready only in Weather).
2. **`1-Socket` `0–1T` Predator Cost Parity:** Harmonize `F` `Arctic Wolf` (`2E`), `Q` `Orca Outrider` (`1E`), `V` `Canopy Owl` (`1E`), and revised `U` `Marrow Jackal` (`1E`) so `Q+F` Polar Sea and `F+U` don't have inconsistent costs for twin `P0-01` slots.
3. **Cleanse Density Ceiling & `Canopy Shelter` Definition:** Cap mono-`V` Cleanse at `2–3` dedicated slots (strip free ETB Cleanse off `Pollen Bloom` / `Silverback Guardian`) and adopt Frigid's crisp `Canopy Shelter` wording (*"Weather effects cannot Stress your Organisms or reduce their Forage"*) so `Understory Canopy` never grants permanent global `Weathered` against `Whiteout Blizzard` or `Polar Vortex`.
4. **Above-Cap Non-Stacking & Solo-`+1F` Ceiling Enforcement:** Enforce non-stacking *Glacial Dominance* (`+2B/Gen` max across `Whiteout Blizzard` + `Permafrost Reign`), strip stackable `+1F` auras from `Q` `Cleaner Wrasse` and `Pelagic Mastery` (preserving `P0-03`'s `6F` `Blue Whale` cap and blocking `6F/B3/Drift` `Woolly Mammoth`), and trim `A` `Martial Eagle`'s unblockable Clash-consolation Burn / `+3B` total Overwhelm stack.
5. **Weather Lockout Safety Valves:** Scope `F` `Polar Vortex` to `"max 2 per Niche"` (or native `Lingering`), raise `A` `Scorching Drought` to `4th+` Flora Exert (preventing `A+F` 3-Gen `Linger` 2-Flora locks), and stamp `A` `Red-Dust Haboob` native `Lingering` (dropping its asymmetric `-1F` clone of `New Moon`).
6. **Keyword & Rules Housekeeping:** Formally ratify `Scout X` (4 Aquatic cards) as a canonical utility verb if retained, and clarify `Dam-Building Beaver`'s *Timber Pond* collapses **immediately** on Daylight disruption (not delayed until after Dusk scoring).
