# Biomass Accumulators — Core Set v1.3.3 (DL-021 Final Calibration Lock) Simulation Report

> **Generated:** 2027-01-01 · **Ruleset:** `GDD.md v1.3` + `DL-019` + `DL-020` + `DL-021` (`v1.3.3` Final Lock: `Pyroclastic Surge` max `+2B` · `Sidewinder Stalker` `2E [2A]` · `Reaper's Toll` `3E [2U+1]` gain `+1B` [no steal] · `Vampire Squid` `1(Q/U)+1◇` · `Clouded Leopard` `3T` & `1(V/U)+1◇`)
> **Harness:** `scripts/sim_v2/` (10 Constructed 36-Card Dual-Aspect Biome Decks `12/12/12` · **130/130 Core Set Cards Covered** · ~40% Phenomena · Zero Biologist Abilities)
> **Sample Size:** **900 Games** (45 unique Biome matchups × 20 games alternating P1/P2 · completed in 8.60s)

---

## 1. Executive Health Dashboard (`v1.2` → `v1.3` → `v1.3.1` → `v1.3.2` → `v1.3.3`)

| Metric | `v1.2` | `v1.3` | `v1.3.1` | `v1.3.2` | **`v1.3.3` Result** | Target Band | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **P1 vs. P2 Win Rate** | 51.8% / 48.0% | 51.3% / 48.2% | 51.3% / 48.4% | 48.3% / 49.8% | **48.4%** / **49.7%** (17d) | `48%–52%` | ✅ Healthy |
| **Average Finish Generation** | Gen 7.67 | Gen 8.11 | Gen 8.29 | Gen 8.18 | **Gen 8.18** *(Med 8)* | `Gen 7.8–8.8` | ✅ On Target |
| **Rush Window (`Gen 5–6` Finishes)** | 2.4% | 2.1% | 1.3% | 0.8% | **0.8%** *(0.0% ≤5)* | `2%–15%` | ✅ Clean |
| **Core Mid/Late (`Gen 7–9` Finishes)** | 96.8% | 91.6% | 88.2% | 94.2% | **94.6%** | `70%–92%` | ✅ Strong |
| **Long (`≥ Gen 10`) / Cap (`16`)** | 0.7% *(0.0%)* | 6.3% *(0.0%)* | 10.4% *(0.0%)* | 5.0% *(0.0%)* | **4.7%** *(Cap: 0.0%)* | `< 15% / < 1%` | ✅ No Stalls |
| **Avg First Active Predator Gen** | Gen 5.73 | Gen 5.82 | Gen 5.76 | Gen 5.64 | **Gen 5.69** *(90.0%)* | `Gen 4.5–5.6` | ⚠️ Watch |
| **Biome WR Spread (Max − Min)** | 38.1pp | 50.6pp | 37.5pp | 18.3pp | **18.1pp** *(61.1%–43.1%)* | `≤ 20pp` | ✅ Locked |
| **Phenomena vs. Creatures / Player** | *(untracked)* | 6.58 / 5.64 | 6.93 / 5.96 | 6.89 / 5.69 | **6.88** Phenom · **5.67** Cr | `≥ 6.0 & > Cr` | ✅ Spell-Rich |

### Finish Generation Distribution

| Gen | Games | Share |
| :-: | :-: | :-: |
| Gen 6 | 7 | 0.8% |
| Gen 7 | 166 | 18.4% |
| Gen 8 | 434 | 48.2% |
| Gen 9 | 251 | 27.9% |
| Gen 10 | 39 | 4.3% |
| Gen 11 | 3 | 0.3% |

---

## 2. 10-Biome Leaderboard (180 Games Each)

| Rank | Biome | Aspects | Record (W-L-D) | **v1.3.3 WR** | `v1.3.2` WR | Delta | Avg Gen | 1st Pred | Phenom / Cr |
| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | **A+U Nocturnal Desert** | `A+U` | 109-69-2 | **61.1%** 🔥 | 60.3% | +0.8% | 8.34 | 5.83 | 8.66 / 5.94 |
| 2 | **A+F Alpine Steppe** | `A+F` | 101-77-2 | **56.7%** | 56.4% | +0.3% | 8.22 | 6.15 | 6.87 / 5.91 |
| 3 | **V+A Savanna** | `V+A` | 96-80-4 | **54.4%** | 55.0% | -0.6% | 7.69 | 5.89 | 6.82 / 5.37 |
| 4 | **A+Q Tidal Oasis** | `A+Q` | 93-84-3 | **52.5%** | 52.8% | -0.3% | 8.21 | 6.06 | 7.09 / 5.44 |
| 5 | **Q+F Polar Sea** | `Q+F` | 87-90-3 | **49.2%** | 48.6% | +0.6% | 8.57 | 5.57 | 6.93 / 4.99 |
| 6 | **V+Q Wetland** | `V+Q` | 84-93-3 | **47.5%** | 48.1% | -0.6% | 7.80 | 5.43 | 6.26 / 5.63 |
| 7 | **V+F Boreal Taiga** | `V+F` | 80-95-5 | **45.8%** | 48.1% | -2.3% | 8.27 | 5.73 | 6.81 / 6.25 |
| 8 | **V+U Understory** | `V+U` | 80-97-3 | **45.3%** | 41.9% | +3.4% | 7.89 | 5.59 | 5.47 / 6.83 |
| 9 | **F+U Permafrost Cavern** | `F+U` | 77-97-6 | **44.4%** | 45.8% | -1.4% | 8.41 | 5.63 | 7.68 / 5.22 |
| 10 | **Q+U Abyssal Trench** | `Q+U` | 76-101-3 | **43.1%** | 43.1% | -0.0% | 8.36 | 5.10 | 6.18 / 5.11 |

---

## 3. 5-Aspect Meta Rollup (`v1.2` → `v1.3` → `v1.3.1` → `v1.3.2` → `v1.3.3`)

> **Non-Mirror Aspect WR** excludes games where *both* players share that Aspect (pure head-to-head strength vs. the other 4 Aspects).

| Aspect | `v1.2` | `v1.3` | `v1.3.1` | `v1.3.2` | **v1.3.3 NM WR** | `1.3.2→1.3.3` | Avg 1st Pred | Avg Pool B | Avg Above-Cap B |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Arid (`A`)** | 46.5% | 67.4% | 61.5% | 59.2% | **59.3%** | +0.1% | Gen 5.99 | 22.58 | 2.61 |
| **Frigid (`F`)** | 50.0% | 45.6% | 45.8% | 49.6% | **48.5%** | -1.1% | Gen 5.76 | 21.49 | 2.88 |
| **Umbral (`U`)** | 44.5% | 37.1% | 40.7% | 46.7% | **47.7%** | +1.0% | Gen 5.53 | 21.56 | 2.48 |
| **Verdant (`V`)** | 63.7% | 36.6% | 39.0% | 47.4% | **47.4%** | -0.0% | Gen 5.65 | 22.69 | 2.10 |
| **Aquatic (`Q`)** | 45.3% | 63.3% | 63.0% | 47.2% | **47.1%** | -0.1% | Gen 5.53 | 21.22 | 3.01 |

---

## 4. 10×10 Head-to-Head Matchup Matrix (Row WR % vs. Column · 20 Games Each)

| Biome | A+U | A+F | V+A | A+Q | Q+F | V+Q | V+F | V+U | F+U | Q+U |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **A+U** | — | **75%** | 55% | **75%** | 55% | 60% | 50% | 65% | 30% | **80%** |
| **A+F** | *25%* | — | 60% | 55% | 50% | 60% | 60% | **85%** | 50% | 60% |
| **V+A** | 45% | 40% | — | 45% | 50% | 50% | 50% | 60% | 60% | **80%** |
| **A+Q** | *25%* | 35% | 55% | — | 45% | 70% | 40% | 60% | 65% | 70% |
| **Q+F** | 45% | 50% | 40% | 55% | — | 55% | 60% | 35% | 60% | 35% |
| **V+Q** | 35% | 40% | 50% | 30% | 40% | — | 70% | 45% | 60% | 50% |
| **V+F** | 50% | 40% | 50% | 55% | 40% | 30% | — | 45% | 55% | 35% |
| **V+U** | 35% | *15%* | 30% | 40% | 65% | 55% | 55% | — | 50% | 55% |
| **F+U** | 65% | 50% | 40% | 35% | 40% | 35% | 35% | 45% | — | 40% |
| **Q+U** | *20%* | 40% | *20%* | 30% | 65% | 50% | 55% | 45% | 55% | — |

**Polarized Matchups (`≥75%` WR):** **A+U Nocturnal Desert** vs. **Q+U Abyssal Trench**: **80%** (16/20) · **A+U Nocturnal Desert** vs. **A+F Alpine Steppe**: **75%** (15/20) · **A+F Alpine Steppe** vs. **V+U Understory**: **85%** (17/20) · **A+U Nocturnal Desert** vs. **A+Q Tidal Oasis**: **75%** (15/20) · **V+A Savanna** vs. **Q+U Abyssal Trench**: **80%** (16/20)

---

## 5. Biomass Economy & Source Breakdown (Avg per Game by Biome)

| Biome | Pool | Hunt Bounty | Gorge | Scavenge | Above-Cap Engine | Steal | Interception | % Above-Cap |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **A+U Nocturnal Desert** | 22.98 | 0.67 | 0.27 | 0.39 | 1.36 | 0.02 | 0.19 | 10.4% |
| **A+F Alpine Steppe** | 23.09 | 0.40 | 0.04 | 0.06 | 1.67 | 0.00 | 0.00 | 8.6% |
| **V+A Savanna** | 23.21 | 0.32 | 0.03 | 0.06 | 1.80 | 0.00 | 0.00 | 8.7% |
| **A+Q Tidal Oasis** | 21.03 | 0.49 | 1.22 | 0.00 | 1.68 | 0.00 | 0.00 | 13.9% |
| **Q+F Polar Sea** | 20.03 | 0.39 | 0.80 | 0.00 | 2.83 | 0.00 | 0.00 | 16.7% |
| **V+Q Wetland** | 22.75 | 0.15 | 0.70 | 0.00 | 1.62 | 0.00 | 0.00 | 9.8% |
| **V+F Boreal Taiga** | 22.74 | 0.22 | 0.00 | 0.00 | 1.76 | 0.00 | 0.00 | 8.0% |
| **V+U Understory** | 22.07 | 0.21 | 0.00 | 0.00 | 1.52 | 0.00 | 0.11 | 7.2% |
| **F+U Permafrost Cavern** | 20.11 | 0.53 | 0.00 | 0.00 | 2.81 | 0.00 | 0.28 | 14.1% |
| **Q+U Abyssal Trench** | 21.08 | 0.28 | 1.59 | 0.00 | 0.28 | 0.00 | 0.48 | 9.1% |

---

## 6. Core Mechanic & Interaction Telemetry (Across All 900 Games)

| Mechanic | Total Count | Avg / Game |
| :--- | :-: | :-: |
| **Phenomena Cast (Events + Weather + Adaptations)** | 12379 | 13.75 *(6.88/player)* |
| **Creatures Played (Prey + Predators)** | 10206 | 11.34 *(5.67/player)* |
| **Flora Played / Pitched** | 10145 | 11.27 *(5.64/player)* |
| **`Perish` Triggers** | 1020 | 1.13 |
| **`Displace` / `Apex Displace` Plays** | 2634 | 2.93 |
| **Universal `Prune` Actions (vs. Invasive)** | 99 | 0.11 |
| **Weather Casts** | 2554 | 2.84 |
| **`Evaporate` Clears** | 197 | 0.22 |
| **`Linger` Extensions** | 233 | 0.26 |
| **Forecast `Flush` Clears** | 47 | 0.05 |

---

## 7. Card-Level Telemetry (All 130 Core Set Cards)

> **WR Delta** = `(Player WR when card was cast) − (Expected baseline WR of the Biomes that cast it)`. Positive Delta isolates cards genuinely carrying games above their Biome average.

### Top 15 Overperforming Cards (`≥20` Games Cast)

| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |
| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |
| 1 | **Reaper's Toll** | `U` | P3 | Event | 60 | 84.2% | 52.3% | **+31.9%** |
| 2 | **Trapdoor Huntsman** | `U` | P2 | Predator | 41 | 68.3% | 54.2% | **+14.1%** |
| 3 | **Clouded Leopard** | `V+U` | P3 | Predator | 56 | 58.9% | 45.3% | **+13.7%** |
| 4 | **Cleaner Wrasse** | `Q` | P2 | Prey | 67 | 61.2% | 49.2% | **+12.0%** |
| 5 | **Permafrost Cave-Lion** | `F+U` | P3 | Predator | 30 | 55.0% | 44.4% | **+10.6%** |
| 6 | **Riptide** | `Q` | P1 | Event | 392 | 57.3% | 47.9% | **+9.3%** |
| 7 | **Nocturne Shrike** | `U` | P3 | Predator | 55 | 63.6% | 55.5% | **+8.2%** |
| 8 | **Dusk-Leech Moth** | `U` | P2 | Prey | 157 | 51.6% | 43.9% | **+7.7%** |
| 9 | **Titan Corpse-Flower** | `U` | P3 | Flora | 225 | 51.6% | 44.3% | **+7.2%** |
| 10 | **Sidewinder Stalker** | `A` | P2 | Predator | 213 | 62.7% | 55.7% | **+7.0%** |
| 11 | **Cathedral Redwood** | `V` | P3 | Flora | 270 | 55.6% | 49.2% | **+6.4%** |
| 12 | **Primeval Climax** | `V` | P3 | Adaptation | 234 | 54.1% | 47.7% | **+6.3%** |
| 13 | **Pyroclastic Surge** | `A` | P3 | Event | 219 | 61.6% | 55.8% | **+5.8%** |
| 14 | **Caracal Striker** | `A` | P2 | Predator | 83 | 60.2% | 54.6% | **+5.6%** |
| 15 | **Tundra Caribou** | `F` | P1 | Prey | 324 | 54.6% | 49.3% | **+5.4%** |

### Bottom 15 Underperforming Cards (`≥20` Games Cast)

| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |
| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |
| 1 | **Leopard Seal** | `Q+F` | P2 | Predator | 22 | 34.1% | 49.2% | **-15.1%** |
| 2 | **Krill Swarm** | `Q` | P1 | Prey | 203 | 36.2% | 47.8% | **-11.6%** |
| 3 | **Red-Dust Haboob** | `A` | P3 | Weather | 209 | 46.2% | 57.4% | **-11.2%** |
| 4 | **Gemsbok Charger** | `A` | P3 | Prey | 120 | 47.1% | 57.7% | **-10.6%** |
| 5 | **Steppe Lammergeier** | `A+F` | P3 | Predator | 83 | 48.8% | 56.7% | **-7.9%** |
| 6 | **Altai Ibex** | `A+F` | P2 | Prey | 73 | 49.3% | 56.7% | **-7.4%** |
| 7 | **Vampire Squid** | `Q+U` | P2 | Prey | 105 | 35.7% | 43.1% | **-7.3%** |
| 8 | **Umbrella Acacia** | `V+A` | P1 | Flora | 78 | 47.4% | 54.4% | **-7.0%** |
| 9 | **Snow Leopard** | `F` | P2 | Predator | 32 | 37.5% | 44.4% | **-6.9%** |
| 10 | **Giant River Otter** | `V+Q` | P3 | Predator | 65 | 40.8% | 47.5% | **-6.7%** |
| 11 | **Spore-Crown Stag** | `U` | P3 | Prey | 101 | 46.5% | 52.9% | **-6.4%** |
| 12 | **Crucible Grit** | `A` | P3 | Adaptation | 241 | 50.8% | 57.1% | **-6.2%** |
| 13 | **Savanna Bull Elephant** | `V+A` | P3 | Prey | 70 | 48.6% | 54.4% | **-5.9%** |
| 14 | **Night-Blooming Cereus** | `A+U` | P1 | Flora | 114 | 56.1% | 61.1% | **-5.0%** |
| 15 | **Forest Gaur** | `V` | P3 | Prey | 205 | 43.2% | 48.1% | **-4.9%** |

### Low-Play / Situational Card Watchlist (`<15` Games Cast: **2 / 130 cards**)

| Card | Aspect | Pack | Kind | Games Cast | Total Casts | Played WR |
| :--- | :-: | :-: | :--- | :-: | :-: | :-: |
| **Horned Sand-Viper** | `A+U` | P2 | Predator | 9 | 9 | 66.7% |
| **Mycorrhizal Bloom** | `V+U` | P2 | Event | 13 | 13 | 46.2% |
