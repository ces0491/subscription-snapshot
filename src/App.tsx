import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { calculateTotals, monthlyCostCents, toCents, type BillingCycle, type Subscription } from './subscriptions';
import { onAuthStateChange, signIn, signOut, signUp } from './lib/auth';
import { createOwnSubscription, deleteOwnSubscription, exportCsv, importCsv, listOwnSubscriptions, updateOwnSubscription } from './lib/subscription-service';
import { supabase } from './lib/supabase';

const money = (cents: number) => new Intl.NumberFormat('en-ZA', { style: 'currency', currency: 'ZAR' }).format(cents / 100).replace('ZAR', 'R');
const cycleLabel: Record<BillingCycle, string> = { monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };
function pricePreview(value: string, billingCycle: BillingCycle): string {
  if (!value) return money(0);
  try { return money(monthlyCostCents(toCents(value), billingCycle)); }
  catch { return 'Check the price format'; }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (alive) { setSession(data.session); setAuthReady(true); }
    });
    const unsubscribe = onAuthStateChange(next => { setSession(next); setAuthReady(true); });
    return () => { alive = false; unsubscribe(); };
  }, []);

  async function refresh() {
    const rows = await listOwnSubscriptions();
    setSubscriptions(rows);
  }
  useEffect(() => {
    if (!session) { setSubscriptions([]); return; }
    void refresh().catch(error => setMessage(error instanceof Error ? error.message : 'Unable to load subscriptions.'));
  }, [session?.user.id]);

  const totals = useMemo(() => calculateTotals(subscriptions), [subscriptions]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const result = mode === 'sign-up' ? await signUp(email.trim(), password) : await signIn(email.trim(), password);
      if (result.error) throw result.error;
      setSession(result.session);
      if (!result.session) setMessage('Account created. Sign in to continue.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to authenticate.'); }
    finally { setBusy(false); }
  }

  async function submitSubscription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const form = { name, price, cycle };
      if (editing) await updateOwnSubscription(editing.id, form);
      else await createOwnSubscription(form);
      await refresh(); resetForm(); setMessage(editing ? 'Subscription updated.' : 'Subscription added.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save subscription.'); }
    finally { setBusy(false); }
  }
  function resetForm() { setEditing(null); setName(''); setPrice(''); setCycle('monthly'); }
  function startEdit(row: Subscription) { setEditing(row); setName(row.name); setPrice(row.price.toFixed(2)); setCycle(row.cycle); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  async function remove(row: Subscription) {
    if (!window.confirm(`Delete ${row.name}?`)) return;
    try { await deleteOwnSubscription(row.id); await refresh(); setMessage(`${row.name} deleted.`); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not delete subscription.'); }
  }
  function downloadCsv() {
    const blob = new Blob([exportCsv(subscriptions)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'subscriptions.csv'; anchor.click(); URL.revokeObjectURL(url);
  }
  async function uploadCsv(file?: File) {
    if (!file) return;
    setBusy(true); setMessage('');
    try {
      const summary = await importCsv(await file.text()); await refresh();
      setMessage(`Import complete: ${summary.imported} imported, ${summary.skipped} skipped.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not import CSV.'); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  }
  async function leave() {
    const { error } = await signOut();
    if (error) setMessage(error.message); else { setSession(null); setMessage('Signed out.'); }
  }

  if (!authReady) return <main className="loading">Loading your account…</main>;
  if (!session) return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="brand-mark">S</div>
        <p className="eyebrow">YOUR MONEY, MADE CLEAR</p>
        <h1>Subscription Snapshot</h1>
        <p className="muted">Keep track of what you pay, all in one place.</p>
        <div className="auth-tabs"><button className={mode === 'sign-in' ? 'selected' : ''} onClick={() => setMode('sign-in')}>Sign in</button><button className={mode === 'sign-up' ? 'selected' : ''} onClick={() => setMode('sign-up')}>Create account</button></div>
        <form onSubmit={submitAuth} className="form-stack">
          <label>Email address<input type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label>Password<input type="password" autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} minLength={6} required value={password} onChange={e => setPassword(e.target.value)} /></label>
          <button className="primary wide" disabled={busy}>{busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}</button>
        </form>
        <p className="fineprint">Email verification is currently turned off for this project.</p>
        {message && <p className="notice" role="status">{message}</p>}
      </section>
    </main>
  );

  return (
    <main className="app-shell">
      <header className="topbar"><a className="wordmark" href="#top"><span className="brand-mark small">S</span> Subscription Snapshot</a><div className="account"><span>{session.user.email}</span><button className="quiet" onClick={leave}>Sign out</button></div></header>
      <section className="welcome" id="top"><div><p className="eyebrow">YOUR OVERVIEW</p><h1>Subscriptions</h1><p className="muted">One clear view of your recurring costs.</p></div><div className="date-chip">ZAR <span>·</span> South African rand</div></section>
      <section className="totals-grid" aria-label="Subscription totals">
        <article className="total-card featured"><span className="total-icon">↗</span><p>Monthly total</p><strong>{money(totals.monthlyCents)}</strong><small>Exact prorated amounts, rounded once</small></article>
        <article className="total-card"><span className="total-icon green">▦</span><p>Yearly total</p><strong>{money(totals.yearlyCents)}</strong><small>Monthly total × 12</small></article>
      </section>
      <section className="workspace-grid">
        <section className="list-panel">
          <div className="section-heading"><div><p className="eyebrow">YOUR RECURRING COSTS</p><h2>My subscriptions <span className="count">{subscriptions.length}</span></h2></div><div className="list-actions"><input ref={fileRef} hidden type="file" accept=".csv,text/csv" onChange={e => void uploadCsv(e.target.files?.[0])} /><button className="secondary" disabled={busy} onClick={() => fileRef.current?.click()}>↑ Import CSV</button><button className="secondary" onClick={downloadCsv}>↓ Export CSV</button></div></div>
          {subscriptions.length === 0 ? <div className="empty"><div className="empty-icon">✳</div><h3>No subscriptions yet</h3><p>Add your first one to see your monthly and yearly spend.</p></div> : <div className="subscription-list">
            {subscriptions.map(row => <article className="subscription-row" key={row.id}><div className="service-avatar">{row.name.slice(0, 1).toUpperCase()}</div><div className="service-main"><strong>{row.name}</strong><span>{cycleLabel[row.cycle]} billing</span></div><div className="service-price"><strong>{money(Math.round(row.price * 100))}</strong><span>{money(row.monthlyCents)} / month</span></div><div className="row-actions"><button aria-label={`Edit ${row.name}`} onClick={() => startEdit(row)}>Edit</button><button className="danger-text" aria-label={`Delete ${row.name}`} onClick={() => void remove(row)}>Delete</button></div></article>)}
          </div>}
        </section>
        <aside className="form-panel"><p className="eyebrow">{editing ? 'UPDATE DETAILS' : 'ADD A RECURRING COST'}</p><h2>{editing ? 'Edit subscription' : 'Add subscription'}</h2><p className="muted">Enter the amount you pay each billing cycle.</p>
          <form onSubmit={submitSubscription} className="form-stack"><label>Subscription name<input maxLength={100} placeholder="e.g. StreamBox" required value={name} onChange={e => setName(e.target.value)} /></label><label>Price in rand<div className="money-input"><span>R</span><input type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" required value={price} onChange={e => setPrice(e.target.value)} /></div></label><label>Billing frequency<select value={cycle} onChange={e => setCycle(e.target.value as BillingCycle)}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></label><div className="monthly-preview"><span>Monthly equivalent</span><strong>{pricePreview(price, cycle)}</strong></div><button className="primary wide" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : '+ Add subscription'}</button>{editing && <button className="secondary wide" type="button" onClick={resetForm}>Cancel edit</button>}</form>
        </aside>
      </section>
      <footer>Prices shown in South African rand <span>·</span> Your data is private to your account</footer>
      {message && <div className="toast" role="status"><span>{message}</span><button aria-label="Dismiss message" onClick={() => setMessage('')}>×</button></div>}
    </main>
  );
}
