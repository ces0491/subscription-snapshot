import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addSubscription,
  calculateTotals,
  importSubscriptions,
  listSubscriptions,
  monthlyCostCents,
  toCents,
} from '../src/subscriptions.ts';

const setA = [
  { name: 'StreamBox', price: 199, cycle: 'monthly' },
  { name: 'TuneHub', price: 69.99, cycle: 'monthly' },
  { name: 'CloudVault', price: 1000, cycle: 'yearly' },
  { name: 'NewsDaily', price: 450, cycle: 'quarterly' },
  { name: 'PhotoPro', price: 1199, cycle: 'yearly' },
] as const;

describe('set A totals', () => {
  it('calculates the expected monthly total', () => {
    assert.equal(calculateTotals(setA).monthlyCents, 60224);
  });

  it('calculates the expected yearly total', () => {
    assert.equal(calculateTotals(setA).yearlyCents, 722688);
  });

  it('rounds the aggregate monthly total once, without accumulating per-row rounding loss', () => {
    const yearlySet = [
      { name: 'Alpha', price: 1000, cycle: 'yearly' },
      { name: 'Beta', price: 100, cycle: 'yearly' },
      { name: 'Gamma', price: 400, cycle: 'yearly' },
    ] as const;
    assert.deepEqual(yearlySet.map(row => monthlyCostCents(row.price * 100, row.cycle)), [8333, 833, 3333]);
    assert.deepEqual(calculateTotals(yearlySet), { monthlyCents: 12500, yearlyCents: 150000 });
  });
});

describe('must never do', () => {
  it('never shows one person subscriptions to another person', async () => {
    await addSubscription('user-a', setA[0]);
    assert.deepEqual(await listSubscriptions('user-b'), []);
  });

  for (const price of [-1, Number.NaN, Number.POSITIVE_INFINITY, 'not a number']) {
    it(`never accepts invalid price ${String(price)}`, async () => {
      await assert.rejects(
        addSubscription('user-a', { name: 'Invalid', price, cycle: 'monthly' }),
      );
    });
  }

  it('calculates totals from exact subscription amounts before rounding the aggregate', async () => {
    const records = await listSubscriptions('user-a');
    const totals = calculateTotals(records);
    const proratedTwelfths = records.reduce((sum, row) => {
      const multiplier = row.cycle === 'monthly' ? 12 : row.cycle === 'quarterly' ? 4 : 1;
      return sum + Math.round(row.price * 100) * multiplier;
    }, 0);
    assert.equal(totals.monthlyCents, Math.floor((proratedTwelfths + 6) / 12));
    assert.equal(totals.yearlyCents, totals.monthlyCents * 12);
  });

  it('rejects a partially numeric price instead of parsing its numeric prefix', async () => {
    assert.throws(() => toCents('12abc'), /Enter a non-negative price/);
    await assert.rejects(addSubscription('user-a-invalid', {
      name: 'Bad input', price: '12abc', cycle: 'monthly',
    }));
  });

  it('parses a comma decimal as the correct rand amount', async () => {
    assert.equal(toCents('69,99'), 6999);
    const saved = await addSubscription('user-a-comma', {
      name: 'Comma price', price: '69,99', cycle: 'monthly',
    });
    assert.equal(saved.price, 69.99);
    assert.equal(calculateTotals([saved]).monthlyCents, 6999);
  });

  it('never adds the same subscriptions twice when the same file is imported twice', async () => {
    const file = [{ id: 'stable-id-1', ...setA[0] }];
    await importSubscriptions('user-a', file);
    await importSubscriptions('user-a', file);
    assert.equal((await listSubscriptions('user-a')).length, 1);
  });
});
