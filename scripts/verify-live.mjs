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
await ownerClient.from('maintenance_logs').delete().eq('notes', 'Belt replaced in live test');
console.log('✓ 7. Live Breakdown alert (mechanic + waiting farmers) & Mechanic repair verified');

// 8. Operator mobile end-to-end flow: photo upload (upsert twice), job card upsert,
//    diesel upsert twice (no duplicate), generate_bill_for_job_card twice (no duplicate),
//    and verify booking is removed from operator's assigned confirmed/in_progress list.
const { data: opBooking, error: opBookErr } = await managerClient
  .from('bookings')
  .insert({
    farmer_id: FARMER_ID,
    field_id: FIELD_ID,
    village_id: VILLAGE_ID,
    service_type: 'tractor_rotavator',
    machine_id: TR04,
    operator_id: OP01,
    scheduled_start: '2027-08-01T08:00:00Z',
    scheduled_end: '2027-08-01T11:00:00Z',
    travel_buffer_minutes: 30,
    frozen_rate_paise: 100000,
    rate_unit: 'per_hour',
    status: 'confirmed',
  })
  .select('id')
  .single();
assert.equal(opBookErr, null, opBookErr?.message);

const opPhotoPath = `${opBooking.id}/field-photo.png`;
let createdJobCardId = null;
let createdBillId = null;

try {
  // Upload photo twice with upsert: true (verifies storage SELECT + INSERT + UPDATE)
  for (let i = 0; i < 2; i++) {
    const { error: pErr } = await operatorClient.storage
      .from('job-photos')
      .upload(opPhotoPath, Buffer.from(pngBase64, 'base64'), {
        contentType: 'image/png',
        upsert: true,
      });
    assert.equal(pErr, null, `Operator photo upload #${i + 1} failed: ${pErr?.message}`);
  }

  // Upsert job_card twice
  for (let i = 0; i < 2; i++) {
    const { data: jc, error: jcErr } = await operatorClient
      .from('job_cards')
      .upsert(
        {
          booking_id: opBooking.id,
          operator_id: OP01,
          machine_id: TR04,
          hour_meter_start: 640.0,
          hour_meter_end: 643.0,
          stuck_minutes: 0,
          actual_acres: 7.5,
          photo_url: opPhotoPath,
          confirmation_method: 'signature',
          farmer_signature_data_url: 'data:image/png;base64,AAAA',
          confirmed_at: new Date().toISOString(),
          dispute_flag: false,
          manager_review_status: 'not_needed',
          offline_client_id: `mob-${opBooking.id}`,
          status: 'completed',
        },
        { onConflict: 'booking_id' },
      )
      .select('id')
      .single();
    assert.equal(jcErr, null, `Operator job card upsert #${i + 1} failed: ${jcErr?.message}`);
    createdJobCardId = jc.id;
  }

  // Upsert diesel log twice with same offline_client_id => must create only 1 row
  const dieselClientId = `diesel-${opBooking.id}`;
  for (let i = 0; i < 2; i++) {
    const { error: dErr } = await operatorClient.from('diesel_logs').upsert(
      {
        machine_id: TR04,
        job_card_id: createdJobCardId,
        operator_id: OP01,
        liters: 12.5,
        cost_paise: 118750,
        offline_client_id: dieselClientId,
        notes: 'Operator retry safety test',
      },
      { onConflict: 'offline_client_id', ignoreDuplicates: true },
    );
    assert.equal(dErr, null, `Operator diesel upsert #${i + 1} failed: ${dErr?.message}`);
  }

  const { data: dieselRows } = await managerClient
    .from('diesel_logs')
    .select('id')
    .eq('offline_client_id', dieselClientId);
  assert.equal((dieselRows ?? []).length, 1, 'Expected exactly 1 diesel log across retries');

  // Call generate_bill_for_job_card twice as OPERATOR => must succeed and return same bill ID
  const { data: bill1, error: bill1Err } = await operatorClient.rpc('generate_bill_for_job_card', {
    p_job_card_id: createdJobCardId,
  });
  assert.equal(bill1Err, null, `Operator bill RPC #1 failed: ${bill1Err?.message}`);
  const { data: bill2, error: bill2Err } = await operatorClient.rpc('generate_bill_for_job_card', {
    p_job_card_id: createdJobCardId,
  });
  assert.equal(bill2Err, null, `Operator bill RPC #2 failed: ${bill2Err?.message}`);
  assert.equal(bill1, bill2, 'Retrying generate_bill_for_job_card must return the same bill ID');
  createdBillId = bill1;

  // Verify booking is now completed and no longer in operator's confirmed/in_progress list
  const { data: remainingAssigned } = await operatorClient
    .from('bookings')
    .select('id')
    .in('status', ['confirmed', 'in_progress']);
  assert.ok(
    !(remainingAssigned ?? []).some((b) => b.id === opBooking.id),
    'Completed booking must disappear from operator assigned jobs list',
  );

  // Verify mechanic CANNOT call generate_bill_for_job_card on operator's job card
  const { error: unauthBillErr } = await mechanicClient.rpc('generate_bill_for_job_card', {
    p_job_card_id: createdJobCardId,
  });
  assert.equal(unauthBillErr?.code, '42501', 'Non-assigned mechanic must be rejected with 42501');

  console.log('✓ 8. Operator live submit, photo upsert, idempotent retries & bill RPC verified');
} finally {
  if (createdBillId) await managerClient.from('bills').delete().eq('id', createdBillId);
  if (createdJobCardId) {
    await managerClient.from('diesel_logs').delete().eq('job_card_id', createdJobCardId);
    await managerClient.from('job_cards').delete().eq('id', createdJobCardId);
  }
  await managerClient.from('bookings').delete().eq('id', opBooking.id);
  await ownerClient.storage.from('job-photos').remove([opPhotoPath]);
  // Restore TR-04 original engine hours (640.0)
  await ownerClient
    .from('machines')
    .update({ current_engine_hours: 640.0 })
    .eq('id', TR04);
}

// 9. Farmer Self-Booking live OTP, RLS isolation, and 'farmer_app' request flow
const TEST_FARMER_PHONE = '9826990001';
const { data: otpReq, error: otpReqErr } = await anonClient.rpc('request_farmer_otp', {
  p_phone: TEST_FARMER_PHONE,
});
assert.equal(otpReqErr, null, otpReqErr?.message);
assert.ok(otpReq?.demo_otp, 'Expected demo_otp in demo mode');

// Wrong OTP must fail
const { error: badOtpErr } = await anonClient.rpc('verify_farmer_otp', {
  p_phone: TEST_FARMER_PHONE,
  p_otp: '0000',
});
assert.ok(badOtpErr, 'Wrong OTP must be rejected');

// Valid OTP must succeed and mint a real Supabase Auth session
const { data: otpVer, error: otpVerErr } = await anonClient.rpc('verify_farmer_otp', {
  p_phone: TEST_FARMER_PHONE,
  p_otp: otpReq.demo_otp,
});
assert.equal(otpVerErr, null, otpVerErr?.message);
assert.equal(otpVer.verified, true);

const farmerClient = createClient(url, key, { auth: { persistSession: false } });
const { data: fAuth, error: fSignErr } = await farmerClient.auth.signInWithPassword({
  email: otpVer.email,
  password: otpVer.temp_password,
});
assert.equal(fSignErr, null, fSignErr?.message);

// Farmer must see 0 staff/business rows
for (const tbl of ['staff_profiles', 'machines', 'bookings', 'bills', 'owner_settings']) {
  const { data: rows } = await farmerClient.from(tbl).select('*');
  assert.equal((rows ?? []).length, 0, `Farmer must see 0 rows in ${tbl}`);
}

let testFarmerId = null;
try {
  const { data: fRow, error: fInsErr } = await farmerClient
    .from('farmers')
    .insert({
      user_id: fAuth.user.id,
      full_name: 'Live Test Kisan',
      phone: TEST_FARMER_PHONE,
      village_id: VILLAGE_ID,
      preferred_language: 'hi',
    })
    .select('id')
    .single();
  assert.equal(fInsErr, null, fInsErr?.message);
  testFarmerId = fRow.id;

  const { data: fldRow, error: fldInsErr } = await farmerClient
    .from('fields')
    .insert({
      farmer_id: testFarmerId,
      village_id: VILLAGE_ID,
      name_label: 'Test Kisan Plot',
      area_acres: 2.5,
      original_area_value: 4,
      original_area_unit: 'bigha',
      crop: 'soybean',
    })
    .select('id')
    .single();
  assert.equal(fldInsErr, null, fldInsErr?.message);

  // Farmer CANNOT insert source = 'call'
  const { error: badSourceErr } = await farmerClient.from('booking_requests').insert({
    farmer_id: testFarmerId,
    field_id: fldRow.id,
    village_id: VILLAGE_ID,
    source: 'call',
    caller_name: 'Live Test Kisan',
    caller_phone: TEST_FARMER_PHONE,
    service_type: 'tractor_rotavator',
  });
  assert.equal(badSourceErr?.code, '42501', 'Farmer must only insert source = farmer_app');

  // Farmer CAN insert source = 'farmer_app'
  const { data: reqRow, error: reqInsErr } = await farmerClient
    .from('booking_requests')
    .insert({
      farmer_id: testFarmerId,
      field_id: fldRow.id,
      village_id: VILLAGE_ID,
      source: 'farmer_app',
      caller_name: 'Live Test Kisan',
      caller_phone: TEST_FARMER_PHONE,
      service_type: 'tractor_rotavator',
      computed_acres: 2.5,
      status: 'new',
    })
    .select('id')
    .single();
  assert.equal(reqInsErr, null, reqInsErr?.message);

  // Farmer sees ONLY their own 1 request, not seeded staff requests
  const { data: myReqs } = await farmerClient.from('booking_requests').select('id');
  assert.equal((myReqs ?? []).length, 1);
  assert.equal(myReqs[0].id, reqRow.id);

  await managerClient.from('booking_requests').delete().eq('id', reqRow.id);
  console.log('✓ 9. Live Farmer Self-Booking OTP, strict RLS & farmer_app queue verified');
} finally {
  if (testFarmerId) {
    await managerClient.from('farmers').delete().eq('id', testFarmerId);
  }
}
