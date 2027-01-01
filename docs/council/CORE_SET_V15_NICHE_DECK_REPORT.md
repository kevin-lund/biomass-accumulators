# Core Set DL-023 — Tiered Utility Niche Deck Simulation Report

**Sample:** 900 full games (450 Control vs. 450 `DL-023` Tiered Utility Niche Deck, both under `1 → 2` Dawn Draw across all 45 non-mirror Biome pairs).

## Headline Comparison

| Metric | Control (`1→2` Draw, Static Niches) | `DL-023` (`1→2` Draw + 16-Card Niche Deck) |
| :--- | :---: | :---: |
| Avg Finish Gen / Cap-16 | `8.36` / `0.0%` | `8.65` / `0.0%` |
| P1 Win Rate | `51.1%` | `51.0%` |
| Dawn / Pass Hand (10-Cap %) | `7.04` / `5.14` (`6.5%`) | `6.81` / `4.93` (`5.1%`) |
| Phenomena / Creatures per Player | `6.33` / `5.26` | `6.53` / `5.44` |
| G3+ Contested / Uncontested / Empty | `35.1%` / `54.3%` / `10.7%` | `43.0%` / `48.3%` / `8.6%` |
| Predator Clash (Niche / Game) | `4.5%` / `40.0%` | `7.2%` / `53.8%` |
| Wandering Predators Spawned / Committed / Clashes | `0` | `342` (`0.76/g`) / `333` / `99` |
| 5-Aspect Non-Mirror Spread | `21.0pp` | `9.2pp` |
| 10-Biome Spread | `34.4pp` | `20.0pp` |

## All 16 Niches (DL-023 Telemetry)

| Niche | Tier | Pool | Bounty | Shown | Contested | Uncontested | Empty |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: |
| **Sunlit Clearing** | `early_g2` | `3B` | 3B · Win: On Gen 3 only, your first Creature committed to a Niche gains +1F (Prey) or +1T (Predator) until Dusk. | `211` | `12.8%` | `53.6%` | `33.6%` |
| **Alkali Mirage Pan** | `early_g2` | `3B` | 3B · Win: Rummage 1 and exile the top card of your Draw Pile (playable during Gen 3 only). | `239` | `16.7%` | `51.9%` | `31.4%` |
| **Tidal Pool** | `early_g3` | `4B` | 4B · Win: Scout 1 and Bank +1C Energy for next Dawn. | `242` | `43.8%` | `44.6%` | `11.6%` |
| **Blooming Oasis** | `early_g3` | `4B` | 4B · Win: Cleanse 1 friendly Organism (if none needed, Scout 1). | `208` | `39.9%` | `49.5%` | `10.6%` |
| **Baobab Watering Hole** | `early_g4` | `5B` | 5B · Win: Draw 1 card. | `146` | `63.7%` | `29.5%` | `6.8%` |
| **Mangrove Labyrinth** | `early_g4` | `5B` | 5B · Win: Cleanse 1 friendly Organism and Scout 1. | `149` | `59.1%` | `38.3%` | `2.7%` |
| **Bioluminescent Understory** | `early_g4` | `5B` | 5B · Win: Put 1 Fodder (0E · 1◇) onto your Flora row. | `155` | `61.9%` | `35.5%` | `2.6%` |
| **Great Stampede** | `mid_primary` | `5B` | 5B · Pure Primary Biomass Feast. | `450` | `43.1%` | `51.8%` | `5.1%` |
| **Carrion Ridge** | `mid_utility` | `2B` | 2B · Win: Next Dawn, summon a 2T Wandering Predator token (0 Sockets, 1 Gen). | `111` | `22.5%` | `72.1%` | `5.4%` |
| **Wind-Scoured Ridge** | `mid_utility` | `2B` | 2B · Win: Seize Initiative next Gen (overrides Hard-Pass) and Draw 1. | `109` | `36.7%` | `60.6%` | `2.8%` |
| **Flooded Loam Bank** | `mid_utility` | `2B` | 2B · Win: Put 1 Fodder (0E · 1◇) or 1 Peat (+1C · 0S, entersExerted) onto your Flora row. | `126` | `18.3%` | `72.2%` | `9.5%` |
| **Sunken Reef** | `climax_primary` | `6B` | 6B · Pure Climax Primary Biomass Feast. | `1642` | `66.9%` | `32.3%` | `0.8%` |
| **Frozen Pass** | `climax_utility` | `2B` | 2B · Win: Next Dawn, summon a 3T Wandering Predator token (0 Sockets, 1 Gen). | `375` | `35.5%` | `61.6%` | `2.9%` |
| **Moonlit Bone-Bed** | `climax_utility` | `2B` | 2B · Win: Return 1 non-Invasive card from Discard to hand (if empty, Scout 2 & Draw 1). | `387` | `35.7%` | `56.8%` | `7.5%` |
| **Abyssal Upwelling** | `climax_utility` | `2B` | 2B · Win: Scout 2 & Draw 1 (if trailing in Biomass, also Cleanse 1 friendly Organism). | `366` | `36.1%` | `57.9%` | `6.0%` |
| **Gale-Cut Gorge** | `climax_utility` | `2B` | 2B · Win: Bank +2C floating Energy for next Dawn, and you may Flush the queued Forecast. | `379` | `34.8%` | `58.3%` | `6.9%` |
