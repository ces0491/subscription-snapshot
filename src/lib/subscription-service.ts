import Papa from 'papaparse';
import type { BillingCycle, Subscription, SubscriptionInput } from '../subscriptions';
import { monthlyCostCents, sameIdentity, toCents } from '../subscriptions';
import { supabase } from './supabase';

type DbSubscription = {
  id: string; user_id: string; name: string; price_cents: number; billing_cycle: BillingCycle;
  created_at: string; updated_at: string;
};

function fromDb(row: DbSubscription): Subscription {
  return { id: row.id, name: row.name, price: row.price_cents / 100, cycle: row.billing_cycle,
    monthlyCents: monthlyCostCents(row.price_cents, row.billing_cycle) };
}
function toDb(userId: string, input: SubscriptionInput, id?: string) {
  return { ...(id ? { id } : {}), user_id: userId, name: input.name.trim(),
    price_cents: toCents(input.price), billing_cycle: input.cycle };
}
async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Sign in to manage subscriptions.');
  return data.user.id;
}

export async function listOwnSubscriptions(): Promise<Subscription[]> {
  const { data, error } = await supabase.from('subscriptions').select('*').order('created_at');
  if (error) throw error;
  return ((data ?? []) as DbSubscription[]).map(fromDb);
}

export async function createOwnSubscription(input: SubscriptionInput): Promise<void> {
  const userId = await currentUserId();
  const { error } = await supabase.from('subscriptions').insert(toDb(userId, input));
  if (error) throw error;
}

export async function updateOwnSubscription(id: string, input: SubscriptionInput): Promise<void> {
  const userId = await currentUserId();
  const { error } = await supabase.from('subscriptions').update(toDb(userId, input)).eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

export async function deleteOwnSubscription(id: string): Promise<void> {
  const userId = await currentUserId();
  const { error } = await supabase.from('subscriptions').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

export function exportCsv(rows: readonly Subscription[]): string {
  return Papa.unparse({ fields: ['id', 'name', 'price', 'billing_cycle'], data: rows.map(row => [row.id, row.name, row.price.toFixed(2), row.cycle]) });
}

export async function importCsv(text: string): Promise<{ imported: number; skipped: number }> {
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: 'greedy', transformHeader: header => header.trim() });
  if (parsed.errors.length) throw new Error(`CSV could not be read: ${parsed.errors[0].message}`);
  const fields = parsed.meta.fields ?? [];
  for (const field of ['name', 'price', 'billing_cycle']) {
    if (!fields.includes(field)) throw new Error(`CSV is missing the required column: ${field}`);
  }
  const rows = parsed.data.map((row, index) => {
    const name = row.name?.trim();
    const price = row.price?.trim();
    const cycle = row.billing_cycle?.trim().toLowerCase();
    if (!name || name.length > 100) throw new Error(`Row ${index + 2}: name must be 1–100 characters.`);
    if (!price || !/^\d+(?:\.\d{1,2})?$/.test(price)) throw new Error(`Row ${index + 2}: price must be non-negative with at most two decimal places.`);
    if (!['monthly', 'quarterly', 'yearly'].includes(cycle)) throw new Error(`Row ${index + 2}: invalid billing cycle.`);
    const id = row.id?.trim();
    if (id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new Error(`Row ${index + 2}: invalid subscription ID.`);
    }
    return { id: id || undefined, name, price, cycle: cycle as BillingCycle };
  });
  const userId = await currentUserId();
  const { data, error } = await supabase.from('subscriptions').select('*').eq('user_id', userId);
  if (error) throw error;
  const existing = ((data ?? []) as DbSubscription[]).map(fromDb);
  const pending: typeof rows = [];
  for (const row of rows) {
    if (existing.some(item => item.id === row.id || sameIdentity(item, row))
      || pending.some(item => (row.id && item.id === row.id) || sameIdentity(item, row))) continue;
    pending.push(row);
  }
  if (pending.length) {
    const { error: insertError } = await supabase.from('subscriptions')
      .upsert(pending.map(row => toDb(userId, row, row.id)), { onConflict: 'user_id,id', ignoreDuplicates: true });
    if (insertError) throw insertError;
  }
  return { imported: pending.length, skipped: rows.length - pending.length };
}
