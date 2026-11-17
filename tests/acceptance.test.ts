import { describe, expect, it } from 'vitest';
import {
  addSubscription,
  calculateTotals,
  importSubscriptions,
  listSubscriptions,
  monthlyCostCents,
  toCents,
} from '../src/subscriptions';

const setA = [
  { name: 'StreamBox', price: 199, cycle: 'monthly' },
  { name: 'TuneHub', price: 69.99, cycle: 'monthly' },
  { name: 'CloudVault', price: 1000, cycle: 'yearly' },
  { name: 'NewsDaily', price: 450, cycle: 'quarterly' },
  { name: 'PhotoPro', price: 1199, cycle: 'yearly' },
] as const;

describe('set A totals', () => {
  it('calculates the expected monthly total', () => {
    expect(calculateTotals(setA).monthlyCents).toBe(60224);
  });

  it('calculates the expected yearly total', () => {
    expect(calculateTotals(setA).yearlyCents).toBe(722688);
  });

  it('rounds the aggregate monthly total once, without accumulating per-row rounding loss', () => {
    const yearlySet = [
      { name: 'Alpha', price: 1000, cycle: 'yearly' },
      { name: 'Beta', price: 100, cycle: 'yearly' },
      { name: 'Gamma', price: 400, cycle: 'yearly' },
    ] as const;
    expect(yearlySet.map(row => monthlyCostCents(row.price * 100, row.cycle))).toEqual([8333, 833, 3333]);
    expect(calculateTotals(yearlySet)).toEqual({ monthlyCents: 12500, yearlyCents: 150000 });
  });
});

describe('must never do', () => {
  it('never shows one person subscriptions to another person', async () => {
    await addSubscription('user-a', setA[0]);
    expect(await listSubscriptions('user-b')).toEqual([]);
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY, 'not a number'])(
    'never accepts invalid price %s', async (price) => {
      await expect(
        addSubscription('user-a', { name: 'Invalid', price, cycle: 'monthly' }),
      ).rejects.toThrow();
    },
  );

  it('calculates totals from exact subscription amounts before rounding the aggregate', async () => {
    const records = await listSubscriptions('user-a');
    const totals = calculateTotals(records);
    const proratedTwelfths = records.reduce((sum, row) => {
      const multiplier = row.cycle === 'monthly' ? 12 : row.cycle === 'quarterly' ? 4 : 1;
      return sum + Math.round(row.price * 100) * multiplier;
    }, 0);
    expect(totals.monthlyCents).toBe(Math.floor((proratedTwelfths + 6) / 12));
    expect(totals.yearlyCents).toBe(totals.monthlyCents * 12);
  });

  it('rejects a partially numeric price instead of parsing its numeric prefix', async () => {
    expect(() => toCents('12abc')).toThrow(/Enter a non-negative price/);
    await expect(addSubscription('user-a-invalid', { name: 'Bad input', price: '12abc', cycle: 'monthly' })).rejects.toThrow();
  });

  it('parses a comma decimal as the correct rand amount', async () => {
    expect(toCents('69,99')).toBe(6999);
    const saved = await addSubscription('user-a-comma', { name: 'Comma price', price: '69,99', cycle: 'monthly' });
    expect(saved.price).toBe(69.99);
    expect(calculateTotals([saved]).monthlyCents).toBe(6999);
  });

  it('never adds the same subscriptions twice when the same file is imported twice', async () => {
    const file = [{ id: 'stable-id-1', ...setA[0] }];
    await importSubscriptions('user-a', file);
    await importSubscriptions('user-a', file);
    expect(await listSubscriptions('user-a')).toHaveLength(1);
  });
});
