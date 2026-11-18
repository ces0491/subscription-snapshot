import Papa from 'papaparse';
import { monthlyCostCents, sameIdentity, toCents, type BillingCycle, type Subscription, type SubscriptionInput } from '../subscriptions.ts';

export type CsvImportRecord = { id: string; name: string; priceCents: number; cycle: BillingCycle };
export interface CsvImportStore {
  list(userId: string): Promise<Subscription[]>;
  insert(userId: string, records: readonly CsvImportRecord[]): Promise<void>;
}
type ParsedCsvRow = SubscriptionInput & { id?: string };

function canonicalHeader(header: string): string {
  const key = header.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (key === 'name') return 'name';
  if (key === 'price') return 'price';
  if (key === 'id' || key === 'uuid') return 'id';
  if (['how often', 'billing cycle', 'billing frequency', 'cycle', 'frequency'].includes(key)) return 'billing_cycle';
  return key;
}

function explainError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) return String(error.message);
  return 'Unexpected database error.';
}

function parseRows(text: string): ParsedCsvRow[] {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: canonicalHeader,
  });
  if (parsed.errors.length) {
    const first = parsed.errors[0];
    throw new Error(`CSV format error on row ${(first.row ?? 0) + 2}: ${first.message}. Check that values containing commas are quoted and each row has the same columns.`);
  }

  const fields = parsed.meta.fields ?? [];
  const missing = ['name', 'price', 'billing_cycle'].filter(field => !fields.includes(field));
  if (missing.length) {
    const found = fields.length ? fields.join(', ') : '(no header row found)';
    throw new Error(`CSV is missing expected columns: Name, Price, How often (or billing_cycle). Found: ${found}. Add or rename those columns, then try again.`);
  }

  return parsed.data.map((row, index) => {
    const rowNumber = index + 2;
    const name = row.name?.trim();
    if (!name || name.length > 100) {
      throw new Error(`Row ${rowNumber}: Name must contain 1–100 characters. Fill in a name or shorten it, then retry the import.`);
    }

    let priceCents: number;
    try {
      priceCents = toCents(row.price?.trim());
    } catch (error) {
      throw new Error(`Row ${rowNumber}: Price is invalid. Use digits with up to two decimal places (for example 199.00); remove currency symbols or other text, then retry. ${explainError(error)}`);
    }

    const rawCycle = row.billing_cycle?.trim().toLowerCase();
    if (!['monthly', 'quarterly', 'yearly'].includes(rawCycle)) {
      throw new Error(`Row ${rowNumber}: How often must be monthly, quarterly, or yearly. Correct that value, then retry.`);
    }

    const id = row.id?.trim();
    if (id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new Error(`Row ${rowNumber}: ID is not a valid UUID. Remove that ID column or replace the value with a UUID, then retry.`);
    }

    return { id: id || undefined, name, price: priceCents / 100, cycle: rawCycle as BillingCycle };
  });
}

function uuidToBytes(uuid: string): Uint8Array {
  const hex = uuid.replaceAll('-', '');
  return Uint8Array.from({ length: 16 }, (_, index) => Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16));
}

// UUID v5 in the importing user's namespace prevents another user's exported UUID
// from colliding with the database-wide primary key and makes repeat imports stable.
async function destinationId(userId: string, sourceId: string): Promise<string> {
  const name = new TextEncoder().encode(sourceId.toLowerCase());
  const namespace = uuidToBytes(userId);
  const input = new Uint8Array(namespace.length + name.length);
  input.set(namespace);
  input.set(name, namespace.length);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', input));
  const idBytes = hash.slice(0, 16);
  idBytes[6] = (idBytes[6] & 0x0f) | 0x50;
  idBytes[8] = (idBytes[8] & 0x3f) | 0x80;
  const hex = Array.from(idBytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function exportCsv(rows: readonly Subscription[]): string {
  return Papa.unparse({
    fields: ['id', 'name', 'price', 'billing_cycle'],
    data: rows.map(row => [row.id, row.name, row.price.toFixed(2), row.cycle]),
  });
}

export async function importCsvInto(
  text: string,
  userId: string,
  store: CsvImportStore,
): Promise<{ imported: number; skipped: number }> {
  // Parse and validate the entire file before any database reads or writes.
  const rows = parseRows(text);
  const existing = await store.list(userId);
  const pending: CsvImportRecord[] = [];
  let skipped = 0;

  for (const row of rows) {
    const id = row.id ? await destinationId(userId, row.id) : crypto.randomUUID();
    const candidate = { id, ...row };
    const alreadyExists = existing.some(item => item.id === row.id || item.id === id)
      || pending.some(item => item.id === id)
      || (!row.id && [...existing, ...pending.map(item => ({ ...item, price: item.priceCents / 100 }))]
        .some(item => sameIdentity(item, row)));

    if (alreadyExists) {
      skipped += 1;
      continue;
    }

    pending.push({ id, name: candidate.name, priceCents: toCents(candidate.price), cycle: candidate.cycle });
  }

  if (pending.length) {
    try {
      await store.insert(userId, pending);
    } catch (error) {
      throw new Error(`Could not save the CSV import: ${explainError(error)}. Check that the database migration is applied and the rows are valid, then try again.`);
    }
  }

  return { imported: pending.length, skipped };
}

export function monthlyEquivalentForCsvRow(row: CsvImportRecord): number {
  return monthlyCostCents(row.priceCents, row.cycle);
}
