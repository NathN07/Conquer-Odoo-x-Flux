import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve(process.cwd(), 'apps/web/package.json'));
const { createClient } = require('@supabase/supabase-js');

function loadEnv() {
  const merged = { ...process.env };
  for (const file of ['.env', '.env.local', 'apps/web/.env.local']) {
    const abs = resolve(process.cwd(), file);
    if (!existsSync(abs)) continue;
    for (const line of readFileSync(abs, 'utf8').split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const eq = t.indexOf('=');
      if (eq !== -1 && !merged[t.slice(0, eq).trim()]) {
        merged[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
      }
    }
  }
  return merged;
}

const env = loadEnv();
const url = env.VITE_SUPABASE_URL;
const anonKey = env.VITE_SUPABASE_ANON_KEY;
const password = env.DEMO_USER_PASSWORD;

if (!url || !anonKey) throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY');
if (!password) throw new Error('Set DEMO_USER_PASSWORD in your environment or ignored .env.local');

const DEMO_USERS = [
  { email: 'owner@dharti-demo.com', role: 'owner' },
  { email: 'manager@dharti-demo.com', role: 'manager' },
  { email: 'operator@dharti-demo.com', role: 'operator' },
  { email: 'mechanic@dharti-demo.com', role: 'mechanic' },
];

for (const u of DEMO_USERS) {
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({
    email: u.email,
    password,
  });
  if (error) {
    console.log(`${u.role} (${u.email}): ${error.message}`);
  } else {
    console.log(`${u.role} (${u.email}): verified login id=${data.user?.id}`);
  }
}
