import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateTotals, monthlyCostCents, toCents, type Subscription } from '../src/subscriptions.ts';
import { exportCsv, importCsvInto, type CsvImportRecord, type CsvImportStore } from '../src/lib/csv.ts';

const accountA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const accountB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const rows = [
  ['11111111-1111-4111-8111-111111111111', 'StreamBox', 199, 'monthly'],
  ['22222222-2222-4222-8222-222222222222', 'TuneHub', 69.99, 'monthly'],
  ['33333333-3333-4333-8333-333333333333', 'CloudVault', 1000, 'yearly'],
  ['44444444-4444-4444-8444-444444444444', 'NewsDaily', 450, 'quarterly'],
  ['55555555-5555-4555-8555-555555555555', 'PhotoPro', 1199, 'yearly'],
] as const;

class MemoryImportStore implements CsvImportStore {
  private readonly byUser = new Map<string, Subscription[]>();
  private readonly globallyUsedIds = new Set<string>();

  seed(userId: string, records: Subscription[]) {
    this.byUser.set(userId, [...records]);
    for (const record of records) this.globallyUsedIds.add(record.id);
  }

  async list(userId: string) { return [...(this.byUser.get(userId) ?? [])]; }

  async insert(userId: string, incoming: readonly CsvImportRecord[]) {
    for (const row of incoming) {
      if (this.globallyUsedIds.has(row.id)) throw new Error('duplicate key value violates unique constraint subscriptions_pkey');
    }
    const additions = incoming.map(row => ({
      id: row.id,
      name: row.name,
      price: row.priceCents / 100,
      cycle: row.cycle,
      monthlyCents: monthlyCostCents(row.priceCents, row.cycle),
    }));
    this.byUser.set(userId, [...(this.byUser.get(userId) ?? []), ...additions]);
    for (const row of incoming) this.globallyUsedIds.add(row.id);
  }
}

function sourceAccountRows(): Subscription[] {
  return rows.map(([id, name, price, cycle]) => ({
    id, name, price, cycle,
    monthlyCents: monthlyCostCents(toCents(price), cycle),
  }));
}

describe('CSV backup and restore', () => {
  it('imports the spreadsheet headers and fixture with correct totals', async () => {
    const csv = [
      'Name,Price,How often',
      'StreamBox,199.00,monthly',
      'TuneHub,69.99,monthly',
      'CloudVault,1000.00,yearly',
      'NewsDaily,450.00,quarterly',
      'PhotoPro,1199.00,yearly',
    ].join('\n');
    const store = new MemoryImportStore();

    const result = await importCsvInto(csv, accountA, store);
    const restored = await store.list(accountA);

    assert.deepEqual(result, { imported: 5, skipped: 0 });
    assert.equal(restored.length, 5);
    assert.deepEqual(calculateTotals(restored), { monthlyCents: 60224, yearlyCents: 722688 });
  });

  it('restores another account’s exported UUID file with fresh owner-scoped IDs', async () => {
    const sourceRows = sourceAccountRows();
    const csv = exportCsv(sourceRows);
    const store = new MemoryImportStore();
    store.seed(accountA, sourceRows);

    const result = await importCsvInto(csv, accountB, store);
    const restored = await store.list(accountB);
    const secondImport = await importCsvInto(csv, accountB, store);

    assert.deepEqual(result, { imported: 5, skipped: 0 });
    assert.equal(restored.length, 5);
    assert.notDeepEqual(restored.map(row => row.id), sourceRows.map(row => row.id));
    assert.deepEqual(calculateTotals(restored), { monthlyCents: 60224, yearlyCents: 722688 });
    assert.deepEqual(secondImport, { imported: 0, skipped: 5 });
    assert.equal((await store.list(accountB)).length, 5);
  });

  it('skips all records when the same backup is imported a second time', async () => {
    const csv = [
      'Name,Price,How often',
      'StreamBox,199.00,monthly',
      'TuneHub,69.99,monthly',
      'CloudVault,1000.00,yearly',
      'NewsDaily,450.00,quarterly',
      'PhotoPro,1199.00,yearly',
    ].join('\n');
    const store = new MemoryImportStore();

    await importCsvInto(csv, accountA, store);
    const secondImport = await importCsvInto(csv, accountA, store);

    assert.deepEqual(secondImport, { imported: 0, skipped: 5 });
    assert.equal((await store.list(accountA)).length, 5);
  });

  it('explains how to correct invalid headers or prices and imports no partial file', async () => {
    const store = new MemoryImportStore();
    await assert.rejects(
      importCsvInto('Title,Cost,Frequency\nStreamBox,199,monthly', accountA, store),
      /expected columns.*name.*price.*how often|name, price.*billing cycle/i,
    );

    const invalidFile = [
      'Name,Price,How often',
      'StreamBox,199.00,monthly',
      'TuneHub,sixty-nine,monthly',
    ].join('\n');
    await assert.rejects(
      importCsvInto(invalidFile, accountA, store),
      /row 3.*price.*digits.*decimal/i,
    );
    assert.equal((await store.list(accountA)).length, 0);
  });
});
