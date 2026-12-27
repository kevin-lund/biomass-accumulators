import { auditAllCards, auditStarterDecks, evaluateManaBudget, POWER_BUDGET_CONFIG } from '../src/engine/powerBudget';

const audits = auditAllCards();
const decks = auditStarterDecks();

const pad = (s: string, n: number) => (s.length >= n ? s.slice(0, n) : s + ' '.repeat(n - s.length));
const lpad = (s: string, n: number) => (s.length >= n ? s.slice(0, n) : ' '.repeat(n - s.length) + s);

console.log('\n=== BIOMASS ACCUMULATORS — POWER BUDGET CURVE (CONVEX MANA) ===');
const curveRow = [0, 1, 2, 3, 4, 5, 6, 7]
  .map(m => `${m}M=${(POWER_BUDGET_CONFIG.cost.cardActionFloor + evaluateManaBudget(m)).toFixed(2)}BP`)
  .join(' | ');
console.log(curveRow);

console.log('\n=== FULL CARD POWER BUDGET AUDIT ===');
const header = [
  pad('CARD', 24),
  pad('KIND', 9),
  pad('PK', 3),
  lpad('MANA', 4),
  lpad('BUDGET', 7),
  lpad('VALUE', 7),
  lpad('DELTA', 7),
  lpad('PCT', 6),
  pad('STAT', 6),
  'FLAGS',
].join('  ');
console.log(header);
console.log('-'.repeat(header.length + 18));

const sorted = [...audits].sort((a, b) => a.tier - b.tier || b.deltaPct - a.deltaPct);
for (const a of sorted) {
  const deltaStr = `${a.deltaBP >= 0 ? '+' : ''}${a.deltaBP.toFixed(2)}`;
  const pctStr = `${a.deltaPct >= 0 ? '+' : ''}${a.deltaPct}%`;
  const row = [
    pad(a.name, 24),
    pad(a.kind, 9),
    pad(`P${a.tier}`, 3),
    lpad(`${a.manaCost}M`, 4),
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
      `Avg Non-Plant Mana: P1=${d.avgManaByTier[1]}M, P2=${d.avgManaByTier[2]}M, P3=${d.avgManaByTier[3]}M (Max ${d.maxMana}M) | ` +
      `Outliers: ${d.overCount} OVER, ${d.underCount} UNDER`
  );
}

const overs = audits.filter(a => a.verdict === 'OVER').sort((a, b) => b.deltaPct - a.deltaPct);
const unders = audits.filter(a => a.verdict === 'UNDER').sort((a, b) => a.deltaPct - b.deltaPct);

if (overs.length > 0) {
  console.log('\n--- TOP OVER-BUDGET OUTLIERS (> +18%) ---');
  for (const a of overs) {
    console.log(`  [+${a.deltaPct}%] ${a.name} (${a.manaCost}M P${a.tier}): Budget ${a.budgetBP} vs Value ${a.valueBP}`);
    console.log(`     Cost : ${a.costLines.map(l => `${l.label} (${l.bp})`).join(' + ')}`);
    console.log(`     Value: ${a.valueLines.map(l => `${l.label} (${l.bp})`).join(' + ')}`);
  }
}

if (unders.length > 0) {
  console.log('\n--- TOP UNDER-BUDGET OUTLIERS (< -18%) ---');
  for (const a of unders) {
    console.log(`  [${a.deltaPct}%] ${a.name} (${a.manaCost}M P${a.tier}): Budget ${a.budgetBP} vs Value ${a.valueBP}`);
    console.log(`     Cost : ${a.costLines.map(l => `${l.label} (${l.bp})`).join(' + ')}`);
    console.log(`     Value: ${a.valueLines.map(l => `${l.label} (${l.bp})`).join(' + ')}`);
  }
}
console.log('');
