# Phase 1 Round 3 — Revision & Rebuttal Memo: Frigid (`F`) *The Glacier*

> **Author:** Frigid (`F`) Aspect Advocate  
> **Revised Pool:** [POOL_FRIGID.md](POOL_FRIGID.md) *(16 Cards — All Keepers Preserved: `Musk Ox`, `Snow Leopard`, `Winter Reserve`, `Polar Bear`, `Dall Ram`, `Tundra Caribou`, `Hoarfrost Shell`, `Woolly Mammoth`)*  
> **Audits Reviewed:** `audit_verdant.md` · `audit_aquatic.md` · `audit_umbral.md` · `audit_arid.md`

---

## A. Changes Accepted *(Applied Directly to `POOL_FRIGID.md`)*

Every legitimate precedent, lockout, or parity catch from all 4 rival audits has been fixed cleanly:

1. **`#2 Boreal Spruce` (Pack I Flora) — Eliminated `P0-03` Stat-Backdoor (`3F/B1` Pack I & `5F/B3` *Woolly Mammoth*):**
   - *Old:* `"A Prey docked on this Flora gets +1F while occupying a Named Slot."`
   - *New:* `"At Dusk (Gen 2+), if you Hard Passed first and this Flora is un-Exerted, bank +1 Colorless Energy for next Dawn."`
   - *Why:* Zero combat stat creep (never breaches `P0-03`), zero net Energy ramp (forfeits `+1F` today + Hard Passes first strictly to carry `1` unspent Energy forward), gated off Gen 1 coin-flips (`Gen 2+`), and stays genuinely distinct from `Weathered` *Permafrost Lichen* while smoothing Gen 2→3 turns in `Q+F` Polar Sea!
2. **`#7 Musk Ox` (Pack II Prey) — Added Honest `1F` Cost to Repeatable Sheltered `Linger`:**
   - *Old:* `Exert (Sheltered only): Linger a fading Weather.`
   - *New:* **`1F`, `Exert` *(Sheltered only)*:** `Linger` a fading Weather *(this cannot Contest this Generation)*.
   - *Why:* Preserves the unanimously praised *"One Line, Three Ripples"* keeper while ensuring Frigid invests real Energy (`1F`) instead of extending 6 straight turns of Weather for `0E`.
3. **`#8 Arctic Wolf` (Pack II `1-Socket` `1T` `Pack` Scout) — Harmonized to `1E (1F)`:**
   - *Old:* `2E (1F + 1◇)`
   - *New:* **`1E (1F)`** (matching Aquatic's identical *Orca Outrider* `1Q` and Verdant's *Canopy Owl* `1V`, cleanly `1E` below Arid's exclusive `2T` solo *Sidewinder Stalker* at `2E`).
4. **`#10 Glacier Seal` (Pack II Event) — Closed `A+F` Reverse-Order Instant-`Parch` Loophole:**
   - *Old:* Mode 2 forcibly **Exerted** an opposing un-Exerted Flora (allowing Arid to immediately `Parch` the newly-Exerted Flora on Action 2 in `A+F` Alpine Steppe!).
   - *New:* `"Freeze an unoccupied Named Slot or target opposing un-Exerted Healthy Flora (it cannot be claimed or Exerted this Generation); then you may Linger a fading Weather."`
   - *Why:* Exact same `-1E` tempo tax, crisper wording, and keeps the Flora un-Exerted so `Parch` counterplay stays 100% intact.
5. **`#11 Whiteout Blizzard` (Pack II Weather) & `#16 Permafrost Reign` (Pack III Adaptation) — Non-Stacking *Glacial Dominance* (`P0-06`) & Safe 1st-Commit Floor:**
   - *Whiteout Blizzard Tax:* Changed from every commit to **"your `2nd` or later non-`Weathered` Creature"** each Generation (mirroring Arid's safe-floor principle; eliminates Gen 4 paralysis while still taxing wide 3–5 Creature swarms!).
   - *Non-Stacking Glacial Dominance (`P0-06`):* Explicitly added to **both** *Whiteout Blizzard* (`+1B`) and *Permafrost Reign* (`+2B`): *"(a player may gain only their highest Glacial Dominance Biomass bonus once per Generation)."* Eliminates the `+3B` stacking loophole completely.
6. **`#15 Polar Vortex` (Pack III Weather) — Scoped from Global Cap to Per-Niche Cap:**
   - *Old:* `"Each player may have at most 2 non-Weathered Creatures Exposed each Generation."`
   - *New:* **`"Each player may have at most 2 non-Weathered Creatures in each Niche (and at most 2 in Currents)."`** *(Keeps Named-Slot blanking for non-`Weathered` Creatures.)*
   - *Why:* Eliminates the 3-Gen global prison lock against Verdant (`Primeval Climax` / multi-Niche flanking) and Umbral while still smashing single-lane wide stacks and `Pack` pods + Whale!

---

## B. Contested Points / Rebuttals for Executive Ruling

Frigid respectfully pushes back on **two** rival requests with concrete cross-Aspect math:

1. **Rebuttal to Arid's Request to Nerf `#3 Dall Ram` from `1E` to `2E` — KEEP AT `1E (1F)`:**
   - Arid compared *Dall Ram* (`1E`, `2F`, `Braced 1`, `1` Pred Socket) to `2E` Pack I Prey (*Pronghorn Runner* `Swift`, *Canyon Jackal* `Scavenge`+`Perish`), ignoring that **every single one of the 5 Aspects has a `1E` `2F` Pack I Prey**:
     - `V` *Canopy Finch*: `1E`, `2F` (**scales to `3F`** beside any Prey), `1` Pred Socket.
     - `U` *Marrow Millipede*: `1E`, `2F` (**scales to `3F`** on Stressed Flora/`Fodder`), `1` Pred Socket, Saprophyte.
     - `Q` *Krill Swarm*: `1E`, `2F`, **`1★` Omni-Pred Socket**, **`Perish: Draw 1`**.
     - `A` *Dune Jerboa*: `1E`, **`1-Socket` (`1A`)**, `2F` (Gen 1 play → Gen 2 sweep!).
     - `F` *Dall Ram*: `1E`, `2F`, **`Braced 1`**, `1` Pred Socket.
   - `Braced 1` adds **`0` Forage** on Gen 2–3 (before Predators exist) and now has zero *Boreal Spruce* `+1F` boost. Pushing *Dall Ram* to `2E` strips Frigid of its ONLY `1E` Pack I Prey and breaks Gen 2→3 sequencing in slow `Q+F` Polar Sea. `1E` is strictly on-rate and 100% `P0-03` compliant (`≤2F/B1` at `1–2E`).

2. **Rebuttal to Verdant's Request That *Understory Canopy* (`Canopy Shelter`) Blank Frigid's Climate Stax Rules (*Whiteout Blizzard* Tax & *Polar Vortex* Per-Niche Cap):**
   - `P0-04` states: *"`V` (`Canopy Shelter`) shields structured Canopy from **hostile Weather hazards only** (never `Parch`/Stressed hosts)."*
   - Allowing a single **`2E` Pack II Adaptation** (*Understory Canopy*, gated only on `≥4` Healthy Flora — trivial by Gen 4!) to permanently exempt all 5 Verdant Prey from *Whiteout Blizzard*'s `2nd+` commit tax **AND** *Polar Vortex*'s 2-per-Niche cap—while *also* drawing Verdant `1` card every Dusk—hands Verdant **permanent, board-wide `Weathered`** for `2E`, poaching `A`/`F`'s primary keyword and blanking Frigid's entire Weather suite from Gen 4–8!
   - **Requested Executive Ruling (`P0-04` Scope):** Define **Canopy Shelter** cleanly as shielding structured Canopy against **hostile Weather *damage/debuff hazards*** (Weather Stress like *Red-Dust Haboob*, Weather `-F` penalties like *New Moon*, and *Polar Vortex*'s Named-Slot blanking)—NOT global immunity to symmetrical Energy commit taxes or Niche slot caps! *(Or if Canopy Shelter mitigates taxes/caps at all, limit it strictly to Organisms docked on `Abundant` Flora per Arid's audit, never all 5 wide units unconditionally.)*

---

## C. Cross-Set Harmonization Requests for Executive Review

1. **Universal Megaflora Tempo Standard:** Align Pack II `+2E` Megaflora (`Ancient Permafrost Pine`, `Giant Kelp`, `Alkali Saltpan`) at **`1E` + `entersExerted`**, and ensure Pack III Megaflora (`Cathedral Redwood`, `Titan Corpse-Flower`) pay real tempo (no net-`0E` Ready `Abundant` or net-`+1E` burst ramp).
2. **`P0-01` `1-Socket` Predator Cost Ladder:** Ratify **`1E`** for `0T` Ward (`Canopy Owl`) and `1T` `Pack` Scouts (`Arctic Wolf`, `Orca Outrider`), and **`2E`** for `1T` Saprophyte (`Marrow Jackal` — strictly `1T` per `P0-01`!) and Arid's exclusive `2T` Solo Hunter (`Sidewinder Stalker`).
3. **Pack II `3T` Predator & `Pack` Cap Parity:** Align Pack II `3T` Predators at **`3E`** (*Snow Leopard*, *Caracal Striker*, *Trapdoor Huntsman* — raise `2E` *Hammerhead Shark* to `3E` / trim `Drift`; trim `2E` *Timber Wolf* so two Wolves don't hit `6T` in Epoch II).
4. **Preventing `P0-03` & `P0-06` Backdoors Across All 5 Pools:** Strip stacking solo `+1F` auras from *Cleaner Wrasse* & *Pelagic Mastery* (protecting `6F` *Blue Whale* and `4F/B3` *Woolly Mammoth* in `Q+F`); fix *Reaper's Toll* (`2E` floor + opposing Creature death) & strip *Cordyceps Tendril* `Perish: Bank +1U`; trim *Martial Eagle*'s Clash consolation Burn & split *Sirocco Break* `+2T` from `Evaporate`; raise *Scorching Drought* to `4th+` Flora Exert (preventing `A+F` 3-Gen `Linger` locks).
5. **Confirm `Scout X` Templating:** Formally adopt `Scout X` as a clean standardized action verb (or plain text) across Aquatic and any future Dual-Aspect cards.
