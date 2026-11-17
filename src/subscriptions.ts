export type BillingCycle = 'monthly' | 'quarterly' | 'yearly';
export type SubscriptionInput = { name: string; price: unknown; cycle: BillingCycle };
export type Subscription = Omit<SubscriptionInput, 'price'> & { price: number; id: string; monthlyCents: number };
export type Totals = { monthlyCents: number; yearlyCents: number };

function priceToCents(value: unknown): number {
  let raw = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  if (raw.includes(',') && raw.includes('.')) throw new Error('Use either a comma or a point as the decimal separator, not both.');
  raw = raw.replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) throw new Error('Enter a non-negative price using digits and an optional decimal point or comma (up to two decimal places).');
  const [whole, fraction = ''] = raw.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) throw new Error('Price is outside the supported range.');
  return cents;
}

export function monthlyCostCents(priceCents: number, cycle: BillingCycle): number {
  if (!Number.isSafeInteger(priceCents) || priceCents < 0) throw new Error('Price must be a non-negative number.');
  const divisor = cycle === 'monthly' ? 1 : cycle === 'quarterly' ? 3 : cycle === 'yearly' ? 12 : 0;
  if (!divisor) throw new Error('Unsupported billing cycle.');
  return Math.floor((priceCents + Math.floor(divisor / 2)) / divisor);
}

function normalize(input: SubscriptionInput, id: string = crypto.randomUUID()): Subscription {
  const name = input.name.trim();
  if (!name || name.length > 100) throw new Error('Name must be between 1 and 100 characters.');
  const cents = priceToCents(input.price);
  if (!['monthly', 'quarterly', 'yearly'].includes(input.cycle)) throw new Error('Unsupported billing cycle.');
  return { id, name, price: cents / 100, cycle: input.cycle, monthlyCents: monthlyCostCents(cents, input.cycle) };
}

export function calculateTotals(subscriptions: readonly (Subscription | SubscriptionInput)[]): Totals {
  // Accumulate exact monthly equivalents in twelfths of a cent, then round once.
  // Each row still rounds its own monthly equivalent for display.
  const twelfthsOfCent = subscriptions.reduce((sum, item) => {
    const cents = priceToCents(item.price);
    const multiplier = item.cycle === 'monthly' ? 12 : item.cycle === 'quarterly' ? 4 : item.cycle === 'yearly' ? 1 : 0;
    if (!multiplier) throw new Error('Unsupported billing cycle.');
    return sum + cents * multiplier;
  }, 0);
  const monthlyCents = Math.floor((twelfthsOfCent + 6) / 12);
  return { monthlyCents, yearlyCents: monthlyCents * 12 };
}

// A deterministic in-memory adapter keeps core acceptance tests independent of credentials.
// The browser app uses the Supabase-backed adapter in lib/subscription-service.ts.
const records = new Map<string, Subscription[]>();
export async function listSubscriptions(userId: string): Promise<Subscription[]> {
  return [...(records.get(userId) ?? [])];
}
export async function addSubscription(userId: string, input: SubscriptionInput): Promise<Subscription> {
  const item = normalize(input);
  const rows = records.get(userId) ?? [];
  if (rows.some(row => sameIdentity(row, item))) throw new Error('Duplicate subscription.');
  records.set(userId, [...rows, item]);
  return item;
}
export async function importSubscriptions(userId: string, file: readonly (SubscriptionInput & { id?: string })[]) {
  const incoming = file.map(row => normalize(row, row.id ?? crypto.randomUUID()));
  const rows = records.get(userId) ?? [];
  const seen = [...rows];
  for (const row of incoming) {
    if (!seen.some(existing => existing.id === row.id || sameIdentity(existing, row))) seen.push(row);
  }
  records.set(userId, seen);
}

export function sameIdentity(a: SubscriptionInput, b: SubscriptionInput): boolean {
  return a.name.trim().toLocaleLowerCase() === b.name.trim().toLocaleLowerCase()
    && priceToCents(a.price) === priceToCents(b.price) && a.cycle === b.cycle;
}

export function toCents(price: unknown): number { return priceToCents(price); }
