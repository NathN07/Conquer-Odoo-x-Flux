-- Dharti Agri Rentals: Demo Seed Data (clearly flagged is_demo = true)
-- Fleet & Geography: 40 villages near Indore, 8 tractors, 5 seed drills,
-- 2 combine harvesters, 2 straw reapers, 10 operators, small tools, and sample workflows.

insert into public.districts (id, name_en, name_hi, bigha_to_acre_factor, is_demo)
values
  ('00000000-0000-4000-8000-000000000101', 'Indore (Malwa)', 'इंदौर (मालवा)', 0.62500, true),
  ('00000000-0000-4000-8000-000000000102', 'Ujjain', 'उज्जैन', 0.50000, true)
on conflict (id) do nothing;

-- 40 Demo Villages near Indore
with village_rows(idx, name_en, name_hi, mins, km) as (
  values
    (1, 'Depalpur', 'देपालपुर', 20, 12.5),
    (2, 'Sanwer', 'सांवेर', 25, 16.0),
    (3, 'Mhowgaon', 'महूगांव', 30, 21.0),
    (4, 'Hatod', 'हातोद', 20, 14.0),
    (5, 'Betma', 'बेटमा', 28, 19.5),
    (6, 'Gautampura', 'गौतमपुरा', 35, 26.0),
    (7, 'Rau', 'राऊ', 15, 9.5),
    (8, 'Simrol', 'सिमरोल', 30, 22.0),
    (9, 'Khudel', 'खुड़ैल', 25, 17.5),
    (10, 'Kampel', 'कम्पेल', 32, 23.0),
    (11, 'Mangliya', 'मांगलिया', 18, 11.0),
    (12, 'Shipra', 'शिप्रा', 28, 20.0),
    (13, 'Dharampuri', 'धरमपुरी', 22, 15.0),
    (14, 'Dakachya', 'डकाच्या', 25, 17.0),
    (15, 'Kshipra Bujurg', 'क्षिप्रा बुजुर्ग', 30, 21.5),
    (16, 'Bicholi Mardana', 'बिचौली मर्दाना', 15, 8.5),
    (17, 'Kanadia', 'कनाड़िया', 16, 10.0),
    (18, 'Palda', 'पालदा', 15, 8.0),
    (19, 'Tillor Khurd', 'तिल्लोर खुर्द', 27, 18.5),
    (20, 'Tillor Bujurg', 'तिल्लोर बुजुर्ग', 28, 19.0),
    (21, 'Harsola', 'हरसोला', 32, 24.0),
    (22, 'Hasalpur', 'हसलपुर', 35, 27.0),
    (23, 'Badgonda', 'बड़गोंदा', 34, 25.5),
    (24, 'Manpur', 'मानपुर', 40, 32.0),
    (25, 'Pithampur Kalan', 'पीथमपुर कलां', 30, 22.5),
    (26, 'Choral', 'चोरल', 38, 29.0),
    (27, 'Banjari', 'बंजारी', 24, 16.5),
    (28, 'Barlai Jagir', 'बरलई जागीर', 26, 18.0),
    (29, 'Kudana', 'कुदाना', 22, 14.5),
    (30, 'Panod', 'पनोद', 25, 17.0),
    (31, 'Alwasa', 'अलवासा', 20, 13.0),
    (32, 'Kankariya Bordia', 'कंकरिया बोरदिया', 24, 16.0),
    (33, 'Asrawad Khurd', 'असरावद खुर्द', 18, 11.5),
    (34, 'Morod', 'मोरोद', 22, 14.0),
    (35, 'Limbodi', 'लिम्बोदी', 14, 7.5),
    (36, 'Rangwasa', 'रंगवासा', 19, 12.0),
    (37, 'Sinhasa', 'सिंहासा', 17, 10.5),
    (38, 'Machal', 'माचल', 29, 20.5),
    (39, 'Ghatabillod', 'घाटाबिल्लौद', 33, 24.5),
    (40, 'Ajnod', 'अजनोद', 31, 22.0)
)
insert into public.villages (id, district_id, name_en, name_hi, default_travel_minutes, distance_km, is_demo)
select
  ('00000000-0000-4000-8001-' || lpad(idx::text, 12, '0'))::uuid,
  '00000000-0000-4000-8000-000000000101',
  name_en, name_hi, mins, km, true
from village_rows
on conflict (id) do nothing;

-- Staff: 1 Owner, 1 Manager, 1 Mechanic, and 10 Operators
insert into public.staff_profiles (id, full_name, phone, role, hourly_pay_paise, is_available, unavailable_reason, is_demo)
values
  ('00000000-0000-4000-8002-000000000001', 'Raghavendra Patel (Owner)', '9826000001', 'owner', 0, true, null, true),
  ('00000000-0000-4000-8002-000000000002', 'Mahesh Verma (Manager)', '9826000002', 'manager', 0, true, null, true),
  ('00000000-0000-4000-8002-000000000003', 'Iqbal Khan (Mechanic)', '9826000003', 'mechanic', 20000, true, null, true),
  ('00000000-0000-4000-8002-000000000011', 'Ramesh Solanki', '9826010001', 'operator', 15000, true, null, true),
  ('00000000-0000-4000-8002-000000000012', 'Suresh Patidar', '9826010002', 'operator', 15000, true, null, true),
  ('00000000-0000-4000-8002-000000000013', 'Kamlesh Chouhan', '9826010003', 'operator', 15000, true, null, true),
  ('00000000-0000-4000-8002-000000000014', 'Dinesh Parmar', '9826010004', 'operator', 15000, true, null, true),
  ('00000000-0000-4000-8002-000000000015', 'Vikram Mandloi', '9826010005', 'operator', 16000, true, null, true),
  ('00000000-0000-4000-8002-000000000016', 'Rajesh Yadav', '9826010006', 'operator', 15000, true, null, true),
  ('00000000-0000-4000-8002-000000000017', 'Bablu Malviya', '9826010007', 'operator', 15000, true, null, true),
  ('00000000-0000-4000-8002-000000000018', 'Harish Rathore', '9826010008', 'operator', 16000, true, null, true),
  ('00000000-0000-4000-8002-000000000019', 'Gopal Jat', '9826010009', 'operator', 15000, false, 'Sowing own soybean field (2 days)', true),
  ('00000000-0000-4000-8002-000000000020', 'Mukesh Prajapat', '9826010010', 'operator', 15000, false, 'Sowing own soybean field (2 days)', true)
on conflict (id) do nothing;

-- Fleet: 8 Tractors, 5 Seed Drills, 2 Combine Harvesters, 2 Straw Reapers
insert into public.machines (id, code, name, category, requires_tractor, current_engine_hours, service_interval_hours, last_service_hours, status, loan_emi_paise, subsidy_percent, subsidy_status, subsidy_claim_amount_paise, is_demo)
values
  ('00000000-0000-4000-8003-000000000001', 'TR-01', 'Mahindra 575 DI XP Plus + Rotavator', 'tractor', false, 1240.5, 250, 1100.0, 'available', 1850000, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000002', 'TR-02', 'Swaraj 744 FE + Rotavator', 'tractor', false, 980.0, 250, 800.0, 'available', 1720000, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000003', 'TR-03', 'John Deere 5310 GearPro', 'tractor', false, 1510.0, 250, 1300.0, 'available', 2200000, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000004', 'TR-04', 'Sonalika DI 750 III', 'tractor', false, 640.0, 250, 500.0, 'available', 1650000, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000005', 'TR-05', 'Massey Ferguson 241 DI', 'tractor', false, 1890.0, 250, 1750.0, 'available', 1480000, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000006', 'TR-06', 'Eicher 485 Super Plus', 'tractor', false, 1120.0, 250, 1000.0, 'available', 1550000, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000007', 'TR-07', 'New Holland 3630 TX', 'tractor', false, 775.0, 250, 510.0, 'available', 1950000, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000008', 'TR-08', 'Kubota MU4501 4WD', 'tractor', false, 430.0, 250, 250.0, 'available', 2100000, 0, 'none', 0, true),

  ('00000000-0000-4000-8003-000000000011', 'SD-01', 'Zero-Till Seed Drill 9-Tyne #1', 'seed_drill', true, 320.0, 200, 200.0, 'available', 0, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000012', 'SD-02', 'Zero-Till Seed Drill 9-Tyne #2', 'seed_drill', true, 290.0, 200, 200.0, 'available', 0, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000013', 'SD-03', 'Multi-Crop Seed Drill 11-Tyne #3', 'seed_drill', true, 410.0, 200, 300.0, 'available', 0, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000014', 'SD-04', 'Multi-Crop Seed Drill 11-Tyne #4', 'seed_drill', true, 180.0, 200, 100.0, 'available', 0, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000015', 'SD-05', 'Raised-Bed Seed Drill #5', 'seed_drill', true, 145.0, 200, 0.0, 'available', 0, 0, 'none', 0, true),

  ('00000000-0000-4000-8003-000000000021', 'CH-01', 'Kartar 4000 Combine Harvester #1', 'combine_harvester', false, 620.0, 200, 500.0, 'available', 4800000, 40.00, 'approved', 88000000, true),
  ('00000000-0000-4000-8003-000000000022', 'CH-02', 'Vishal 435 Combine Harvester #2', 'combine_harvester', false, 880.0, 200, 600.0, 'available', 4500000, 40.00, 'applied', 84000000, true),

  ('00000000-0000-4000-8003-000000000031', 'SR-01', 'Bhusa Straw Reaper 56" #1', 'straw_reaper', true, 210.0, 200, 100.0, 'available', 0, 0, 'none', 0, true),
  ('00000000-0000-4000-8003-000000000032', 'SR-02', 'Bhusa Straw Reaper 56" #2', 'straw_reaper', true, 165.0, 200, 100.0, 'available', 0, 0, 'none', 0, true)
on conflict (id) do nothing;

-- Small tools store: Battery Sprayers & Water Pumps
insert into public.tools (id, code, name_en, name_hi, category, daily_rate_paise, deposit_paise, status, is_demo)
values
  ('00000000-0000-4000-8004-000000000001', 'BS-01', 'Neptune Battery Sprayer 16L #1', 'बैटरी स्प्रेयर 16L #1', 'battery_sprayer', 30000, 100000, 'available', true),
  ('00000000-0000-4000-8004-000000000002', 'BS-02', 'Neptune Battery Sprayer 16L #2', 'बैटरी स्प्रेयर 16L #2', 'battery_sprayer', 30000, 100000, 'checked_out', true),
  ('00000000-0000-4000-8004-000000000003', 'BS-03', 'Neptune Battery Sprayer 16L #3', 'बैटरी स्प्रेयर 16L #3', 'battery_sprayer', 30000, 100000, 'available', true),
  ('00000000-0000-4000-8004-000000000004', 'BS-04', 'Kisan Kraft Battery Sprayer #4', 'बैटरी स्प्रेयर #4', 'battery_sprayer', 30000, 100000, 'available', true),
  ('00000000-0000-4000-8004-000000000005', 'WP-01', 'Honda 3HP Water Pump #1', 'पानी पंप 3HP #1', 'water_pump', 30000, 100000, 'checked_out', true),
  ('00000000-0000-4000-8004-000000000006', 'WP-02', 'Honda 3HP Water Pump #2', 'पानी पंप 3HP #2', 'water_pump', 30000, 100000, 'available', true)
on conflict (id) do nothing;

-- Spare parts inventory
insert into public.spare_parts (id, part_code, name_en, name_hi, machine_category, quantity_in_stock, reorder_threshold, unit_cost_paise, is_demo)
values
  ('00000000-0000-4000-8005-000000000001', 'SP-CH-BELT', 'Harvester Main Drive V-Belt', 'हार्वेस्टर मेन ड्राइव बेल्ट', 'combine_harvester', 1, 3, 240000, true),
  ('00000000-0000-4000-8005-000000000002', 'SP-TR-FILT', 'Tractor Oil & Diesel Filter Kit', 'ट्रैक्टर ऑयल व डीजल फिल्टर', 'tractor', 8, 4, 85000, true),
  ('00000000-0000-4000-8005-000000000003', 'SP-RT-BLD', 'Rotavator L-Blade Set (6 pcs)', 'रोटावेटर ब्लेड सेट', 'tractor', 12, 5, 195000, true),
  ('00000000-0000-4000-8005-000000000004', 'SP-TL-TANK', 'Sprayer Replacement 16L Tank', 'स्प्रेयर टैंक 16L', 'small_tool', 4, 2, 45000, true)
on conflict (id) do nothing;

-- Sample Farmers & Fields
insert into public.farmers (id, full_name, phone, village_id, preferred_language, notes, is_demo)
values
  ('00000000-0000-4000-8006-000000000001', 'Babulal Patidar', '9826111001', '00000000-0000-4000-8001-000000000001', 'hi', 'Sarpanch of Depalpur group', true),
  ('00000000-0000-4000-8006-000000000002', 'Shankarlal Choudhary', '9826111002', '00000000-0000-4000-8001-000000000002', 'hi', 'Black soil field near nala', true),
  ('00000000-0000-4000-8006-000000000003', 'Kailash Mukati', '9826111003', '00000000-0000-4000-8001-000000000004', 'hi', 'Pays after mandi sale', true),
  ('00000000-0000-4000-8006-000000000004', 'Ramprasad Gehlot', '9826111004', '00000000-0000-4000-8001-000000000005', 'hi', 'Regular soybean & wheat farmer', true),
  ('00000000-0000-4000-8006-000000000005', 'Devendra Thakur', '9826111005', '00000000-0000-4000-8001-000000000007', 'en', 'Prefers morning slot', true)
on conflict (id) do nothing;

insert into public.fields (id, farmer_id, village_id, name_label, area_acres, original_area_value, original_area_unit, crop, soil_type, is_demo)
values
  ('00000000-0000-4000-8007-000000000001', '00000000-0000-4000-8006-000000000001', '00000000-0000-4000-8001-000000000001', 'Depalpur East Plot (12 Bigha)', 7.500, 12.000, 'bigha', 'soybean', 'Black Cotton Soil', true),
  ('00000000-0000-4000-8007-000000000002', '00000000-0000-4000-8006-000000000002', '00000000-0000-4000-8001-000000000002', 'Sanwer Road Chak', 3.500, 3.500, 'acre', 'soybean', 'Heavy Black Soil', true),
  ('00000000-0000-4000-8007-000000000003', '00000000-0000-4000-8006-000000000003', '00000000-0000-4000-8001-000000000004', 'Hatod Nala Khet (8 Bigha)', 5.000, 8.000, 'bigha', 'wheat', 'Loamy Black', true),
  ('00000000-0000-4000-8007-000000000004', '00000000-0000-4000-8006-000000000004', '00000000-0000-4000-8001-000000000005', 'Betma Main Field', 4.000, 4.000, 'acre', 'soybean', 'Medium Black', true),
  ('00000000-0000-4000-8007-000000000005', '00000000-0000-4000-8006-000000000005', '00000000-0000-4000-8001-000000000007', 'Rau Hillock Field (6 Bigha)', 3.750, 6.000, 'bigha', 'wheat', 'Red-Black Mix', true)
on conflict (id) do nothing;

insert into public.farmer_groups (id, name, sarpanch_farmer_id, village_id, agreed_discount_percent, notes, is_demo)
values
  ('00000000-0000-4000-8008-000000000001', 'Depalpur Sarpanch Sowing Group (20 families)', '00000000-0000-4000-8006-000000000001', '00000000-0000-4000-8001-000000000001', 10.00, 'Agreed pre-monsoon collective seed drill rate', true)
on conflict (id) do nothing;

-- Sample Inbox Requests (Call, Missed Call, WhatsApp Text, WhatsApp Voice Note)
insert into public.booking_requests (
  id, farmer_id, field_id, village_id, farmer_group_id, source, caller_name, caller_phone,
  service_type, requested_date, crop, crop_urgency, original_area_value, original_area_unit, computed_acres,
  notes, status, requested_at, is_demo
)
values
  (
    '00000000-0000-4000-8009-000000000001',
    '00000000-0000-4000-8006-000000000001',
    '00000000-0000-4000-8007-000000000001',
    '00000000-0000-4000-8001-000000000001',
    '00000000-0000-4000-8008-000000000001',
    'call', 'Babulal Patidar', '9826111001',
    'tractor_rotavator', current_date + 1, 'soybean', 2, 12.000, 'bigha', 7.500,
    'Needs rotavator for 12 bigha before sowing', 'new', now() - interval '3 hours', true
  ),
  (
    '00000000-0000-4000-8009-000000000002',
    '00000000-0000-4000-8006-000000000004',
    '00000000-0000-4000-8007-000000000004',
    '00000000-0000-4000-8001-000000000005',
    null,
    'whatsapp_voice', 'Ramprasad Gehlot', '9826111004',
    'seed_drill', current_date + 1, 'soybean', 3, 4.000, 'acre', 4.000,
    'WhatsApp voice note: "100mm barish ke baad kal seed drill bhej dena"', 'new', now() - interval '2 hours', true
  ),
  (
    '00000000-0000-4000-8009-000000000003',
    null, null, '00000000-0000-4000-8001-000000000009', null,
    'missed_call', 'Unknown Caller (Khudel)', '9826998877',
    'seed_drill', current_date + 2, 'soybean', 1, null, 'bigha', null,
    'Missed call logged at 07:45 AM - callback pending', 'new', now() - interval '45 minutes', true
  )
on conflict (id) do nothing;
-- Demo historical bookings, job cards, bills, payments, diesel & WhatsApp logs (is_demo = true)
insert into public.bookings (
  id, farmer_id, field_id, village_id, service_type, machine_id, attachment_machine_id,
  operator_id, scheduled_start, scheduled_end, travel_buffer_minutes,
  frozen_rate_paise, rate_unit, group_discount_percent, status, is_demo
)
values
  (
    '00000000-0000-4000-8010-000000000001',
    '00000000-0000-4000-8006-000000000002',
    '00000000-0000-4000-8007-000000000002',
    '00000000-0000-4000-8001-000000000002',
    'tractor_rotavator',
    '00000000-0000-4000-8003-000000000001',
    null,
    '00000000-0000-4000-8002-000000000011',
    now() - interval '2 days',
    now() - interval '2 days' + interval '4 hours',
    25,
    100000,
    'per_hour',
    0,
    'completed',
    true
  ),
  (
    '00000000-0000-4000-8010-000000000002',
    '00000000-0000-4000-8006-000000000003',
    '00000000-0000-4000-8007-000000000003',
    '00000000-0000-4000-8001-000000000004',
    'seed_drill',
    '00000000-0000-4000-8003-000000000002',
    '00000000-0000-4000-8003-000000000011',
    '00000000-0000-4000-8002-000000000012',
    now() - interval '1 day',
    now() - interval '1 day' + interval '3 hours',
    20,
    90000,
    'per_acre',
    0,
    'completed',
    true
  ),
  (
    '00000000-0000-4000-8010-000000000003',
    '00000000-0000-4000-8006-000000000005',
    '00000000-0000-4000-8007-000000000005',
    '00000000-0000-4000-8001-000000000007',
    'tractor_rotavator',
    '00000000-0000-4000-8003-000000000003',
    null,
    '00000000-0000-4000-8002-000000000013',
    date_trunc('day', now()) + interval '1 day' + interval '7 hours',
    date_trunc('day', now()) + interval '1 day' + interval '10 hours',
    15,
    100000,
    'per_hour',
    0,
    'confirmed',
    true
  )
on conflict (id) do nothing;

insert into public.job_cards (
  id, booking_id, operator_id, machine_id, hour_meter_start, hour_meter_end,
  stuck_minutes, stuck_reason, actual_acres, confirmation_method, confirmed_at,
  dispute_flag, manager_review_status, status, is_demo
)
values
  (
    '00000000-0000-4000-8011-000000000001',
    '00000000-0000-4000-8010-000000000001',
    '00000000-0000-4000-8002-000000000011',
    '00000000-0000-4000-8003-000000000001',
    1236.5, 1240.5, 60, 'Stuck in wet black soil near nala (approved non-billable)',
    3.500, 'signature', now() - interval '2 days' + interval '4 hours',
    false, 'approved', 'completed', true
  ),
  (
    '00000000-0000-4000-8011-000000000002',
    '00000000-0000-4000-8010-000000000002',
    '00000000-0000-4000-8002-000000000012',
    '00000000-0000-4000-8003-000000000002',
    977.0, 980.0, 0, null,
    5.000, 'otp', now() - interval '1 day' + interval '3 hours',
    false, 'not_needed', 'completed', true
  )
on conflict (id) do nothing;

insert into public.diesel_logs (id, machine_id, job_card_id, operator_id, liters, cost_paise, notes, is_demo)
values
  (
    '00000000-0000-4000-8012-000000000001',
    '00000000-0000-4000-8003-000000000001',
    '00000000-0000-4000-8011-000000000001',
    '00000000-0000-4000-8002-000000000011',
    18.50, 175750, 'Full tank before Sanwer rotavator job', true
  ),
  (
    '00000000-0000-4000-8012-000000000002',
    '00000000-0000-4000-8003-000000000002',
    '00000000-0000-4000-8011-000000000002',
    '00000000-0000-4000-8002-000000000012',
    14.00, 133000, 'Hatod seed drill diesel fill', true
  )
on conflict (id) do nothing;

insert into public.bills (
  id, bill_number, booking_id, job_card_id, farmer_id, village_id,
  rate_paise, rate_unit, billable_quantity, gross_amount_paise,
  stuck_deduction_paise, discount_paise, gst_paise, total_paise,
  status, line_items, is_demo
)
values
  (
    '00000000-0000-4000-8013-000000000001',
    'DH-DEMO-0001',
    '00000000-0000-4000-8010-000000000001',
    '00000000-0000-4000-8011-000000000001',
    '00000000-0000-4000-8006-000000000002',
    '00000000-0000-4000-8001-000000000002',
    100000, 'per_hour', 3.000, 400000, 100000, 0, 0, 300000,
    'unpaid',
    '[{"label":"tractor_rotavator","rate_paise":100000,"rate_unit":"per_hour","quantity":3,"gross_paise":400000,"stuck_deduction_paise":100000,"discount_paise":0,"gst_paise":0,"total_paise":300000}]'::jsonb,
    true
  ),
  (
    '00000000-0000-4000-8013-000000000002',
    'DH-DEMO-0002',
    '00000000-0000-4000-8010-000000000002',
    '00000000-0000-4000-8011-000000000002',
    '00000000-0000-4000-8006-000000000003',
    '00000000-0000-4000-8001-000000000004',
    90000, 'per_acre', 5.000, 450000, 0, 0, 0, 450000,
    'unpaid',
    '[{"label":"seed_drill","rate_paise":90000,"rate_unit":"per_acre","quantity":5,"gross_paise":450000,"stuck_deduction_paise":0,"discount_paise":0,"gst_paise":0,"total_paise":450000}]'::jsonb,
    true
  )
on conflict (id) do nothing;

insert into public.payments (id, bill_id, farmer_id, amount_paise, method, reference_no, notes, is_demo)
values
  (
    '00000000-0000-4000-8014-000000000001',
    '00000000-0000-4000-8013-000000000002',
    '00000000-0000-4000-8006-000000000003',
    200000, 'upi', 'UPI-INDORE-4410', 'Part payment before mandi wheat sale', true
  )
on conflict (id) do nothing;

insert into public.whatsapp_messages (id, direction, mode, farmer_id, phone, template_name, language, body_text, status, is_demo)
values
  (
    '00000000-0000-4000-8015-000000000001',
    'outbound', 'simulate', '00000000-0000-4000-8006-000000000005', '9826111005',
    'booking_confirmed', 'hi',
    'नमस्ते Devendra Thakur जी, आपकी बुकिंग कन्फर्म हो गई है। मशीन: TR-03, रेट: ₹1,000/घंटा (0% GST)। - धरती कृषि रेंटल्स',
    'simulated', true
  )
on conflict (id) do nothing;
-- Demo active & overdue small tool checkouts
insert into public.tool_rentals (
  id, tool_id, farmer_id, checked_out_at, due_back_at,
  checkout_condition, daily_rate_paise, deposit_paise, late_fee_paise_per_day,
  status, notes, is_demo
)
values
  (
    '00000000-0000-4000-8016-000000000001',
    '00000000-0000-4000-8004-000000000002',
    '00000000-0000-4000-8006-000000000004',
    now() - interval '3 days',
    now() - interval '2 days',
    'Good - 16L tank & nozzle intact, full charge',
    30000, 100000, 15000,
    'overdue',
    'Whitefly spray checkout - 2 days overdue',
    true
  ),
  (
    '00000000-0000-4000-8016-000000000002',
    '00000000-0000-4000-8004-000000000005',
    '00000000-0000-4000-8006-000000000002',
    now() - interval '7 days',
    now() - interval '5 days',
    'Good - Honda 3HP pump + suction pipe',
    30000, 100000, 15000,
    'overdue',
    'Water pump overdue 5 days - farmer not answering call',
    true
  )
on conflict (id) do nothing;
