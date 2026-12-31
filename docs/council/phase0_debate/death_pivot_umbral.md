# Special Council Session — Umbral (`U`) Position on the Death-Trigger & `Displace` Pivot

> **Author:** Umbral (`U`) Aspect Advocate & Lead Designer  
> **Topic:** Human Designer Proposal — Repealing Universal `Fodder` Death, Umbral Plant-on-Death Ownership, Zero-`Displace` Umbral Aristocrats, and Keyword Naming

---

## 1. Verdict: Enthusiastic **YES** — This Pivot Fixes Three Core Problems at Once

Kevin's proposal is a **home run** for both Umbral and the game as a whole.

### A. Repealing Universal `Fodder` Death & Giving Umbral "Becomes a Plant / `Fodder` on Death"
1. **Kills the Offensive `Fodder` Paradox Dead:** Previously, Double-Stressing a rival Creature or starving an `Invasive` Parasite handed the opponent a permanent free `0E · 1◇` socket—perversely punishing Umbral for doing its own job. With dead Creatures going straight to Discard by default, **every Double-Stress kill is cleanly lethal AND immediately feeds Umbral's Shared Decompose Compost Digestion!** *(Manual `1/Gen` hand-pitching of `Fodder`/`Peat` remains intact for universal draw-smoothing.)*
2. **Fixes `Invasive` Parasites Cleanly:** Starving/Pruning/Cleansing an `Invasive` Parasite now sends it to Umbral's Discard Pile with **zero accidental opponent ramp**—and even opens exciting design space for Parasites with Death-Triggers (*"Even ripping out the Cordyceps bursts its spores!"*).
3. **Turns "Death & Regrowth" into Genuine Mechanical Ownership:** Instead of every Aspect passively turning corpses into soil, **Umbral** uniquely turns dying organisms into living soil (`Fodder` or typed `U` Flora)—giving `V+U` (*Mycelial Understory*) and `A+U` (*Nocturnal Desert*) a deliberate, build-around `Fodder` engine rather than accidental table bloat.

### B. Zero Innate `Displace` in Umbral — Does It Hurt Mono-Umbral or Elevate It?
**Verdict: ENTHUSIASTIC YES — provided Umbral retains strong innate `Sacrifice / Cull` outlets!**
- Removing innate `Displace` from Umbral (updating `ASPECT_PIE.md §3.3` from *"cannibalistic `Displace`"* to **"Sacrifice / Cull outlets; zero innate `Displace`"**) transforms `Displace`-counting-as-Death into one of the coolest **Dual-Aspect Aristocrats engines** in modern TCGs:
  - **`V+U` (Mycelial Understory):** Verdant's constructive `Displace` (*Beaver Dam*) decomposes an Umbral Spore-Prey → triggers Umbral's Death-Trigger → sprouts `Fodder` → feeds Verdant's `Fodder` Reclamation!
  - **`Q+U` (Abyssal Trench):** Aquatic's upward `Displace` (*Krill → Whale*) eats an Umbral Death-Trigger Prey → triggers Umbral's payoff AND leaves `Fodder` behind to relieve `Q+U`'s zero-`Abundant` socket squeeze!
  - **`A+U` (Nocturnal Desert):** Arid's aggressive `Displace` / `Apex Displace` cannibalizes Umbral units → triggers retaliatory Stress, Siphon, or `Fodder` for Arid's Epoch III Scarcity Grit!
- **Crucial 4-Biome Check (`F+U` Permafrost Cavern):** Because Frigid (`F`) runs a compact, immovable core with little/no `Displace`, mono-Umbral **must** still fire its own Death-Triggers cleanly without relying on partner `Displace`. Umbral achieves this 100% in-pie via **(1) Sacrifice / Cull Events & Abilities**, **(2) Martyr/Decoy `Ambush` Prey** that dare opposing Predators to Overwhelm/kill them, and **(3) Double-Stressing Stressed units**.
- **Rule Clarity Check:** Confirm that **Death** means: **Double-Stress, Sacrifice/Cull, Starved `Invasive` Parasite, Lethal Decay, and `Displace` / `Apex Displace`**—and explicitly **NOT** Bounce or Friendly Recall!

---

## 2. Death-Trigger Pie Ownership & `Displace`-into-Plant Economy Guardrails

### Who Owns What?
- **Umbral (`U`) — PRIMARY OWNER (~45–50% of all Death-Trigger cards in the set):**
  - **Umbral-Exclusive Effects:**
    1. **Soil / Flora Creation:** *Becomes `Fodder` (`0E · 1◇`)* (Pack I–II) or *Becomes a Typed `U` Flora (`+1U · 1U`, `entersExerted`)* (Pack II–III only).
    2. **Retaliatory Stress / Spore-Burst:** *"Stress an Exposed opposing Creature"* (lethal on face-down `Ambush` traps!).
    3. **Siphon / Shared Compost Recursion:** *"Siphon 1 Biomass / return or digest from Decompose"* (including starved `Invasive` Parasite bursts).
- **Rival Aspects Umbral WELCOMES Sharing the Keyword (Strictly Secondary, 1–2 Cards Max Each):**
  - **Aquatic (`Q`) — *Whale-Fall / School Scatter*:** Scout/Draw 1 or temporary Forage buff (iconic on Krill/Baitfish designed to be `Displace`d into a Whale!). *Red Line: Zero soil/Fodder creation, zero retaliatory Stress.*
  - **Arid (`A`) — *Carrion Frenzy / Scorched Burst*:** Float `+1A` Energy, Impulse-exile top card, or `+1T` Predator burst for the Gen (glorious with `Apex Displace`!). *Red Line: Zero unconditional direct Biomass burn on death (prevents degenerate `A+U` sac-burn loops!) and zero Plant/Fodder creation.*
  - **Verdant (`V`) — *Canopy Nutrient Return*:** Cleanse a friendly organism or `+1F` neighbor buff. *Red Line: **ZERO** "Becomes a Plant/`Fodder`" on Verdant creatures! Verdant already owns `Abundant` Flora and `Fodder` Reclamation—giving `V` its own Plant-on-death steals Umbral's soul and breaks the Flora cap.*
  - **Frigid (`F`) — *Permafrost Legacy* (0–1 card max):** Frigid's identity is *refusing to die* (`Braced`); keep Frigid at 0–1 narrow utility effect (e.g., Exert/Freeze an opposing Flora or Dawn Draw), never a sacrifice theme.

### Timing & Socket-Ramp Guardrails for "Becomes a Plant/`Fodder` on Death" + `Displace`
If an Umbral creature with `<DeathKeyword>: Flip into Fodder / U Flora` is **Displaced**, we need two crisp rules to prevent infinite ramp or circular legality bugs:
1. **Post-Dock Trigger Timing:** When Creature B `Displace`s Umbral Creature A, **Creature B finishes docking first** (using Creature A's freed sockets + any required open socket), and **then** Creature A's Death-Trigger resolves—placing the resulting `Fodder` / `U` Flora onto your Flora row *after* docking. *(Prevents circular "bootstrap a 3-Socket Whale off 2 sockets" bugs and keeps stack resolution dead simple!)*
2. **Tiered Ramp Discipline:**
   - **Pack I:** Plant-on-death creates strictly **`Fodder` (`0E · 1◇`)**—zero Energy ramp, `2-Socket` Prey baseline (`2E`), so you spend a real card, `2E`, and an `Acclimating` Gen to earn `1◇` neutral socket.
   - **Pack II–III:** Upgrading to a **Typed `U` Flora (`+1U · 1U`)** on death is strictly limited to Pack II–III (`≥2–3E` bodies) and MUST **`enterExerted`** (preventing same-turn Energy-chaining loops).
   - **Exile/Flip Clarity:** Remember that a creature flipped onto the Flora row as `Fodder` or `U` Flora stays on the board (does **not** go to Discard), naturally preventing self-looping Compost recursion on the same card!

---

## 3. Top 2 Ecological 1-Word Keyword Pitches (Replacing *"Deathrattle"*)

We want a single natural-history word that reads effortlessly as `<Keyword>: [Effect]`, fits all 5 Aspects (spores, whale-falls, carrion, fallen canopy), works intuitively on **both** lethal Death *and* `Displace`, and does **not** collide with existing lexicon (`Decompose`, `Decay`, `Fodder`).

1. **`Remains`** *(Top Pitch — Peak Ecological Resonance)*
   - **Rules Text Examples:**
     - `Remains: Flip this face-down as Fodder (0E · 1◇).`
     - `Remains: Stress target Exposed Creature.`
     - `Remains: Scout 2, then draw 1.`
     - `Remains: Grant a friendly Predator +1T this Generation.`
   - **Why It Wins:** Literally expresses *what is left behind in the ecosystem* (bones, whale-fall, mycelium, fallen timber, carrion)—the exact ecological thesis of *Biomass Accumulators* ("nothing in nature is wasted"). Works just as poetically when a Krill Swarm is `Displace`d by a Whale or a Fungus-Bearer is sacrificed as when a Prey is Double-Stressed! Zero collision with any existing rule term.
2. **`Perish`** *(Runner-Up — Zero-Ambiguity Action Verb)*
   - **Rules Text Examples:**
     - `Perish: Flip this face-down as Fodder (0E · 1◇).`
     - `Perish: Siphon 1 Biomass.`
   - **Why It Works:** Instant 1-second parsing for new players (*"when this perishes, do X"*), authentic natural-history tone (never arcade-y like "Deathrattle"), and universally natural across all 5 Aspects—slightly less evocative of nutrient-recycling than `Remains`, but unbeatable for sheer clarity.
