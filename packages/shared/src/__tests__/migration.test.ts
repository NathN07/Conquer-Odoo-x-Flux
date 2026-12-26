import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../');

describe('Phase 1 Postgres migration & seed invariants', () => {
  it('enables RLS on every public table and defines GiST exclusion constraints', () => {
    const migrationsDir = resolve(ROOT, 'supabase/migrations');
    const files = readdirSync(migrationsDir).filter((f: string) => f.endsWith('.sql'));
    expect(files.length).toBeGreaterThan(0);

    const sql = files
      .map((f: string) => readFileSync(resolve(migrationsDir, f), 'utf8'))
      .join('\n');

    const tableMatches = [...sql.matchAll(/create table public\.([a-z_]+)/g)].map((m) => m[1]);
    expect(tableMatches.length).toBeGreaterThan(15);

    for (const table of tableMatches) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
    }

    expect(sql).toContain('bookings_no_machine_overlap');
    expect(sql).toContain('bookings_no_attachment_overlap');
    expect(sql).toContain('bookings_no_operator_overlap');
    expect(sql).toContain('exclude using gist');
    expect(sql).toContain('check (gst_paise = 0)');
  });

  it('seeds 40 villages, 8 tractors, 5 seed drills, 2 harvesters, 2 reapers, 10 operators', () => {
    const seedSql = readFileSync(resolve(ROOT, 'supabase/seed.sql'), 'utf8');
    for (let i = 1; i <= 40; i++) {
      expect(seedSql).toContain(`(${i}, '`);
    }
    for (let i = 1; i <= 8; i++) {
      expect(seedSql).toContain(`'TR-0${i}'`);
    }
    for (let i = 1; i <= 5; i++) {
      expect(seedSql).toContain(`'SD-0${i}'`);
    }
    expect(seedSql).toContain("'CH-01'");
    expect(seedSql).toContain("'CH-02'");
    expect(seedSql).toContain("'SR-01'");
    expect(seedSql).toContain("'SR-02'");
    for (let i = 1; i <= 10; i++) {
      const suffix = i < 10 ? `000${i}` : `00${i}`;
      expect(seedSql).toContain(`'982601${suffix}'`);
    }
  });
});
