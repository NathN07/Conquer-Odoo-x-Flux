import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve(process.cwd(), 'apps/web/package.json'));
const { createClient } = require('@supabase/supabase-js');

function loadEnvFiles() {
  const merged = { ...process.env };
  const candidates = [
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '.env.local'),
    resolve(process.cwd(), 'apps/web/.env.local'),
  ];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const raw = readFileSync(file, 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!merged[key]) merged[key] = val;
    }
  }
  return merged;
}

const env = loadEnvFiles();
const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_ANON_KEY;
const password = env.DEMO_USER_PASSWORD;

if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in ignored .env.local');
}
if (!password) {
  throw new Error(
    'Missing DEMO_USER_PASSWORD. Export DEMO_USER_PASSWORD in your shell or ignored .env.local before running.',
  );
}

async function loginAs(email) {
  const client = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  assert.equal(error, null, `Login failed for ${email}: ${error?.message}`);
  assert.ok(data.session, `No session returned for ${email}`);
  return client;
}

const anonClient = createClient(url, key, { auth: { persistSession: false } });
const { data: anonFarmers } = await anonClient.from('farmers').select('id');
assert.equal((anonFarmers ?? []).length, 0, 'Anon must see 0 farmers');
const { data: anonBills } = await anonClient.from('bills').select('id');
assert.equal((anonBills ?? []).length, 0, 'Anon must see 0 bills');
console.log('✓ 1. Anon RLS isolation verified');

const ownerClient = await loginAs('owner@dharti-demo.com');
const managerClient = await loginAs('manager@dharti-demo.com');
const operatorClient = await loginAs('operator@dharti-demo.com');
const mechanicClient = await loginAs('mechanic@dharti-demo.com');
console.log('✓ 2. All 4 demo logins verified');

const { data: opBookings, error: opBErr } = await operatorClient.from('bookings').select('id');
assert.equal(opBErr, null);
const opBookingIds = (opBookings ?? []).map((b) => b.id);
assert.ok(opBookingIds.includes('00000000-0000-4000-8010-000000000001'));
assert.ok(!opBookingIds.includes('00000000-0000-4000-8010-000000000003'));

const { data: opBills } = await operatorClient.from('bills').select('id');
assert.equal((opBills ?? []).length, 0);
const { data: mechBills } = await mechanicClient.from('bills').select('id');
assert.equal((mechBills ?? []).length, 0);
const { data: mechFarmers } = await mechanicClient.from('farmers').select('id');
assert.equal((mechFarmers ?? []).length, 0);

const { data: originalSettings, error: origSetErr } = await ownerClient
  .from('owner_settings')
  .select('*')
  .eq('id', 1)
  .single();
assert.equal(origSetErr, null, origSetErr?.message);
assert.equal(
  originalSettings.small_tool_deposit_paise,
  100000,
  'owner_settings.small_tool_deposit_paise must be 100000 (Rs 1,000)',
);

const { data: mgrSettingsUp } = await managerClient
  .from('owner_settings')
  .update({ updated_at: new Date().toISOString() })
  .eq('id', 1)
  .select('id');
assert.equal((mgrSettingsUp ?? []).length, 0);

try {
  const { data: ownSettingsUp, error: ownSettingsErr } = await ownerClient
    .from('owner_settings')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', 1)
    .select('id');
  assert.equal(ownSettingsErr, null);
  assert.equal((ownSettingsUp ?? []).length, 1);
} finally {
  // Restore exact original owner_settings values
  const restoreFields = { ...originalSettings };
  delete restoreFields.id;
  await ownerClient.from('owner_settings').update(restoreFields).eq('id', 1);
}
console.log('✓ 3. Live RLS policies verified across all 4 roles (owner_settings preserved)');

const FARMER_ID = '00000000-0000-4000-8006-000000000001';
const FIELD_ID = '00000000-0000-4000-8007-000000000001';
const VILLAGE_ID = '00000000-0000-4000-8001-000000000001';
const TR04 = '00000000-0000-4000-8003-000000000004';
const TR05 = '00000000-0000-4000-8003-000000000005';
const SD02 = '00000000-0000-4000-8003-000000000012';
const OP01 = '00000000-0000-4000-8002-000000000011';
const OP02 = '00000000-0000-4000-8002-000000000012';

const createdIds = [];
try {
  const { data: b1, error: b1Err } = await managerClient
    .from('bookings')
    .insert({
      farmer_id: FARMER_ID,
      field_id: FIELD_ID,
      village_id: VILLAGE_ID,
      service_type: 'seed_drill',
      machine_id: TR04,
      attachment_machine_id: SD02,
      operator_id: OP01,
      scheduled_start: '2027-07-10T08:00:00Z',
      scheduled_end: '2027-07-10T10:00:00Z',
      travel_buffer_minutes: 30,
      frozen_rate_paise: 90000,
      rate_unit: 'per_acre',
      status: 'confirmed',
    })
    .select('id')
    .single();
  assert.equal(b1Err, null, b1Err?.message);
  createdIds.push(b1.id);

  const { error: errMachine } = await managerClient.from('bookings').insert({
    farmer_id: FARMER_ID,
    field_id: FIELD_ID,
    village_id: VILLAGE_ID,
    service_type: 'tractor_rotavator',
    machine_id: TR04,
    operator_id: OP02,
    scheduled_start: '2027-07-10T10:15:00Z',
    scheduled_end: '2027-07-10T11:15:00Z',
    travel_buffer_minutes: 30,
    frozen_rate_paise: 100000,
    rate_unit: 'per_hour',
    status: 'confirmed',
  });
  assert.equal(errMachine?.code, '23P01');

  const { error: errOperator } = await managerClient.from('bookings').insert({
    farmer_id: FARMER_ID,
    field_id: FIELD_ID,
    village_id: VILLAGE_ID,
    service_type: 'tractor_rotavator',
    machine_id: TR05,
    operator_id: OP01,
    scheduled_start: '2027-07-10T09:00:00Z',
    scheduled_end: '2027-07-10T11:00:00Z',
    travel_buffer_minutes: 30,
    frozen_rate_paise: 100000,
    rate_unit: 'per_hour',
    status: 'confirmed',
  });
  assert.equal(errOperator?.code, '23P01');

  const { error: errAttachment } = await managerClient.from('bookings').insert({
    farmer_id: FARMER_ID,
    field_id: FIELD_ID,
    village_id: VILLAGE_ID,
    service_type: 'seed_drill',
    machine_id: TR05,
    attachment_machine_id: SD02,
    operator_id: OP02,
    scheduled_start: '2027-07-10T09:30:00Z',
    scheduled_end: '2027-07-10T11:30:00Z',
    travel_buffer_minutes: 30,
    frozen_rate_paise: 90000,
    rate_unit: 'per_acre',
    status: 'confirmed',
  });
  assert.equal(errAttachment?.code, '23P01');
  console.log('✓ 4. Live double-booking prevention (23P01) verified');
} finally {
  if (createdIds.length > 0) {
    await managerClient.from('bookings').delete().in('id', createdIds);
  }
}

const pngBase64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const testPhotoPath = `verify-live/${Date.now()}.png`;
const { error: upErr } = await operatorClient.storage
  .from('job-photos')
  .upload(testPhotoPath, Buffer.from(pngBase64, 'base64'), {
    contentType: 'image/png',
    upsert: true,
  });
assert.equal(upErr, null, upErr?.message);

const { data: signedData, error: signErr } = await operatorClient.storage
  .from('job-photos')
  .createSignedUrl(testPhotoPath, 60);
assert.equal(signErr, null, signErr?.message);
const imgResp = await fetch(signedData.signedUrl);
assert.equal(imgResp.status, 200);
await ownerClient.storage.from('job-photos').remove([testPhotoPath]);
console.log('✓ 5. Live Storage upload & signed URL verified');

// 6. Small Tools Desk live checkout + checkin RPCs (BS-01)
const BS01 = '00000000-0000-4000-8004-000000000001';
const { data: rentalId, error: coErr } = await managerClient.rpc('checkout_small_tool', {
  p_tool_id: BS01,
  p_farmer_id: FARMER_ID,
  p_expected_days: 1,
  p_checkout_condition: 'Good - live test',
  p_notes: 'live verification',
});
assert.equal(coErr, null, coErr?.message);
assert.ok(rentalId);

// Double checkout must fail
const { error: doubleCoErr } = await managerClient.rpc('checkout_small_tool', {
  p_tool_id: BS01,
  p_farmer_id: FARMER_ID,
  p_expected_days: 1,
});
assert.ok(doubleCoErr, 'Second checkout of checked-out tool must fail');

// Check in with Rs 200 (20000 paise) damage deduction -> Rs 300 rent + Rs 200 damage = Rs 500 refund
const { data: settlement, error: ciErr } = await managerClient.rpc('checkin_small_tool', {
  p_rental_id: rentalId,
  p_return_condition: 'Cracked tank',
  p_damage_deduction_paise: 20000,
  p_mark_tool_damaged: false,
  p_notes: 'live verification complete',
});
assert.equal(ciErr, null, ciErr?.message);
assert.equal(settlement.rental_charge_paise, 30000);
assert.equal(settlement.damage_deduction_paise, 20000);
assert.equal(settlement.refund_paise, 50000);

// Cleanup test rental & WhatsApp messages
await managerClient.from('tool_rentals').delete().eq('id', rentalId);

// Also test calendar-day late fee calculation in Asia/Kolkata (due 2 days ago => late_days === 2)
const { data: lateRental, error: lateInsErr } = await managerClient
  .from('tool_rentals')
  .insert({
    tool_id: BS01,
    farmer_id: FARMER_ID,
    checked_out_at: new Date(Date.now() - 3 * 86400_000).toISOString(),
    due_back_at: new Date(Date.now() - 2 * 86400_000).toISOString(),
    checkout_condition: 'Good - IST late day test',
    daily_rate_paise: 30000,
    deposit_paise: 100000,
    late_fee_paise_per_day: 15000,
    status: 'overdue',
  })
  .select('id')
  .single();
assert.equal(lateInsErr, null, lateInsErr?.message);

const { data: lateSettlement, error: lateCiErr } = await managerClient.rpc('checkin_small_tool', {
  p_rental_id: lateRental.id,
  p_return_condition: 'Good',
  p_damage_deduction_paise: 0,
  p_mark_tool_damaged: false,
});
assert.equal(lateCiErr, null, lateCiErr?.message);
assert.equal(lateSettlement.late_days, 2, `Expected 2 IST calendar days late, got ${lateSettlement.late_days}`);
assert.equal(lateSettlement.rental_charge_paise, 30000);
assert.equal(lateSettlement.late_charge_paise, 30000);
assert.equal(lateSettlement.refund_paise, 40000);

await managerClient.from('tool_rentals').delete().eq('id', lateRental.id);
console.log('✓ 6. Live Small Tools Desk checkout, overlap guard & IST calendar late settlement verified');

// 7. Fleet & Maintenance: breakdown alert (mechanic + waiting farmers) + service completion
const CH02 = '00000000-0000-4000-8003-000000000022';
const { data: bdRes, error: bdErr } = await operatorClient.rpc('report_machine_breakdown', {
  p_machine_id: CH02,
  p_booking_id: null,
  p_description: 'Snapped drive belt during live test',
  p_severity: 'critical',
});
assert.equal(bdErr, null, bdErr?.message);
assert.equal(bdRes.mechanic_notified, true);
assert.ok(bdRes.waiting_farmers_notified >= 1, 'Expected waiting farmer behind CH-02 to be notified');

// Mechanic completes repair & resets CH-02 back to available
const { error: srvErr } = await mechanicClient.rpc('complete_machine_service', {
  p_machine_id: CH02,
  p_service_type: 'repair',
  p_spare_part_id: null,
  p_spare_qty: 0,
  p_cost_paise: 120000,
  p_notes: 'Belt replaced in live test',
});
assert.equal(srvErr, null, srvErr?.message);

// Cleanup test breakdown & maintenance log
await ownerClient.from('breakdowns').delete().eq('id', bdRes.breakdown_id);
console.log('✓ 7. Live Breakdown alert (mechanic + waiting farmers) & Mechanic repair verified');
