import { readFile } from 'node:fs/promises';

function readEnv(source, name) {
  const line = source.split(/\r?\n/).find(item => item.trim().startsWith(`${name}=`));
  if (!line) return '';
  return line.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '');
}

let source;
try {
  source = await readFile('.env.local', 'utf8');
} catch {
  console.error('Could not read .env.local. Add the project URL and publishable key there first.');
  process.exit(2);
}

const url = readEnv(source, 'VITE_SUPABASE_URL');
const key = readEnv(source, 'VITE_SUPABASE_PUBLISHABLE_KEY');
if (!url || !key || key.includes('replace_me') || url.includes('your-project-ref')) {
  console.error('.env.local does not contain configured Supabase URL and publishable key values.');
  process.exit(2);
}

const endpoint = new URL('/rest/v1/subscriptions?select=id&limit=0', url);
try {
  const response = await fetch(endpoint, {
    method: 'GET',
    headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'count=exact' },
  });
  const range = response.headers.get('content-range');
  const body = await response.text();
  let errorInfo = {};
  try { errorInfo = JSON.parse(body); } catch { /* no response body */ }
  const detail = `${errorInfo.code ?? ''} ${errorInfo.message ?? ''}`.toLowerCase();
  if ((response.status === 401 || response.status === 403)
      && (detail.includes('permission denied') || detail.includes('not allowed') || detail.includes('42501'))) {
    console.log(`PASS: anonymous table access denied by database privileges (HTTP ${response.status}).`);
  } else if (response.status === 401 || response.status === 403) {
    console.error(`INCONCLUSIVE: Supabase rejected the request (HTTP ${response.status}); the key may be invalid or lack API access.`);
    process.exit(2);
  } else if (response.ok && (range?.endsWith('/0') || range === null)) {
    console.log(`PASS: request returned no rows to the anonymous role (HTTP ${response.status}; ${range ?? 'no count returned'}).`);
    console.log('This confirms no anonymous rows were exposed, but a zero count alone cannot distinguish RLS filtering from an empty table.');
  } else if (response.ok) {
    console.error(`FAIL: anonymous role can see ${range ?? 'a nonzero/unknown row count'} in the subscriptions table.`);
    process.exit(1);
  } else {
    console.error(`INCONCLUSIVE: Supabase returned HTTP ${response.status}; the migration may not be applied or the project URL may be wrong.`);
    process.exit(2);
  }
} catch {
  console.error('INCONCLUSIVE: could not reach the configured Supabase project.');
  process.exit(2);
}
