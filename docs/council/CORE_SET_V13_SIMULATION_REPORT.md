# Biomass Accumulators — Core Set v1.3 (130-Card) Simulation Report

> **Generated:** 2027-01-01 · **Ruleset:** `GDD.md v1.3` (`DL-017` + `DL-018`: 26 Biomass Goal · Flatter Pool Curve · 2→3 Dawn Draw · Max Hand 10 · Zero Pack I `Abundant` · Pack III `4–5E` Haymakers · Rush & Anti-Rush Phenomena)
> **Harness:** `scripts/sim_v2/` (10 Constructed 36-Card Dual-Aspect Biome Decks `12/12/12` · **130/130 Core Set Cards Covered** · ~40% Phenomena · Zero Biologist Abilities)
> **Sample Size:** **900 Games** (45 unique Biome matchups × 20 games alternating P1/P2 · completed in 7.56s)

---

## 1. Executive Health Dashboard & `v1.2` → `v1.3` Delta

| Metric | `v1.2` Baseline | **`v1.3` Result** | Delta | Target Band | Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **P1 vs. P2 Win Rate** | 51.8% / 48.0% | **51.3%** / **48.2%** (4d) | -0.5% | `47%–53%` | ✅ Healthy |
| **Average Finish Generation** | Gen 7.67 *(Med 8)* | **Gen 8.11** *(Med 8)* | +0.44 | `Gen 7.0–9.0` | ✅ On Target |
| **Rush Window (`Gen 5–6` Finishes)** | 2.4% *(0.0% ≤5)* | **2.1%** *(0.0% ≤5)* | -0.3% | `5%–15%` | ⚠️ Watch |
| **Core Mid/Late (`Gen 7–9` Finishes)** | 96.8% | **91.6%** | -5.2% | `70%–90%` | ✅ Strong |
| **Long (`≥ Gen 10`) / Cap (`16`)** | 0.7% *(0.0% cap)* | **6.3%** *(Cap: 0.0%)* | +5.6% | `< 15% / < 1%` | ✅ No Stalls |
| **Avg First Active Predator Gen** | Gen 5.73 *(87.6%)* | **Gen 5.82** *(84.8%)* | +0.09 | `Gen 4.2–5.2` | ⚠️ Slow |
| **Biome WR Spread (Max − Min)** | 72.5%–34.4% *(38.1pp)* | **68.9%–18.3%** *(50.6pp)* | +12.5pp | `≤ 20pp` | ⚠️ Watch |
| **Phenomena vs. Creatures / Player-Game** | *(not tracked)* | **6.58** Phenom · **5.64** Cr · **5.58** Flora | **0.81**/Gen vs **0.69**/Gen | `Phenom ≈ Cr` | ✅ Spell-Rich |

### Finish Generation Distribution

| Gen | Games | Share |
| :-: | :-: | :-: |
| Gen 6 | 19 | 2.1% |
| Gen 7 | 207 | 23.0% |
| Gen 8 | 390 | 43.3% |
| Gen 9 | 227 | 25.2% |
| Gen 10 | 51 | 5.7% |
| Gen 11 | 5 | 0.6% |
| Gen 12 | 1 | 0.1% |

---

## 2. 10-Biome Leaderboard (180 Games Each)

| Rank | Biome | Aspects | Record (W-L-D) | **v1.3 WR** | `v1.2` WR | Delta | Avg Gen | 1st Pred | Phenom / Cr |
| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | **A+Q Tidal Oasis** | `A+Q` | 123-55-2 | **68.9%** 🔥 | 56.1% | +12.8% | 8.13 | 6.42 | 7.73 / 5.36 |
| 2 | **A+F Alpine Steppe** | `A+F` | 114-66-0 | **63.3%** 🔥 | 34.4% | +28.9% | 7.93 | 6.05 | 6.61 / 5.75 |
| 3 | **Q+U Abyssal Trench** | `Q+U` | 105-75-0 | **58.3%** | 34.7% | +23.6% | 8.35 | 5.44 | 6.14 / 5.27 |
| 4 | **A+U Nocturnal Desert** | `A+U` | 104-76-0 | **57.8%** | 45.0% | +12.8% | 8.18 | 5.71 | 8.37 / 5.96 |
| 5 | **V+A Savanna** | `V+A` | 101-78-1 | **56.4%** | 55.0% | +1.4% | 7.63 | 5.83 | 5.94 / 5.30 |
| 6 | **Q+F Polar Sea** | `Q+F` | 101-78-1 | **56.4%** | 38.6% | +17.8% | 8.62 | 5.80 | 7.09 / 5.34 |
| 7 | **V+Q Wetland** | `V+Q` | 92-85-3 | **51.9%** | 58.1% | -6.2% | 8.03 | 5.79 | 5.71 / 5.86 |
| 8 | **V+F Boreal Taiga** | `V+F` | 67-112-1 | **37.5%** ❄️ | 72.5% | -35.0% | 8.12 | 5.85 | 6.13 / 5.69 |
| 9 | **F+U Permafrost Cavern** | `F+U` | 56-124-0 | **31.1%** ❄️ | 54.4% | -23.3% | 8.24 | 5.64 | 7.35 / 5.19 |
| 10 | **V+U Understory** | `V+U` | 33-147-0 | **18.3%** ❄️ | 51.1% | -32.8% | 7.91 | 5.77 | 4.74 / 6.68 |

---

## 3. 5-Aspect Meta Rollup (`v1.2` → `v1.3`)

> **Non-Mirror Aspect WR** excludes games where *both* players share that Aspect (pure head-to-head strength vs. the other 4 Aspects).

| Aspect | Raw WR (720 games) | **v1.3 Non-Mirror WR** | `v1.2` Non-Mirror | Delta | Avg 1st Pred | Avg Pool B | Avg Above-Cap B | Avg Siphon B |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Arid (`A`)** | 61.6% | **67.4%** | 46.5% | +20.9% | Gen 6.01 | 20.51 | 4.74 | 0.09 |
| **Aquatic (`Q`)** | 58.9% | **63.3%** | 45.3% | +18.0% | Gen 5.85 | 20.93 | 4.10 | 0.12 |
| **Frigid (`F`)** | 47.1% | **45.6%** | 50.0% | -4.4% | Gen 5.83 | 19.64 | 3.36 | 0.09 |
| **Umbral (`U`)** | 41.4% | **37.1%** | 44.5% | -7.4% | Gen 5.63 | 18.99 | 2.82 | 0.32 |
| **Verdant (`V`)** | 41.0% | **36.6%** | 63.7% | -27.1% | Gen 5.81 | 20.16 | 2.33 | 0.03 |

---

## 4. 10×10 Head-to-Head Matchup Matrix (Row WR % vs. Column · 20 Games Each)

| Biome | A+Q | A+F | Q+U | A+U | V+A | Q+F | V+Q | V+F | F+U | V+U |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **A+Q** | — | **75%** | 70% | 55% | 45% | 55% | 60% | **85%** | **90%** | **80%** |
| **A+F** | *25%* | — | 60% | 40% | 70% | 65% | **80%** | **80%** | 55% | **95%** |
| **Q+U** | 30% | 40% | — | 45% | 50% | 60% | 65% | 60% | **85%** | **90%** |
| **A+U** | 45% | 60% | 55% | — | 50% | 40% | 50% | 70% | 55% | **95%** |
| **V+A** | 55% | 30% | 50% | 50% | — | 45% | 45% | **75%** | **75%** | **80%** |
| **Q+F** | 45% | 35% | 40% | 60% | 55% | — | 50% | **75%** | 70% | **75%** |
| **V+Q** | 35% | *20%* | 35% | 50% | 50% | 45% | — | 70% | **80%** | **75%** |
| **V+F** | *10%* | *20%* | 40% | 30% | *25%* | *25%* | 30% | — | **75%** | **80%** |
| **F+U** | *10%* | 45% | *15%* | 45% | *25%* | 30% | *20%* | *25%* | — | 65% |
| **V+U** | *20%* | *5%* | *10%* | *5%* | *20%* | *25%* | *25%* | *20%* | 35% | — |

**Polarized Matchups (`≥75%` WR):** **A+Q Tidal Oasis** vs. **V+F Boreal Taiga**: **85%** (17/20) · **A+Q Tidal Oasis** vs. **F+U Permafrost Cavern**: **90%** (18/20) · **A+Q Tidal Oasis** vs. **V+U Understory**: **80%** (16/20) · **A+Q Tidal Oasis** vs. **A+F Alpine Steppe**: **75%** (15/20) · **A+F Alpine Steppe** vs. **V+Q Wetland**: **80%** (16/20) · **A+F Alpine Steppe** vs. **V+F Boreal Taiga**: **80%** (16/20) · **A+F Alpine Steppe** vs. **V+U Understory**: **95%** (19/20) · **Q+U Abyssal Trench** vs. **V+U Understory**: **90%** (18/20) · **A+U Nocturnal Desert** vs. **V+U Understory**: **95%** (19/20) · **V+A Savanna** vs. **V+F Boreal Taiga**: **75%** (15/20) · **V+A Savanna** vs. **V+U Understory**: **80%** (16/20) · **Q+F Polar Sea** vs. **V+F Boreal Taiga**: **75%** (15/20) · **Q+F Polar Sea** vs. **V+U Understory**: **75%** (15/20) · **V+Q Wetland** vs. **V+U Understory**: **75%** (15/20) · **V+F Boreal Taiga** vs. **V+U Understory**: **80%** (16/20) · **Q+U Abyssal Trench** vs. **F+U Permafrost Cavern**: **85%** (17/20) · **V+A Savanna** vs. **F+U Permafrost Cavern**: **75%** (15/20) · **V+Q Wetland** vs. **F+U Permafrost Cavern**: **80%** (16/20) · **V+F Boreal Taiga** vs. **F+U Permafrost Cavern**: **75%** (15/20)

---

## 5. Biomass Economy & Source Breakdown (Avg per Game by Biome)

| Biome | Pool | Hunt Bounty | Gorge | Scavenge | Above-Cap Engine | Steal | Interception | % Above-Cap |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **A+Q Tidal Oasis** | 20.48 | 0.34 | 1.70 | 0.00 | 3.64 | 0.00 | 0.00 | 21.7% |
| **A+F Alpine Steppe** | 20.91 | 0.47 | 0.06 | 0.08 | 3.93 | 0.00 | 0.00 | 17.8% |
| **Q+U Abyssal Trench** | 21.04 | 0.21 | 2.86 | 0.00 | 0.42 | 0.02 | 0.44 | 14.0% |
| **A+U Nocturnal Desert** | 19.92 | 0.57 | 0.25 | 0.35 | 3.26 | 0.18 | 0.18 | 17.9% |
| **V+A Savanna** | 20.74 | 0.33 | 0.06 | 0.06 | 3.88 | 0.00 | 0.00 | 17.2% |
| **Q+F Polar Sea** | 20.29 | 0.29 | 1.63 | 0.00 | 2.69 | 0.00 | 0.00 | 18.5% |
| **V+Q Wetland** | 21.92 | 0.20 | 0.94 | 0.00 | 1.46 | 0.00 | 0.00 | 10.6% |
| **V+F Boreal Taiga** | 20.17 | 0.28 | 0.00 | 0.00 | 1.37 | 0.00 | 0.00 | 7.6% |
| **F+U Permafrost Cavern** | 17.18 | 0.46 | 0.00 | 0.00 | 2.17 | 0.08 | 0.29 | 13.0% |
| **V+U Understory** | 17.82 | 0.10 | 0.00 | 0.00 | 0.64 | 0.04 | 0.07 | 4.0% |

---

## 6. Core Mechanic & Interaction Telemetry (Across All 900 Games)

| Mechanic | Total Count | Avg / Game |
| :--- | :-: | :-: |
| **Phenomena Cast (Events + Weather + Adaptations)** | 11848 | 13.16 *(6.58/player)* |
| **Creatures Played (Prey + Predators)** | 10151 | 11.28 *(5.64/player)* |
| **Flora Played / Pitched** | 10052 | 11.17 *(5.58/player)* |
| **`Perish` Triggers** | 963 | 1.07 |
| **`Displace` / `Apex Displace` Plays** | 2289 | 2.54 |
| **Universal `Prune` Actions (vs. Invasive)** | 93 | 0.10 |
| **Weather Casts** | 2282 | 2.54 |
| **`Evaporate` Clears** | 151 | 0.17 |
| **`Linger` Extensions** | 189 | 0.21 |
| **Forecast `Flush` Clears** | 34 | 0.04 |

---

## 7. Card-Level Telemetry (All 130 Core Set Cards)

> **WR Delta** = `(Player WR when card was cast) − (Expected baseline WR of the Biomes that cast it)`. Positive Delta isolates cards genuinely carrying games above their Biome average.

### Top 15 Overperforming Cards (`≥20` Games Cast)

| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |
| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |
| 1 | **Reaper's Toll** | `U` | P3 | Event | 51 | 80.4% | 45.6% | **+34.8%** |
| 2 | **Orca Matriarch** | `Q` | P3 | Predator | 22 | 81.8% | 61.6% | **+20.2%** |
| 3 | **Clouded Leopard** | `V+U` | P3 | Predator | 26 | 38.5% | 18.3% | **+20.1%** |
| 4 | **Pyroclastic Surge** | `A` | P3 | Event | 304 | 73.8% | 61.1% | **+12.8%** |
| 5 | **Timber Wolf** | `V` | P2 | Predator | 40 | 50.0% | 37.5% | **+12.5%** |
| 6 | **Trapdoor Huntsman** | `U` | P2 | Predator | 49 | 53.1% | 42.5% | **+10.5%** |
| 7 | **Martial Eagle** | `A` | P3 | Predator | 146 | 71.9% | 62.2% | **+9.7%** |
| 8 | **Overgrowth Cataclysm** | `V` | P3 | Event | 257 | 51.9% | 44.6% | **+7.3%** |
| 9 | **Nocturne Shrike** | `U` | P3 | Predator | 51 | 58.8% | 51.6% | **+7.2%** |
| 10 | **Whiteout Blizzard** | `F` | P2 | Weather | 193 | 50.0% | 43.2% | **+6.8%** |
| 11 | **Permafrost Reign** | `F` | P3 | Adaptation | 285 | 52.1% | 45.5% | **+6.6%** |
| 12 | **Caracal Striker** | `A` | P2 | Predator | 70 | 68.6% | 62.0% | **+6.6%** |
| 13 | **Sidewinder Stalker** | `A` | P2 | Predator | 262 | 67.4% | 61.8% | **+5.5%** |
| 14 | **Pollen Bloom** | `V` | P2 | Weather | 229 | 53.7% | 48.9% | **+4.8%** |
| 15 | **Orca Outrider** | `Q` | P2 | Predator | 234 | 63.5% | 58.8% | **+4.7%** |

### Bottom 15 Underperforming Cards (`≥20` Games Cast)

| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |
| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |
| 1 | **Steppe Lammergeier** | `A+F` | P3 | Predator | 68 | 50.0% | 63.3% | **-13.3%** |
| 2 | **Krill Swarm** | `Q` | P1 | Prey | 229 | 45.9% | 58.6% | **-12.8%** |
| 3 | **Boreal Moose** | `V+F` | P2 | Prey | 72 | 25.7% | 37.5% | **-11.8%** |
| 4 | **Gemsbok Charger** | `A` | P3 | Prey | 144 | 49.7% | 60.6% | **-11.0%** |
| 5 | **Forest Gaur** | `V` | P3 | Prey | 166 | 29.5% | 38.9% | **-9.4%** |
| 6 | **Salt-Flat Flamingo** | `A+Q` | P1 | Prey | 35 | 60.0% | 68.9% | **-8.9%** |
| 7 | **Vampire Squid** | `Q+U` | P2 | Prey | 82 | 50.0% | 58.3% | **-8.3%** |
| 8 | **Hammerhead Shark** | `Q` | P2 | Predator | 79 | 51.9% | 59.8% | **-7.9%** |
| 9 | **Floodplain Surge** | `V+Q` | P2 | Event | 49 | 44.9% | 51.9% | **-7.0%** |
| 10 | **Red-Dust Haboob** | `A` | P3 | Weather | 175 | 54.0% | 60.9% | **-6.9%** |
| 11 | **Tidal Surge** | `Q` | P2 | Event | 341 | 52.5% | 59.3% | **-6.9%** |
| 12 | **Savanna Bull Elephant** | `V+A` | P3 | Prey | 56 | 50.0% | 56.4% | **-6.4%** |
| 13 | **Jet Stream** | `Q` | P3 | Weather | 194 | 53.1% | 59.5% | **-6.4%** |
| 14 | **Crucible Grit** | `A` | P3 | Adaptation | 216 | 57.2% | 63.2% | **-6.0%** |
| 15 | **Taiga Larch** | `V+F` | P1 | Flora | 75 | 32.0% | 37.5% | **-5.5%** |

### Low-Play / Situational Card Watchlist (`<15` Games Cast: **8 / 130 cards**)

| Card | Aspect | Pack | Kind | Games Cast | Total Casts | Played WR |
| :--- | :-: | :-: | :--- | :-: | :-: | :-: |
| **Mycorrhizal Bloom** | `V+U` | P2 | Event | 2 | 2 | 0.0% |
| **Horned Sand-Viper** | `A+U` | P2 | Predator | 3 | 3 | 33.3% |
| **Winter Timberline** | `V+F` | P3 | Event | 4 | 4 | 75.0% |
| **Dry-Season Brushfire** | `V+A` | P2 | Event | 7 | 7 | 71.4% |
| **Leopard Seal** | `Q+F` | P2 | Predator | 9 | 9 | 55.6% |
| **Snow Leopard** | `F` | P2 | Predator | 10 | 10 | 50.0% |
| **Taiga Wolverine** | `V+F` | P2 | Predator | 14 | 14 | 50.0% |
| **Abyssal Anglerfish** | `Q+U` | P2 | Predator | 14 | 14 | 64.3% |
