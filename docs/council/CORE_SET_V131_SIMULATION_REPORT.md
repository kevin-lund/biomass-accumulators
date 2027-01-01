# Biomass Accumulators — Core Set v1.3.1 (DL-019 Calibration) Simulation Report

> **Generated:** 2027-01-01 · **Ruleset:** `GDD.md v1.3` + `DL-019` (`v1.3.1` Calibration: Creature-Stress-only Arid Burn · `6F/Gorge 2/1-bounce` Blue Whale · `+1B` Pelagic Mastery · `1V/1V` Banyan Grove · `≥4` Healthy Flora Primeval Climax · `Swift` Compost Necromancy · `Exile 2` Reaper's Toll · Relaxed Dual-Biome Sockets)
> **Harness:** `scripts/sim_v2/` (10 Constructed 36-Card Dual-Aspect Biome Decks `12/12/12` · **130/130 Core Set Cards Covered** · ~40% Phenomena · Zero Biologist Abilities)
> **Sample Size:** **900 Games** (45 unique Biome matchups × 20 games alternating P1/P2 · completed in 8.81s)

---

## 1. Executive Health Dashboard (`v1.2` → `v1.3` → `v1.3.1`)

| Metric | `v1.2` Baseline | `v1.3` Overhaul | **`v1.3.1` Result** | Target Band | Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **P1 vs. P2 Win Rate** | 51.8% / 48.0% | 51.3% / 48.2% | **51.3%** / **47.1%** (14d) | `48%–52%` | ✅ Healthy |
| **Average Finish Generation** | Gen 7.67 | Gen 8.11 | **Gen 8.29** *(Med 8)* | `Gen 7.8–8.8` | ✅ On Target |
| **Rush Window (`Gen 5–6` Finishes)** | 2.4% | 2.1% | **0.6%** *(0.0% ≤5)* | `2%–15%` | ✅ Clean |
| **Core Mid/Late (`Gen 7–9` Finishes)** | 96.8% | 91.6% | **91.0%** | `70%–92%` | ✅ Strong |
| **Long (`≥ Gen 10`) / Cap (`16`)** | 0.7% *(0.0% cap)* | 6.3% *(0.0% cap)* | **8.4%** *(Cap: 0.0%)* | `< 15% / < 1%` | ✅ No Stalls |
| **Avg First Active Predator Gen** | Gen 5.73 | Gen 5.82 | **Gen 5.88** *(89.1%)* | `Gen 4.5–5.6` | ⚠️ Watch |
| **Biome WR Spread (Max − Min)** | 38.1pp *(72.5–34.4)* | 50.6pp *(68.9–18.3)* | **37.5pp** *(69.2%–31.7%)* | `≤ 20pp` | ⚠️ Watch |
| **Phenomena vs. Creatures / Player** | *(untracked)* | 6.58 / 5.64 | **6.93** Phenom · **5.96** Cr | `≥ 6.0 & > Cr` | ✅ Spell-Rich |

### Finish Generation Distribution

| Gen | Games | Share |
| :-: | :-: | :-: |
| Gen 6 | 5 | 0.6% |
| Gen 7 | 148 | 16.4% |
| Gen 8 | 417 | 46.3% |
| Gen 9 | 254 | 28.2% |
| Gen 10 | 66 | 7.3% |
| Gen 11 | 9 | 1.0% |
| Gen 12 | 1 | 0.1% |

---

## 2. 10-Biome Leaderboard (180 Games Each)

| Rank | Biome | Aspects | Record (W-L-D) | **v1.3.1 WR** | `v1.3` WR | Delta | Avg Gen | 1st Pred | Phenom / Cr |
| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | **A+Q Tidal Oasis** | `A+Q` | 124-55-1 | **69.2%** 🔥 | 68.9% | +0.3% | 8.44 | 6.52 | 8.07 / 5.51 |
| 2 | **A+F Alpine Steppe** | `A+F` | 104-74-2 | **58.3%** | 63.3% | -5.0% | 8.27 | 6.13 | 6.67 / 6.22 |
| 3 | **Q+F Polar Sea** | `Q+F` | 104-74-2 | **58.3%** | 56.4% | +1.9% | 8.79 | 5.84 | 7.24 / 5.41 |
| 4 | **Q+U Abyssal Trench** | `Q+U` | 103-74-3 | **58.1%** | 58.3% | -0.2% | 8.48 | 5.47 | 6.21 / 5.45 |
| 5 | **V+A Savanna** | `V+A` | 95-82-3 | **53.6%** | 56.4% | -2.8% | 7.81 | 6.02 | 6.64 / 5.77 |
| 6 | **A+U Nocturnal Desert** | `A+U` | 88-90-2 | **49.4%** | 57.8% | -8.4% | 8.46 | 5.78 | 8.66 / 6.27 |
| 7 | **V+Q Wetland** | `V+Q` | 85-88-7 | **49.2%** | 51.9% | -2.7% | 8.03 | 5.81 | 6.34 / 6.17 |
| 8 | **V+F Boreal Taiga** | `V+F` | 64-114-2 | **36.1%** ❄️ | 37.5% | -1.4% | 8.23 | 5.88 | 6.58 / 6.36 |
| 9 | **F+U Permafrost Cavern** | `F+U` | 63-113-4 | **36.1%** ❄️ | 31.1% | +5.0% | 8.35 | 5.63 | 7.49 / 5.29 |
| 10 | **V+U Understory** | `V+U` | 56-122-2 | **31.7%** ❄️ | 18.3% | +13.4% | 8.01 | 5.74 | 5.40 / 7.14 |

---

## 3. 5-Aspect Meta Rollup (`v1.2` → `v1.3` → `v1.3.1`)

> **Non-Mirror Aspect WR** excludes games where *both* players share that Aspect (pure head-to-head strength vs. the other 4 Aspects).

| Aspect | `v1.2` NM | `v1.3` NM | **v1.3.1 Non-Mirror WR** | `v1.3→1.3.1` | Avg 1st Pred | Avg Pool B | Avg Above-Cap B | Avg Siphon B |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Aquatic (`Q`)** | 45.3% | 63.3% | **63.0%** | -0.3% | Gen 5.90 | 21.96 | 3.17 | 0.15 |
| **Arid (`A`)** | 46.5% | 67.4% | **61.5%** | -5.9% | Gen 6.12 | 22.41 | 2.51 | 0.09 |
| **Frigid (`F`)** | 50.0% | 45.6% | **45.8%** | +0.2% | Gen 5.87 | 20.73 | 2.91 | 0.11 |
| **Umbral (`U`)** | 44.5% | 37.1% | **40.7%** | +3.6% | Gen 5.65 | 20.44 | 2.20 | 0.38 |
| **Verdant (`V`)** | 63.7% | 36.6% | **39.0%** | +2.4% | Gen 5.85 | 21.93 | 1.78 | 0.04 |

---

## 4. 10×10 Head-to-Head Matchup Matrix (Row WR % vs. Column · 20 Games Each)

| Biome | A+Q | A+F | Q+F | Q+U | V+A | A+U | V+Q | V+F | F+U | V+U |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **A+Q** | — | 70% | 60% | 65% | 60% | 70% | 55% | **80%** | **80%** | **80%** |
| **A+F** | 30% | — | 45% | 50% | 70% | 50% | 60% | 70% | 55% | **90%** |
| **Q+F** | 40% | 55% | — | 40% | 55% | 55% | 60% | **85%** | 70% | 60% |
| **Q+U** | 30% | 45% | 60% | — | 60% | 50% | 60% | 50% | **85%** | **75%** |
| **V+A** | 40% | 30% | 45% | 40% | — | 55% | 60% | 70% | 65% | 70% |
| **A+U** | 30% | 50% | 45% | 50% | 40% | — | 50% | 45% | 50% | **80%** |
| **V+Q** | 45% | 35% | 30% | 35% | 35% | 50% | — | **75%** | 65% | 55% |
| **V+F** | *20%* | 30% | *15%* | 50% | 30% | 55% | *20%* | — | 55% | 45% |
| **F+U** | *20%* | 45% | 30% | *15%* | 35% | 45% | 30% | 40% | — | 55% |
| **V+U** | *20%* | *10%* | 40% | *25%* | *25%* | *20%* | 45% | 55% | 40% | — |

**Polarized Matchups (`≥75%` WR):** **A+Q Tidal Oasis** vs. **V+F Boreal Taiga**: **80%** (16/20) · **A+Q Tidal Oasis** vs. **F+U Permafrost Cavern**: **80%** (16/20) · **A+Q Tidal Oasis** vs. **V+U Understory**: **80%** (16/20) · **A+F Alpine Steppe** vs. **V+U Understory**: **90%** (18/20) · **Q+F Polar Sea** vs. **V+F Boreal Taiga**: **85%** (17/20) · **Q+U Abyssal Trench** vs. **V+U Understory**: **75%** (15/20) · **A+U Nocturnal Desert** vs. **V+U Understory**: **80%** (16/20) · **V+Q Wetland** vs. **V+F Boreal Taiga**: **80%** (16/20) · **Q+U Abyssal Trench** vs. **F+U Permafrost Cavern**: **85%** (17/20)

---

## 5. Biomass Economy & Source Breakdown (Avg per Game by Biome)

| Biome | Pool | Hunt Bounty | Gorge | Scavenge | Above-Cap Engine | Steal | Interception | % Above-Cap |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **A+Q Tidal Oasis** | 22.59 | 0.41 | 1.66 | 0.00 | 1.30 | 0.00 | 0.00 | 13.0% |
| **A+F Alpine Steppe** | 22.38 | 0.48 | 0.09 | 0.09 | 1.84 | 0.00 | 0.00 | 10.1% |
| **Q+F Polar Sea** | 21.12 | 0.34 | 1.27 | 0.00 | 2.79 | 0.00 | 0.00 | 17.2% |
| **Q+U Abyssal Trench** | 21.49 | 0.18 | 2.20 | 0.00 | 0.24 | 0.02 | 0.58 | 10.6% |
| **V+A Savanna** | 23.34 | 0.31 | 0.03 | 0.03 | 1.55 | 0.00 | 0.00 | 7.6% |
| **A+U Nocturnal Desert** | 21.32 | 0.57 | 0.27 | 0.34 | 1.04 | 0.18 | 0.17 | 9.3% |
| **V+Q Wetland** | 22.63 | 0.16 | 0.81 | 0.00 | 1.33 | 0.00 | 0.00 | 9.2% |
| **V+F Boreal Taiga** | 21.11 | 0.20 | 0.00 | 0.00 | 1.63 | 0.00 | 0.00 | 8.0% |
| **F+U Permafrost Cavern** | 18.29 | 0.51 | 0.00 | 0.00 | 2.41 | 0.11 | 0.32 | 13.5% |
| **V+U Understory** | 20.64 | 0.16 | 0.00 | 0.00 | 0.90 | 0.06 | 0.09 | 4.8% |

---

## 6. Core Mechanic & Interaction Telemetry (Across All 900 Games)

| Mechanic | Total Count | Avg / Game |
| :--- | :-: | :-: |
| **Phenomena Cast (Events + Weather + Adaptations)** | 12474 | 13.86 *(6.93/player)* |
| **Creatures Played (Prey + Predators)** | 10726 | 11.92 *(5.96/player)* |
| **Flora Played / Pitched** | 10137 | 11.26 *(5.63/player)* |
| **`Perish` Triggers** | 1017 | 1.13 |
| **`Displace` / `Apex Displace` Plays** | 2562 | 2.85 |
| **Universal `Prune` Actions (vs. Invasive)** | 109 | 0.12 |
| **Weather Casts** | 2427 | 2.70 |
| **`Evaporate` Clears** | 165 | 0.18 |
| **`Linger` Extensions** | 219 | 0.24 |
| **Forecast `Flush` Clears** | 43 | 0.05 |

---

## 7. Card-Level Telemetry (All 130 Core Set Cards)

> **WR Delta** = `(Player WR when card was cast) − (Expected baseline WR of the Biomes that cast it)`. Positive Delta isolates cards genuinely carrying games above their Biome average.

### Top 15 Overperforming Cards (`≥20` Games Cast)

| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |
| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |
| 1 | **Reaper's Toll** | `U` | P3 | Event | 63 | 75.4% | 42.7% | **+32.7%** |
| 2 | **Orca Matriarch** | `Q` | P3 | Predator | 20 | 85.0% | 61.1% | **+23.9%** |
| 3 | **Trapdoor Huntsman** | `U` | P2 | Predator | 38 | 61.8% | 43.8% | **+18.0%** |
| 4 | **Martial Eagle** | `A` | P3 | Predator | 172 | 67.2% | 58.1% | **+9.1%** |
| 5 | **Pyroclastic Surge** | `A` | P3 | Event | 227 | 65.4% | 56.4% | **+9.0%** |
| 6 | **Sidewinder Stalker** | `A` | P2 | Predator | 277 | 65.3% | 58.2% | **+7.1%** |
| 7 | **Death-Cap Hopper** | `U` | P1 | Prey | 36 | 43.1% | 36.7% | **+6.4%** |
| 8 | **Orca Outrider** | `Q` | P2 | Predator | 238 | 64.7% | 58.4% | **+6.3%** |
| 9 | **Whiteout Blizzard** | `F` | P2 | Weather | 195 | 52.8% | 46.9% | **+5.9%** |
| 10 | **Clouded Leopard** | `V+U` | P3 | Predator | 35 | 37.1% | 31.7% | **+5.5%** |
| 11 | **Tundra Caribou** | `F` | P1 | Prey | 314 | 54.6% | 49.2% | **+5.4%** |
| 12 | **Flash Flood** | `A+Q` | P3 | Event | 139 | 74.5% | 69.2% | **+5.3%** |
| 13 | **Timber Wolf** | `V` | P2 | Predator | 29 | 41.4% | 36.1% | **+5.3%** |
| 14 | **Overgrowth Cataclysm** | `V` | P3 | Event | 383 | 49.2% | 44.1% | **+5.1%** |
| 15 | **Arctic Wolf** | `F` | P2 | Predator | 325 | 52.6% | 47.8% | **+4.8%** |

### Bottom 15 Underperforming Cards (`≥20` Games Cast)

| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |
| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |
| 1 | **Salt-Flat Flamingo** | `A+Q` | P1 | Prey | 32 | 53.1% | 69.2% | **-16.0%** |
| 2 | **Krill Swarm** | `Q` | P1 | Prey | 223 | 45.5% | 58.3% | **-12.8%** |
| 3 | **Savanna Bull Elephant** | `V+A` | P3 | Prey | 77 | 40.9% | 53.6% | **-12.7%** |
| 4 | **Vampire Squid** | `Q+U` | P2 | Prey | 84 | 46.4% | 58.1% | **-11.6%** |
| 5 | **Red-Dust Haboob** | `A` | P3 | Weather | 196 | 45.4% | 56.0% | **-10.6%** |
| 6 | **Steppe Lammergeier** | `A+F` | P3 | Predator | 79 | 48.1% | 58.3% | **-10.2%** |
| 7 | **Permafrost Cave-Lion** | `F+U` | P3 | Predator | 34 | 26.5% | 36.1% | **-9.6%** |
| 8 | **Gemsbok Charger** | `A` | P3 | Prey | 148 | 46.3% | 55.2% | **-8.9%** |
| 9 | **Hammerhead Shark** | `Q` | P2 | Predator | 75 | 52.0% | 59.9% | **-7.9%** |
| 10 | **Crucible Grit** | `A` | P3 | Adaptation | 251 | 52.2% | 58.8% | **-6.6%** |
| 11 | **Snow Leopard** | `F` | P2 | Predator | 21 | 31.0% | 36.1% | **-5.2%** |
| 12 | **Forest Gaur** | `V` | P3 | Prey | 237 | 37.3% | 42.3% | **-5.0%** |
| 13 | **Spore-Crown Stag** | `U` | P3 | Prey | 104 | 41.3% | 46.2% | **-4.9%** |
| 14 | **Nurse Log** | `V+U` | P1 | Flora | 116 | 27.2% | 31.7% | **-4.5%** |
| 15 | **Tidal Surge** | `Q` | P2 | Event | 342 | 54.4% | 58.9% | **-4.5%** |

### Low-Play / Situational Card Watchlist (`<15` Games Cast: **3 / 130 cards**)

| Card | Aspect | Pack | Kind | Games Cast | Total Casts | Played WR |
| :--- | :-: | :-: | :--- | :-: | :-: | :-: |
| **Horned Sand-Viper** | `A+U` | P2 | Predator | 4 | 4 | 0.0% |
| **Winter Timberline** | `V+F` | P3 | Event | 5 | 5 | 60.0% |
| **Dry-Season Brushfire** | `V+A` | P2 | Event | 13 | 13 | 53.8% |
