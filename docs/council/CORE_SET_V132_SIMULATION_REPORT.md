# Biomass Accumulators — Core Set v1.3.2 (DL-020 Precision Pass) Simulation Report

> **Generated:** 2027-01-01 · **Ruleset:** `GDD.md v1.3` + `DL-019` + `DL-020` (`v1.3.2` Precision Pass: Opposing Bounce requires `Exposed` or `Stressed` · `Scorched Charge` no Impulse draw · `Leatherback` `2F` · `Pyroclastic Surge` Parch 1 · `Primeval Climax` `+2B/+3B` · `Spore-Crown Stag` `4F/Exile 1` · `Winter Timberline` `2E/OR` · `Nurse Log` Saprophyte synergy · `Mycorrhizal Bloom` Mode 2 `+1B` · `Rime-Back Badger` `Braced 2`)
> **Harness:** `scripts/sim_v2/` (10 Constructed 36-Card Dual-Aspect Biome Decks `12/12/12` · **130/130 Core Set Cards Covered** · ~40% Phenomena · Zero Biologist Abilities)
> **Sample Size:** **900 Games** (45 unique Biome matchups × 20 games alternating P1/P2 · completed in 8.41s)

---

## 1. Executive Health Dashboard (`v1.2` → `v1.3` → `v1.3.1` → `v1.3.2`)

| Metric | `v1.2` Baseline | `v1.3` Overhaul | `v1.3.1` (`DL-019`) | **`v1.3.2` Result** | Target Band | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **P1 vs. P2 Win Rate** | 51.8% / 48.0% | 51.3% / 48.2% | 51.3% / 48.4% | **48.3%** / **49.8%** (17d) | `48%–52%` | ✅ Healthy |
| **Average Finish Generation** | Gen 7.67 | Gen 8.11 | Gen 8.29 | **Gen 8.18** *(Med 8)* | `Gen 7.8–8.8` | ✅ On Target |
| **Rush Window (`Gen 5–6` Finishes)** | 2.4% | 2.1% | 1.3% | **0.8%** *(0.0% ≤5)* | `2%–15%` | ✅ Clean |
| **Core Mid/Late (`Gen 7–9` Finishes)** | 96.8% | 91.6% | 88.2% | **94.2%** | `70%–92%` | ✅ Strong |
| **Long (`≥ Gen 10`) / Cap (`16`)** | 0.7% *(0.0% cap)* | 6.3% *(0.0% cap)* | 10.4% *(0.0% cap)* | **5.0%** *(Cap: 0.0%)* | `< 15% / < 1%` | ✅ No Stalls |
| **Avg First Active Predator Gen** | Gen 5.73 | Gen 5.82 | Gen 5.76 | **Gen 5.64** *(90.3%)* | `Gen 4.5–5.6` | ⚠️ Watch |
| **Biome WR Spread (Max − Min)** | 38.1pp *(72.5–34.4)* | 50.6pp *(68.9–18.3)* | 37.5pp *(69.2–31.7)* | **18.3pp** *(60.3%–41.9%)* | `≤ 20pp` | ✅ Tight |
| **Phenomena vs. Creatures / Player** | *(untracked)* | 6.58 / 5.64 | 6.93 / 5.96 | **6.89** Phenom · **5.69** Cr | `≥ 6.0 & > Cr` | ✅ Spell-Rich |

### Finish Generation Distribution

| Gen | Games | Share |
| :-: | :-: | :-: |
| Gen 6 | 7 | 0.8% |
| Gen 7 | 163 | 18.1% |
| Gen 8 | 437 | 48.6% |
| Gen 9 | 248 | 27.6% |
| Gen 10 | 41 | 4.6% |
| Gen 11 | 3 | 0.3% |
| Gen 12 | 1 | 0.1% |

---

## 2. 10-Biome Leaderboard (180 Games Each)

| Rank | Biome | Aspects | Record (W-L-D) | **v1.3.2 WR** | `v1.3.1` WR | Delta | Avg Gen | 1st Pred | Phenom / Cr |
| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | **A+U Nocturnal Desert** | `A+U` | 107-70-3 | **60.3%** 🔥 | 49.4% | +10.9% | 8.34 | 5.69 | 8.61 / 5.96 |
| 2 | **A+F Alpine Steppe** | `A+F` | 101-78-1 | **56.4%** | 58.3% | -1.9% | 8.21 | 5.96 | 6.78 / 5.96 |
| 3 | **V+A Savanna** | `V+A` | 97-79-4 | **55.0%** | 53.6% | +1.4% | 7.73 | 5.78 | 6.82 / 5.48 |
| 4 | **A+Q Tidal Oasis** | `A+Q` | 94-84-2 | **52.8%** | 69.2% | -16.4% | 8.21 | 6.01 | 7.08 / 5.53 |
| 5 | **Q+F Polar Sea** | `Q+F` | 86-91-3 | **48.6%** | 58.3% | -9.7% | 8.61 | 5.55 | 6.99 / 4.98 |
| 6 | **V+Q Wetland** | `V+Q` | 85-92-3 | **48.1%** | 49.2% | -1.1% | 7.79 | 5.44 | 6.28 / 5.62 |
| 7 | **V+F Boreal Taiga** | `V+F` | 84-91-5 | **48.1%** | 36.1% | +12.0% | 8.29 | 5.73 | 6.87 / 6.23 |
| 8 | **F+U Permafrost Cavern** | `F+U` | 80-95-5 | **45.8%** | 36.1% | +9.7% | 8.41 | 5.63 | 7.68 / 5.21 |
| 9 | **Q+U Abyssal Trench** | `Q+U` | 76-101-3 | **43.1%** | 58.1% | -15.0% | 8.36 | 5.13 | 6.22 / 5.07 |
| 10 | **V+U Understory** | `V+U` | 73-102-5 | **41.9%** | 31.7% | +10.2% | 7.91 | 5.59 | 5.54 / 6.84 |

---

## 3. 5-Aspect Meta Rollup (`v1.2` → `v1.3` → `v1.3.1` → `v1.3.2`)

> **Non-Mirror Aspect WR** excludes games where *both* players share that Aspect (pure head-to-head strength vs. the other 4 Aspects).

| Aspect | `v1.2` NM | `v1.3` NM | `v1.3.1` NM | **v1.3.2 Non-Mirror WR** | `v1.3.1→1.3.2` | Avg 1st Pred | Avg Pool B | Avg Above-Cap B | Avg Siphon B |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Arid (`A`)** | 46.5% | 67.4% | 61.5% | **59.2%** | -2.3% | Gen 5.86 | 22.54 | 2.62 | 0.09 |
| **Frigid (`F`)** | 50.0% | 45.6% | 45.8% | **49.6%** | +3.8% | Gen 5.72 | 21.54 | 2.92 | 0.10 |
| **Verdant (`V`)** | 63.7% | 36.6% | 39.0% | **47.4%** | +8.4% | Gen 5.63 | 22.73 | 2.11 | 0.04 |
| **Aquatic (`Q`)** | 45.3% | 63.3% | 63.0% | **47.2%** | -15.8% | Gen 5.52 | 21.20 | 3.03 | 0.12 |
| **Umbral (`U`)** | 44.5% | 37.1% | 40.7% | **46.7%** | +6.0% | Gen 5.51 | 21.44 | 2.42 | 0.36 |

---

## 4. 10×10 Head-to-Head Matchup Matrix (Row WR % vs. Column · 20 Games Each)

| Biome | A+U | A+F | V+A | A+Q | Q+F | V+Q | V+F | F+U | Q+U | V+U |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **A+U** | — | **75%** | 55% | 65% | 55% | 60% | 40% | 35% | **80%** | 70% |
| **A+F** | *25%* | — | 70% | 40% | 65% | 60% | 55% | 45% | 65% | **80%** |
| **V+A** | 45% | 30% | — | 50% | 50% | 50% | 50% | 65% | **80%** | 65% |
| **A+Q** | 35% | 60% | 50% | — | 40% | 65% | 35% | 55% | 65% | 65% |
| **Q+F** | 45% | 35% | 40% | 60% | — | 55% | 60% | 60% | 40% | 35% |
| **V+Q** | 35% | 40% | 50% | 35% | 40% | — | 70% | 60% | 45% | 50% |
| **V+F** | 60% | 45% | 50% | 60% | 40% | 30% | — | 55% | 35% | 45% |
| **F+U** | 60% | 55% | 35% | 45% | 40% | 35% | 35% | — | 40% | 55% |
| **Q+U** | *20%* | 35% | *20%* | 30% | 60% | 55% | 55% | 60% | — | 45% |
| **V+U** | *25%* | *15%* | *25%* | 35% | 65% | 50% | 55% | 40% | 55% | — |

**Polarized Matchups (`≥75%` WR):** **A+U Nocturnal Desert** vs. **Q+U Abyssal Trench**: **80%** (16/20) · **A+U Nocturnal Desert** vs. **A+F Alpine Steppe**: **75%** (15/20) · **A+F Alpine Steppe** vs. **V+U Understory**: **80%** (16/20) · **V+A Savanna** vs. **Q+U Abyssal Trench**: **80%** (16/20)

---

## 5. Biomass Economy & Source Breakdown (Avg per Game by Biome)

| Biome | Pool | Hunt Bounty | Gorge | Scavenge | Above-Cap Engine | Steal | Interception | % Above-Cap |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **A+U Nocturnal Desert** | 22.63 | 0.67 | 0.29 | 0.41 | 1.14 | 0.14 | 0.21 | 9.8% |
| **A+F Alpine Steppe** | 23.01 | 0.44 | 0.07 | 0.05 | 1.69 | 0.00 | 0.00 | 8.9% |
| **V+A Savanna** | 23.38 | 0.37 | 0.03 | 0.03 | 1.84 | 0.00 | 0.00 | 8.9% |
| **A+Q Tidal Oasis** | 21.14 | 0.53 | 1.26 | 0.00 | 1.68 | 0.00 | 0.00 | 14.1% |
| **Q+F Polar Sea** | 20.05 | 0.36 | 0.82 | 0.00 | 2.78 | 0.00 | 0.00 | 16.5% |
| **V+Q Wetland** | 22.74 | 0.16 | 0.69 | 0.00 | 1.57 | 0.00 | 0.00 | 9.6% |
| **V+F Boreal Taiga** | 22.81 | 0.23 | 0.00 | 0.00 | 1.91 | 0.00 | 0.00 | 8.6% |
| **F+U Permafrost Cavern** | 20.31 | 0.57 | 0.00 | 0.00 | 2.77 | 0.11 | 0.31 | 13.9% |
| **Q+U Abyssal Trench** | 20.88 | 0.28 | 1.73 | 0.00 | 0.24 | 0.01 | 0.48 | 9.5% |
| **V+U Understory** | 21.96 | 0.15 | 0.00 | 0.00 | 1.44 | 0.05 | 0.11 | 6.7% |

---

## 6. Core Mechanic & Interaction Telemetry (Across All 900 Games)

| Mechanic | Total Count | Avg / Game |
| :--- | :-: | :-: |
| **Phenomena Cast (Events + Weather + Adaptations)** | 12396 | 13.77 *(6.89/player)* |
| **Creatures Played (Prey + Predators)** | 10235 | 11.37 *(5.69/player)* |
| **Flora Played / Pitched** | 10152 | 11.28 *(5.64/player)* |
| **`Perish` Triggers** | 1065 | 1.18 |
| **`Displace` / `Apex Displace` Plays** | 2623 | 2.91 |
| **Universal `Prune` Actions (vs. Invasive)** | 103 | 0.11 |
| **Weather Casts** | 2523 | 2.80 |
| **`Evaporate` Clears** | 195 | 0.22 |
| **`Linger` Extensions** | 232 | 0.26 |
| **Forecast `Flush` Clears** | 41 | 0.05 |

---

## 7. Card-Level Telemetry (All 130 Core Set Cards)

> **WR Delta** = `(Player WR when card was cast) − (Expected baseline WR of the Biomes that cast it)`. Positive Delta isolates cards genuinely carrying games above their Biome average.

### Top 15 Overperforming Cards (`≥20` Games Cast)

| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |
| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |
| 1 | **Reaper's Toll** | `U` | P3 | Event | 57 | 87.7% | 51.4% | **+36.3%** |
| 2 | **Trapdoor Huntsman** | `U` | P2 | Predator | 39 | 71.8% | 54.0% | **+17.8%** |
| 3 | **Clouded Leopard** | `V+U` | P3 | Predator | 32 | 57.8% | 41.9% | **+15.9%** |
| 4 | **Winter Timberline** | `V+F` | P3 | Event | 20 | 62.5% | 48.1% | **+14.4%** |
| 5 | **Permafrost Cave-Lion** | `F+U` | P3 | Predator | 33 | 56.1% | 45.8% | **+10.2%** |
| 6 | **Riptide** | `Q` | P1 | Event | 395 | 57.8% | 48.0% | **+9.8%** |
| 7 | **Cleaner Wrasse** | `Q` | P2 | Prey | 69 | 58.0% | 48.6% | **+9.4%** |
| 8 | **Flash Flood** | `A+Q` | P3 | Event | 62 | 61.3% | 52.8% | **+8.5%** |
| 9 | **Death-Cap Hopper** | `U` | P1 | Prey | 37 | 51.4% | 44.1% | **+7.3%** |
| 10 | **Titan Corpse-Flower** | `U` | P3 | Flora | 227 | 50.7% | 43.6% | **+7.1%** |
| 11 | **Dusk-Leech Moth** | `U` | P2 | Prey | 160 | 51.6% | 44.8% | **+6.8%** |
| 12 | **Caracal Striker** | `A` | P2 | Predator | 75 | 61.3% | 54.8% | **+6.6%** |
| 13 | **Primeval Climax** | `V` | P3 | Adaptation | 232 | 53.4% | 47.7% | **+5.8%** |
| 14 | **Sidewinder Stalker** | `A` | P2 | Predator | 299 | 61.5% | 55.9% | **+5.6%** |
| 15 | **Pyroclastic Surge** | `A` | P3 | Event | 236 | 61.0% | 55.9% | **+5.1%** |

### Bottom 15 Underperforming Cards (`≥20` Games Cast)

| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |
| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |
| 1 | **Snow Leopard** | `F` | P2 | Predator | 32 | 31.3% | 45.8% | **-14.6%** |
| 2 | **Leopard Seal** | `Q+F` | P2 | Predator | 22 | 34.1% | 48.6% | **-14.5%** |
| 3 | **Steppe Lammergeier** | `A+F` | P3 | Predator | 82 | 43.9% | 56.4% | **-12.5%** |
| 4 | **Savanna Bull Elephant** | `V+A` | P3 | Prey | 68 | 42.6% | 55.0% | **-12.4%** |
| 5 | **Vampire Squid** | `Q+U` | P2 | Prey | 95 | 32.6% | 43.1% | **-10.4%** |
| 6 | **Krill Swarm** | `Q` | P1 | Prey | 200 | 38.0% | 47.9% | **-9.9%** |
| 7 | **Red-Dust Haboob** | `A` | P3 | Weather | 205 | 48.8% | 57.2% | **-8.4%** |
| 8 | **Giant River Otter** | `V+Q` | P3 | Predator | 66 | 40.2% | 48.1% | **-7.9%** |
| 9 | **Altai Ibex** | `A+F` | P2 | Prey | 73 | 48.6% | 56.4% | **-7.8%** |
| 10 | **Whale Fall** | `Q+U` | P3 | Event | 46 | 37.0% | 43.1% | **-6.1%** |
| 11 | **Dune Deathstalker** | `A+U` | P2 | Prey | 141 | 54.3% | 60.3% | **-6.0%** |
| 12 | **Gemsbok Charger** | `A` | P3 | Prey | 120 | 51.2% | 57.1% | **-5.9%** |
| 13 | **Umbrella Acacia** | `V+A` | P1 | Flora | 79 | 49.4% | 55.0% | **-5.6%** |
| 14 | **Wadi Monitor** | `A+Q` | P2 | Predator | 54 | 47.2% | 52.8% | **-5.6%** |
| 15 | **Silverback Guardian** | `V` | P3 | Predator | 199 | 40.7% | 45.6% | **-4.9%** |

### Low-Play / Situational Card Watchlist (`<15` Games Cast: **2 / 130 cards**)

| Card | Aspect | Pack | Kind | Games Cast | Total Casts | Played WR |
| :--- | :-: | :-: | :--- | :-: | :-: | :-: |
| **Horned Sand-Viper** | `A+U` | P2 | Predator | 8 | 8 | 62.5% |
| **Dry-Season Brushfire** | `V+A` | P2 | Event | 13 | 13 | 76.9% |
