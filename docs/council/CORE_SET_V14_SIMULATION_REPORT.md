# Biomass Accumulators — Core Set v1.4 (DL-022 +10 Phenomena Expansion · 140 Cards) Simulation Report

> **Generated:** 2027-01-01 · **Ruleset:** `GDD.md v1.3` + `DL-019`–`DL-022` (`v1.4` **140-Card Core Set**: 20 Mono/Aspect + 40 Dual · **54/140 = 38.6% Phenomena** · Pack I Phenomena `10 → 15`: `Spring Sunshower`, `Ebb and Flow`, `Upwelling`, `Reef Sanctuary`, `Maelstrom`, `Peat Fog`, `Nomad's Instinct`, `Still of Winter`, `Katabatic Gust`, `Glacial Avalanche`)
> **Harness:** `scripts/sim_v2/` (10 Constructed 36-Card Dual-Aspect Biome Decks `12/12/12` · **140/140 Core Set Cards Covered** · ~44% Phenomena · Zero Biologist Abilities)
> **Sample Size:** **900 Games** (45 unique Biome matchups × 20 games alternating P1/P2 · completed in 8.12s)

---

## 1. Executive Health Dashboard (`v1.2` → `v1.3` → `v1.3.2` → `v1.3.3` → `v1.4`)

| Metric | `v1.2` | `v1.3` | `v1.3.2` | `v1.3.3` | **`v1.4` Result** | Target Band | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **P1 vs. P2 Win Rate** | 51.8% / 48.0% | 51.3% / 48.2% | 48.3% / 49.8% | 48.4% / 49.7% | **49.6%** / **49.4%** (9d) | `48%–52%` | ✅ Healthy |
| **Average Finish Generation** | Gen 7.67 | Gen 8.11 | Gen 8.18 | Gen 8.18 | **Gen 8.20** *(Med 8)* | `Gen 7.8–8.8` | ✅ On Target |
| **Rush Window (`Gen 5–6` Finishes)** | 2.4% | 2.1% | 0.8% | 0.8% | **0.8%** *(0.0% ≤5)* | `2%–15%` | ✅ Clean |
| **Core Mid/Late (`Gen 7–9` Finishes)** | 96.8% | 91.6% | 94.2% | 94.6% | **92.1%** | `70%–92%` | ✅ Strong |
| **Long (`≥ Gen 10`) / Cap (`16`)** | 0.7% *(0.0%)* | 6.3% *(0.0%)* | 5.0% *(0.0%)* | 4.7% *(0.0%)* | **7.1%** *(Cap: 0.0%)* | `< 15% / < 1%` | ✅ No Stalls |
| **Avg First Active Predator Gen** | Gen 5.73 | Gen 5.82 | Gen 5.64 | Gen 5.69 | **Gen 5.73** *(90.5%)* | `Gen 4.5–5.6` | ⚠️ Watch |
| **Biome WR Spread (Max − Min)** | 38.1pp | 50.6pp | 18.3pp | 18.1pp | **23.1pp** *(60.8%–37.8%)* | `≤ 20pp` | ⚠️ Watch |
| **Phenomena vs. Creatures / Player** | *(untracked)* | 6.58 / 5.64 | 6.89 / 5.69 | 6.88 / 5.67 | **7.13** Phenom · **5.66** Cr | `≥ 6.0 & > Cr` | ✅ Spell-Rich |

### Finish Generation Distribution

| Gen | Games | Share |
| :-: | :-: | :-: |
| Gen 6 | 7 | 0.8% |
| Gen 7 | 176 | 19.6% |
| Gen 8 | 413 | 45.9% |
| Gen 9 | 240 | 26.7% |
| Gen 10 | 59 | 6.6% |
| Gen 11 | 5 | 0.6% |

---

## 2. 10-Biome Leaderboard (180 Games Each)

| Rank | Biome | Aspects | Record (W-L-D) | **v1.4 WR** | `v1.3.3` WR | Delta | Avg Gen | 1st Pred | Phenom / Cr |
| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | **A+F Alpine Steppe** | `A+F` | 109-70-1 | **60.8%** 🔥 | 56.7% | +4.1% | 8.18 | 6.14 | 6.68 / 5.76 |
| 2 | **A+U Nocturnal Desert** | `A+U` | 104-75-1 | **58.1%** | 61.1% | -3.0% | 8.41 | 5.88 | 9.16 / 5.94 |
| 3 | **F+U Permafrost Cavern** | `F+U` | 101-76-3 | **56.9%** | 44.4% | +12.5% | 8.51 | 5.61 | 8.09 / 5.23 |
| 4 | **Q+U Abyssal Trench** | `Q+U` | 99-80-1 | **55.3%** | 43.1% | +12.2% | 8.41 | 5.09 | 7.13 / 4.94 |
| 5 | **V+A Savanna** | `V+A` | 92-88-0 | **51.1%** | 54.4% | -3.3% | 7.73 | 6.02 | 6.75 / 5.25 |
| 6 | **V+Q Wetland** | `V+Q` | 89-90-1 | **49.7%** | 47.5% | +2.2% | 7.76 | 5.59 | 6.52 / 5.84 |
| 7 | **V+U Understory** | `V+U` | 79-99-2 | **44.4%** | 45.3% | -0.9% | 7.84 | 5.68 | 5.94 / 6.95 |
| 8 | **V+F Boreal Taiga** | `V+F` | 76-99-5 | **43.6%** | 45.8% | -2.2% | 8.25 | 5.76 | 6.87 / 6.25 |
| 9 | **Q+F Polar Sea** | `Q+F` | 75-103-2 | **42.2%** | 49.2% | -7.0% | 8.69 | 5.45 | 7.17 / 5.08 |
| 10 | **A+Q Tidal Oasis** | `A+Q` | 67-111-2 | **37.8%** ❄️ | 52.5% | -14.7% | 8.25 | 6.24 | 7.01 / 5.32 |

---

## 3. 5-Aspect Meta Rollup (`v1.2` → `v1.3` → `v1.3.2` → `v1.3.3` → `v1.4`)

> **Non-Mirror Aspect WR** excludes games where *both* players share that Aspect (pure head-to-head strength vs. the other 4 Aspects).

| Aspect | `v1.2` | `v1.3` | `v1.3.2` | `v1.3.3` | **v1.4 NM WR** | `1.3.3→1.4` | Avg 1st Pred | Avg Pool B | Avg Above-Cap B |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Umbral (`U`)** | 44.5% | 37.1% | 46.7% | 47.7% | **55.5%** | +7.8% | Gen 5.56 | 22.01 | 2.65 |
| **Arid (`A`)** | 46.5% | 67.4% | 59.2% | 59.3% | **52.9%** | -6.4% | Gen 6.07 | 22.37 | 2.38 |
| **Frigid (`F`)** | 50.0% | 45.6% | 49.6% | 48.5% | **51.4%** | +2.9% | Gen 5.74 | 22.03 | 2.60 |
| **Verdant (`V`)** | 63.7% | 36.6% | 47.4% | 47.4% | **45.8%** | -1.6% | Gen 5.74 | 22.91 | 1.85 |
| **Aquatic (`Q`)** | 45.3% | 63.3% | 47.2% | 47.1% | **44.4%** | -2.7% | Gen 5.58 | 21.26 | 2.66 |

---

## 4. 10×10 Head-to-Head Matchup Matrix (Row WR % vs. Column · 20 Games Each)

| Biome | A+F | A+U | F+U | Q+U | V+A | V+Q | V+U | V+F | Q+F | A+Q |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **A+F** | — | 65% | 50% | 70% | 60% | 70% | 70% | 55% | 40% | 65% |
| **A+U** | 35% | — | 50% | 50% | 45% | 65% | **80%** | 70% | 50% | **75%** |
| **F+U** | 50% | 50% | — | 35% | 45% | 55% | 65% | 70% | 60% | **75%** |
| **Q+U** | 30% | 50% | 60% | — | 60% | 55% | 60% | 70% | 55% | 55% |
| **V+A** | 40% | 55% | 55% | 40% | — | 55% | 45% | 45% | 65% | 60% |
| **V+Q** | 30% | 30% | 45% | 45% | 45% | — | 45% | 50% | **75%** | **80%** |
| **V+U** | *25%* | *20%* | 35% | 40% | 55% | 55% | — | 45% | 65% | 55% |
| **V+F** | 45% | 30% | *20%* | 30% | 55% | 50% | 50% | — | 50% | 50% |
| **Q+F** | 60% | 50% | 40% | 45% | 35% | *25%* | 35% | 45% | — | 40% |
| **A+Q** | 35% | *25%* | *25%* | 45% | 40% | *20%* | 45% | 45% | 55% | — |

**Polarized Matchups (`≥75%` WR):** **A+U Nocturnal Desert** vs. **V+U Understory**: **80%** (16/20) · **V+Q Wetland** vs. **Q+F Polar Sea**: **75%** (15/20) · **A+U Nocturnal Desert** vs. **A+Q Tidal Oasis**: **75%** (15/20) · **F+U Permafrost Cavern** vs. **A+Q Tidal Oasis**: **75%** (15/20) · **V+Q Wetland** vs. **A+Q Tidal Oasis**: **80%** (16/20)

---

## 5. Biomass Economy & Source Breakdown (Avg per Game by Biome)

| Biome | Pool | Hunt Bounty | Gorge | Scavenge | Above-Cap Engine | Steal | Interception | % Above-Cap |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **A+F Alpine Steppe** | 23.98 | 0.47 | 0.06 | 0.06 | 1.65 | 0.00 | 0.00 | 8.5% |
| **A+U Nocturnal Desert** | 22.37 | 0.69 | 0.26 | 0.32 | 1.28 | 0.01 | 0.28 | 10.1% |
| **F+U Permafrost Cavern** | 21.64 | 0.64 | 0.00 | 0.00 | 2.84 | 0.01 | 0.32 | 13.7% |
| **Q+U Abyssal Trench** | 22.35 | 0.42 | 2.14 | 0.00 | 0.27 | 0.01 | 0.19 | 11.2% |
| **V+A Savanna** | 24.00 | 0.21 | 0.04 | 0.07 | 1.44 | 0.00 | 0.00 | 6.8% |
| **V+Q Wetland** | 23.49 | 0.14 | 0.69 | 0.00 | 1.19 | 0.00 | 0.00 | 7.9% |
| **V+U Understory** | 21.69 | 0.11 | 0.00 | 0.00 | 1.62 | 0.00 | 0.08 | 7.4% |
| **V+F Boreal Taiga** | 22.44 | 0.20 | 0.00 | 0.00 | 1.69 | 0.00 | 0.00 | 7.8% |
| **Q+F Polar Sea** | 20.06 | 0.45 | 0.96 | 0.00 | 1.37 | 0.00 | 0.00 | 12.2% |
| **A+Q Tidal Oasis** | 19.13 | 0.40 | 1.09 | 0.00 | 1.48 | 0.00 | 0.00 | 13.5% |

---

## 6. Core Mechanic & Interaction Telemetry (Across All 900 Games)

| Mechanic | Total Count | Avg / Game |
| :--- | :-: | :-: |
| **Phenomena Cast (Events + Weather + Adaptations)** | 12838 | 14.26 *(7.13/player)* |
| **Creatures Played (Prey + Predators)** | 10182 | 11.31 *(5.66/player)* |
| **Flora Played / Pitched** | 10114 | 11.24 *(5.62/player)* |
| **`Perish` Triggers** | 1069 | 1.19 |
| **`Displace` / `Apex Displace` Plays** | 2733 | 3.04 |
| **Universal `Prune` Actions (vs. Invasive)** | 116 | 0.13 |
| **Weather Casts** | 2772 | 3.08 |
| **`Evaporate` Clears** | 271 | 0.30 |
| **`Linger` Extensions** | 324 | 0.36 |
| **Forecast `Flush` Clears** | 32 | 0.04 |

---

## 7. Card-Level Telemetry (All 140 Core Set Cards)

> **WR Delta** = `(Player WR when card was cast) − (Expected baseline WR of the Biomes that cast it)`. Positive Delta isolates cards genuinely carrying games above their Biome average.

### Top 15 Overperforming Cards (`≥20` Games Cast)

| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |
| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |
| 1 | **Reaper's Toll** | `U` | P3 | Event | 81 | 85.2% | 56.4% | **+28.8%** |
| 2 | **Timber Wolf** | `V` | P2 | Predator | 30 | 60.0% | 43.6% | **+16.4%** |
| 3 | **Clouded Leopard** | `V+U` | P3 | Predator | 48 | 60.4% | 44.4% | **+16.0%** |
| 4 | **Maelstrom** | `Q` | P3 | Event | 66 | 63.6% | 50.4% | **+13.3%** |
| 5 | **Mycorrhizal Bloom** | `V+U` | P2 | Event | 22 | 54.5% | 44.4% | **+10.1%** |
| 6 | **Primeval Climax** | `V` | P3 | Adaptation | 230 | 55.9% | 46.8% | **+9.1%** |
| 7 | **Dusk-Leech Moth** | `U` | P2 | Prey | 136 | 65.1% | 56.4% | **+8.7%** |
| 8 | **Katabatic Gust** | `F` | P2 | Event | 90 | 60.0% | 51.6% | **+8.4%** |
| 9 | **Trapdoor Huntsman** | `U` | P2 | Predator | 29 | 65.5% | 57.4% | **+8.1%** |
| 10 | **Permafrost Reign** | `F` | P3 | Adaptation | 264 | 57.8% | 50.6% | **+7.2%** |
| 11 | **Arctic Wolf** | `F` | P2 | Predator | 364 | 57.0% | 49.9% | **+7.1%** |
| 12 | **Caracal Striker** | `A` | P2 | Predator | 70 | 57.9% | 50.8% | **+7.0%** |
| 13 | **Martial Eagle** | `A` | P3 | Predator | 202 | 57.9% | 51.0% | **+6.9%** |
| 14 | **Taiga Larch** | `V+F` | P1 | Flora | 77 | 50.0% | 43.6% | **+6.4%** |
| 15 | **Permafrost Cave-Lion** | `F+U` | P3 | Predator | 27 | 63.0% | 56.9% | **+6.0%** |

### Bottom 15 Underperforming Cards (`≥20` Games Cast)

| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |
| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |
| 1 | **Hammerhead Shark** | `Q` | P2 | Predator | 81 | 34.6% | 49.5% | **-14.9%** |
| 2 | **Salt-Flat Flamingo** | `A+Q` | P1 | Prey | 21 | 23.8% | 37.8% | **-14.0%** |
| 3 | **Savanna Bull Elephant** | `V+A` | P3 | Prey | 78 | 39.7% | 51.1% | **-11.4%** |
| 4 | **Snow Leopard** | `F` | P2 | Predator | 32 | 46.9% | 56.9% | **-10.1%** |
| 5 | **Gemsbok Charger** | `A` | P3 | Prey | 133 | 45.5% | 55.0% | **-9.5%** |
| 6 | **Taiga Wolverine** | `V+F` | P2 | Predator | 30 | 35.0% | 43.6% | **-8.6%** |
| 7 | **Spore-Crown Stag** | `U` | P3 | Prey | 119 | 47.1% | 54.5% | **-7.4%** |
| 8 | **Steppe Lammergeier** | `A+F` | P3 | Predator | 79 | 54.4% | 60.8% | **-6.4%** |
| 9 | **Reef Manta** | `Q` | P1 | Prey | 49 | 41.8% | 48.1% | **-6.2%** |
| 10 | **Red-Dust Haboob** | `A` | P3 | Weather | 211 | 46.4% | 51.9% | **-5.5%** |
| 11 | **Forest Gaur** | `V` | P3 | Prey | 210 | 41.7% | 47.1% | **-5.4%** |
| 12 | **Death-Cap Hopper** | `U` | P1 | Prey | 27 | 48.1% | 53.5% | **-5.4%** |
| 13 | **Vampire Squid** | `Q+U` | P2 | Prey | 104 | 50.0% | 55.3% | **-5.3%** |
| 14 | **Giant Capybara** | `V+Q` | P2 | Prey | 87 | 44.8% | 49.7% | **-4.9%** |
| 15 | **Wadi Monitor** | `A+Q` | P2 | Predator | 50 | 33.0% | 37.8% | **-4.8%** |

### Low-Play / Situational Card Watchlist (`<15` Games Cast: **4 / 140 cards**)

| Card | Aspect | Pack | Kind | Games Cast | Total Casts | Played WR |
| :--- | :-: | :-: | :--- | :-: | :-: | :-: |
| **Horned Sand-Viper** | `A+U` | P2 | Predator | 7 | 7 | 85.7% |
| **Dry-Season Brushfire** | `V+A` | P2 | Event | 14 | 14 | 57.1% |
| **Harp Seal** | `Q+F` | P1 | Prey | 14 | 14 | 35.7% |
| **Abyssal Anglerfish** | `Q+U` | P2 | Predator | 14 | 15 | 78.6% |

### `v1.4` (`DL-022`) New Phenomena Telemetry (All 10 New Cards)

| Card | Aspect | Pack | Kind | Games Cast | Total Casts | Played WR | Baseline WR | **WR Delta** |
| :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: | :-: |
| **Spring Sunshower** | `V` | P1 | Weather | 285 | 285 | 51.1% | 50.5% | **+0.6%** |
| **Ebb and Flow** | `Q` | P1 | Event | 486 | 486 | 46.8% | 46.5% | **+0.3%** |
| **Upwelling** | `Q` | P2 | Event | 194 | 194 | 57.5% | 53.3% | **+4.1%** |
| **Reef Sanctuary** | `Q` | P2 | Adaptation | 287 | 287 | 37.5% | 40.0% | **-2.5%** |
| **Maelstrom** | `Q` | P3 | Event | 66 | 66 | 63.6% | 50.4% | **+13.3%** |
| **Peat Fog** | `U` | P1 | Weather | 451 | 453 | 51.2% | 52.3% | **-1.1%** |
| **Nomad's Instinct** | `A` | P1 | Adaptation | 478 | 478 | 55.5% | 56.7% | **-1.2%** |
| **Still of Winter** | `F` | P1 | Event | 232 | 232 | 46.3% | 51.0% | **-4.7%** |
| **Katabatic Gust** | `F` | P2 | Event | 90 | 90 | 60.0% | 51.6% | **+8.4%** |
| **Glacial Avalanche** | `F` | P3 | Event | 63 | 63 | 50.0% | 48.4% | **+1.6%** |
