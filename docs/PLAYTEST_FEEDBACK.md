# Biomass Accumulators — Playtest Feedback & Bug Triage Log

Tracks in-client Field Reports submitted from the live game (`https://biomass-accumulators.cloud.run`) along with design feedback, balance observations, and resolved bug fixes.

Fetch live reports from Firestore anytime with:
```bash
bun run reports                  # List open reports
bun run reports -- --all         # List all reports
bun run reports -- --id RPT-XXXX # Inspect full game state & action timeline
bun run reports -- --status RPT-XXXX fixed "Resolution summary"
```

---

## Resolved Reports

### [Manual-001] Multi-action creatures (Desert Ostrich, Rattlesnakes) unable to Contest Niches
- **Category:** Bug
- **Status:** Fixed (v0.7.1)
- **Context:** Ready creatures with both `Contest` and a secondary action (`Desert Ostrich` with `Nomadic Migrate`; `Sidewinder` / `Diamondback Matriarch` with `Exert Ability`) attempted to pop `.fauna-action-arc` above the tile, which was clipped invisible inside `.fauna-art-wrap { overflow: hidden }`.
- **Fix:** Moved `.fauna-action-overlay` outside `.fauna-art-wrap`, stopped click propagation on `.fauna-tile`, and updated 1-click creature selection so clicking *any* ready creature that can Contest immediately highlights all valid Niche slots while floating its secondary `✦ Ability` / `⇄ Migrate` brass pill cleanly above the card.

---

## Logged Design & Balance Backlog

*(Future notes triaged as `logged` from `playtestReports` will be recorded here with their Report ID and match context.)*
