import type { BillingCycle, Subscription, SubscriptionInput } from '../subscriptions';
import { monthlyCostCents, toCents } from '../subscriptions';
import { exportCsv as serializeCsv, importCsvInto, type CsvImportRecord } from './csv';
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
  return serializeCsv(rows);
}

export async function importCsv(text: string): Promise<{ imported: number; skipped: number }> {
  const userId = await currentUserId();
  return importCsvInto(text, userId, {
    async list(ownerId) {
      const { data, error } = await supabase.from('subscriptions').select('*').eq('user_id', ownerId);
      if (error) throw new Error(error.message);
      return ((data ?? []) as DbSubscription[]).map(fromDb);
    },
    async insert(ownerId, rows: readonly CsvImportRecord[]) {
      const insertRows = rows.map(row => ({
        id: row.id,
        user_id: ownerId,
        name: row.name,
        price_cents: row.priceCents,
        billing_cycle: row.cycle,
      }));
      const { error } = await supabase.from('subscriptions')
        .upsert(insertRows, { onConflict: 'user_id,id', ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },
  });
}
