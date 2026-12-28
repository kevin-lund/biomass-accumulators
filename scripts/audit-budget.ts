import {
  auditAllCards,
  auditStarterDecks,
  evaluateTrackManaBudget,
  POWER_BUDGET_CONFIG,
} from '../src/engine/powerBudget';

const audits = auditAllCards();
const decks = auditStarterDecks();

const pad = (s: string, n: number) => (s.length >= n ? s.slice(0, n) : s + ' '.repeat(n - s.length));
const lpad = (s: string, n: number) => (s.length >= n ? s.slice(0, n) : ' '.repeat(n - s.length) + s);

console.log('\n=== BIOMASS ACCUMULATORS — 4-TRACK POWER BUDGET CURVES (v0.13) ===');
console.log(
  'FLORA    : Pack I=' +
    POWER_BUDGET_CONFIG.flora.packAllowance[1].toFixed(2) +
    ' | Pack II=' +
    POWER_BUDGET_CONFIG.flora.packAllowance[2].toFixed(2) +
    ' | Pack III=' +
    POWER_BUDGET_CONFIG.flora.packAllowance[3].toFixed(2) +
    ' (Baseline 2.00)'
);
console.log(
  'PREY     : ' +
    [0, 1, 2, 3, 4, 5]
      .map(m => `${m}E=${(POWER_BUDGET_CONFIG.prey.baseFloor + evaluateTrackManaBudget(m, 'prey')).toFixed(2)}`)
      .join(' | ')
);
console.log(
  'PREDATOR : ' +
    [1, 2, 3, 4, 5, 6, 7]
      .map(m => `${m}E=${(POWER_BUDGET_CONFIG.predator.baseFloor + evaluateTrackManaBudget(m, 'predator')).toFixed(2)}`)
      .join(' | ')
);
console.log(
  'PHENOM   : ' +
    [0, 1, 2, 3, 4, 5]
      .map(
        m => `${m}E=${(POWER_BUDGET_CONFIG.phenomenon.oneShotFloor + evaluateTrackManaBudget(m, 'phenomenon')).toFixed(2)}`
      )
      .join(' | ')
);

console.log('\n=== FULL CARD 4-TRACK POWER BUDGET AUDIT ===');
const header = [
  pad('CARD', 24),
  pad('TRACK', 10),
  pad('PK', 3),
  lpad('ENGY', 4),
  lpad('BUDGET', 7),
  lpad('VALUE', 7),
  lpad('DELTA', 7),
  lpad('PCT', 6),
  pad('STAT', 6),
  'FLAGS',
].join('  ');
console.log(header);
console.log('-'.repeat(header.length + 18));

const sorted = [...audits].sort((a, b) => a.track.localeCompare(b.track) || a.tier - b.tier || b.deltaPct - a.deltaPct);
for (const a of sorted) {
  const deltaStr = `${a.deltaBP >= 0 ? '+' : ''}${a.deltaBP.toFixed(2)}`;
  const pctStr = `${a.deltaPct >= 0 ? '+' : ''}${a.deltaPct}%`;
  const row = [
    pad(a.name, 24),
    pad(a.track.toUpperCase(), 10),
    pad(`P${a.tier}`, 3),
    lpad(`${a.manaCost}E`, 4),
    lpad(a.budgetBP.toFixed(2), 7),
    lpad(a.valueBP.toFixed(2), 7),
    lpad(deltaStr, 7),
    lpad(pctStr, 6),
    pad(a.verdict, 6),
    a.flags.join(' | '),
  ].join('  ');
  console.log(row);
}

console.log('\n=== STARTER DECK CURVE & BALANCE SUMMARY ===');
for (const d of decks) {
  console.log(
    `Deck [${d.biologistId.toUpperCase()}]: Avg Δ=${d.avgDeltaPct >= 0 ? '+' : ''}${d.avgDeltaPct}% | ` +
      `Avg Non-Plant Energy: P1=${d.avgManaByTier[1]}E, P2=${d.avgManaByTier[2]}E, P3=${d.avgManaByTier[3]}E (Max ${d.maxMana}E) | ` +
      `Outliers: ${d.overCount} OVER, ${d.underCount} UNDER`
  );
}

const overs = audits.filter(a => a.verdict === 'OVER').sort((a, b) => b.deltaPct - a.deltaPct);
const unders = audits.filter(a => a.verdict === 'UNDER').sort((a, b) => a.deltaPct - b.deltaPct);

if (overs.length > 0) {
  console.log('\n--- TOP OVER-BUDGET OUTLIERS (> +20%) ---');
  for (const a of overs) {
    console.log(`  [+${a.deltaPct}%] ${a.name} [${a.track.toUpperCase()} ${a.manaCost}E P${a.tier}]: Budget ${a.budgetBP} vs Value ${a.valueBP}`);
    console.log(`     Cost : ${a.costLines.map(l => `${l.label} (${l.bp})`).join(' + ')}`);
    console.log(`     Value: ${a.valueLines.map(l => `${l.label} (${l.bp})`).join(' + ')}`);
  }
}

if (unders.length > 0) {
  console.log('\n--- TOP UNDER-BUDGET OUTLIERS (< -20%) ---');
  for (const a of unders) {
    console.log(`  [${a.deltaPct}%] ${a.name} [${a.track.toUpperCase()} ${a.manaCost}E P${a.tier}]: Budget ${a.budgetBP} vs Value ${a.valueBP}`);
    console.log(`     Cost : ${a.costLines.map(l => `${l.label} (${l.bp})`).join(' + ')}`);
    console.log(`     Value: ${a.valueLines.map(l => `${l.label} (${l.bp})`).join(' + ')}`);
  }
}
console.log('');
