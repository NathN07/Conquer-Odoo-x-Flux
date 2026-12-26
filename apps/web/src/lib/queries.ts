import { supabase } from './supabase';
import type {
  AreaUnit,
  BookingStatus,
  CropType,
  PaymentMethod,
  RequestSource,
  ServiceType,
} from '@dharti/shared';

export interface DistrictRow {
  id: string;
  name_en: string;
  name_hi: string;
  bigha_to_acre_factor: number;
}

export interface VillageRow {
  id: string;
  district_id: string;
  name_en: string;
  name_hi: string;
  default_travel_minutes: number;
  distance_km: number;
}

export interface OwnerSettingsRow {
  id: number;
  tractor_rotavator_rate_paise_per_hour: number;
  seed_drill_rate_paise_per_acre: number;
  combine_harvester_rate_paise_per_acre: number;
  straw_reaper_rate_paise_per_acre: number;
  small_tool_rate_paise_per_day: number;
  small_tool_deposit_paise: number;
  small_tool_late_fee_paise_per_day: number;
  group_discount_percent: number;
  operator_default_hourly_pay_paise: number;
  stuck_time_charge_percent: number;
  default_travel_buffer_minutes: number;
}

export interface MachineRow {
  id: string;
  code: string;
  name: string;
  category: 'tractor' | 'seed_drill' | 'combine_harvester' | 'straw_reaper';
  requires_tractor: boolean;
  current_engine_hours: number;
  service_interval_hours: number;
  last_service_hours: number;
  status: 'available' | 'busy' | 'maintenance' | 'breakdown';
  loan_emi_paise: number;
  subsidy_percent: number;
  subsidy_status: string;
  subsidy_claim_amount_paise: number;
  is_demo: boolean;
}

export interface OperatorRow {
  id: string;
  full_name: string;
  phone: string;
  role: string;
  hourly_pay_paise: number;
  is_available: boolean;
  unavailable_reason: string | null;
}

export interface FarmerRow {
  id: string;
  full_name: string;
  phone: string;
  village_id: string;
  preferred_language: 'hi' | 'en';
  notes: string | null;
  villages?: { name_en: string; name_hi: string; district_id: string } | null;
}

export interface FieldRow {
  id: string;
  farmer_id: string;
  village_id: string;
  name_label: string;
  area_acres: number;
  original_area_value: number;
  original_area_unit: AreaUnit;
  crop: CropType;
  soil_type: string | null;
}

export interface FarmerGroupRow {
  id: string;
  name: string;
  village_id: string;
  agreed_discount_percent: number;
}

export interface BookingRequestRow {
  id: string;
  farmer_id: string | null;
  field_id: string | null;
  village_id: string | null;
  farmer_group_id: string | null;
  source: RequestSource;
  caller_name: string;
  caller_phone: string;
  service_type: ServiceType;
  requested_date: string;
  preferred_time_slot?: string | null;
  crop: CropType;
  crop_urgency: 1 | 2 | 3;
  original_area_value: number | null;
  original_area_unit: AreaUnit | null;
  computed_acres: number | null;
  notes: string | null;
  status: 'new' | 'triaged' | 'scheduled' | 'rejected' | 'cancelled';
  manual_rank: number | null;
  manual_override_reason: string | null;
  requested_at: string;
  villages?: { name_en: string; name_hi: string; default_travel_minutes: number } | null;
}

export interface BookingRow {
  id: string;
  request_id: string | null;
  farmer_id: string;
  field_id: string;
  village_id: string;
  farmer_group_id: string | null;
  service_type: ServiceType;
  machine_id: string;
  attachment_machine_id: string | null;
  operator_id: string;
  scheduled_start: string;
  scheduled_end: string;
  travel_buffer_minutes: number;
  frozen_rate_paise: number;
  rate_unit: 'per_hour' | 'per_acre';
  group_discount_percent: number;
  status: BookingStatus;
  queue_override_reason: string | null;
  is_rain_rescheduled: boolean;
  reschedule_reason: string | null;
  farmers?: { full_name: string; phone: string } | null;
  fields?: { name_label: string; area_acres: number; original_area_value: number; original_area_unit: AreaUnit } | null;
  villages?: { name_en: string; name_hi: string } | null;
  machines?: { code: string; name: string; current_engine_hours: number } | null;
  operator?: { full_name: string } | null;
}

export interface JobCardRow {
  id: string;
  booking_id: string;
  operator_id: string;
  machine_id: string;
  hour_meter_start: number;
  hour_meter_end: number;
  computed_hours: number;
  stuck_minutes: number;
  stuck_reason: string | null;
  actual_acres: number;
  photo_url: string | null;
  notes: string | null;
  confirmation_method: 'pending' | 'otp' | 'signature' | 'manager_override';
  farmer_signature_data_url: string | null;
  confirmed_at: string | null;
  dispute_flag: boolean;
  dispute_reason: string | null;
  manager_review_status: 'not_needed' | 'pending' | 'approved' | 'adjusted';
  manager_adjusted_hours: number | null;
  manager_adjusted_acres: number | null;
  manager_review_notes: string | null;
  status: 'in_progress' | 'awaiting_confirmation' | 'disputed' | 'completed';
  created_at: string;
  bookings?: {
    id: string;
    service_type: ServiceType;
    frozen_rate_paise: number;
    rate_unit: 'per_hour' | 'per_acre';
    group_discount_percent: number;
    farmers?: { full_name: string; phone: string } | null;
    villages?: { name_en: string } | null;
    machines?: { code: string; name: string } | null;
  } | null;
}

export interface BillRow {
  id: string;
  bill_number: string;
  booking_id: string;
  job_card_id: string;
  farmer_id: string;
  village_id: string;
  rate_paise: number;
  rate_unit: 'per_hour' | 'per_acre';
  billable_quantity: number;
  gross_amount_paise: number;
  stuck_deduction_paise: number;
  discount_paise: number;
  gst_paise: number;
  total_paise: number;
  paid_paise: number;
  balance_paise: number;
  status: 'unpaid' | 'partial' | 'paid' | 'disputed' | 'void';
  due_date: string;
  issued_at: string;
  farmers?: { full_name: string; phone: string } | null;
  villages?: { name_en: string; name_hi: string } | null;
}

export interface PaymentRow {
  id: string;
  bill_id: string;
  farmer_id: string;
  amount_paise: number;
  method: PaymentMethod;
  reference_no: string | null;
  paid_at: string;
  notes: string | null;
}

export interface WhatsAppMessageRow {
  id: string;
  direction: 'outbound' | 'inbound';
  mode: 'simulate' | 'live';
  farmer_id: string | null;
  phone: string;
  template_name: string | null;
  language: 'hi' | 'en';
  body_text: string;
  status: string;
  created_at: string;
}

export interface DieselLogRow {
  id: string;
  machine_id: string;
  job_card_id: string | null;
  liters: number;
  cost_paise: number;
  filled_at: string;
  notes: string | null;
}

export function formatSupabaseError(err: unknown): string {
  if (!err || typeof err !== 'object') return 'Something went wrong. Please try again.';
  const e = err as { code?: string; message?: string; details?: string };
  if (e.code === '23P01') {
    return 'This machine, implement, or operator is already booked during that time (including travel time). Please pick another slot or machine.';
  }
  if (e.code === '42501') {
    return 'You do not have permission for this action.';
  }
  return e.message ?? e.details ?? 'Could not complete the request.';
}

function requireClient() {
  if (!supabase) throw new Error('Supabase client is not configured');
  return supabase;
}

export async function fetchReferenceData() {
  const client = requireClient();
  const [districtsRes, villagesRes, settingsRes, machinesRes, operatorsRes, groupsRes] =
    await Promise.all([
      client.from('districts').select('*').order('name_en'),
      client.from('villages').select('*').order('name_en'),
      client.from('owner_settings').select('*').eq('id', 1).single(),
      client.from('machines').select('*').order('code'),
      client
        .from('staff_profiles')
        .select('*')
        .eq('role', 'operator')
        .eq('is_active', true)
        .order('full_name'),
      client.from('farmer_groups').select('*').order('name'),
    ]);

  if (districtsRes.error) throw districtsRes.error;
  if (villagesRes.error) throw villagesRes.error;
  if (settingsRes.error) throw settingsRes.error;
  if (machinesRes.error) throw machinesRes.error;
  if (operatorsRes.error) throw operatorsRes.error;
  if (groupsRes.error) throw groupsRes.error;

  return {
    districts: (districtsRes.data ?? []) as DistrictRow[],
    villages: (villagesRes.data ?? []) as VillageRow[],
    settings: settingsRes.data as OwnerSettingsRow,
    machines: (machinesRes.data ?? []) as MachineRow[],
    operators: (operatorsRes.data ?? []) as OperatorRow[],
    groups: (groupsRes.data ?? []) as FarmerGroupRow[],
  };
}

export async function fetchFarmersAndFields() {
  const client = requireClient();
  const [farmersRes, fieldsRes] = await Promise.all([
    client
      .from('farmers')
      .select('*, villages(name_en, name_hi, district_id)')
      .order('full_name'),
    client.from('fields').select('*').order('name_label'),
  ]);
  if (farmersRes.error) throw farmersRes.error;
  if (fieldsRes.error) throw fieldsRes.error;
  return {
    farmers: (farmersRes.data ?? []) as FarmerRow[],
    fields: (fieldsRes.data ?? []) as FieldRow[],
  };
}

export async function fetchBookingRequests() {
  const client = requireClient();
  const { data, error } = await client
    .from('booking_requests')
    .select('*, villages(name_en, name_hi, default_travel_minutes)')
    .order('requested_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as BookingRequestRow[];
}

export async function fetchBookings() {
  const client = requireClient();
  const { data, error } = await client
    .from('bookings')
    .select(
      '*, farmers(full_name, phone), fields(name_label, area_acres, original_area_value, original_area_unit), villages(name_en, name_hi), machines!bookings_machine_id_fkey(code, name, current_engine_hours), operator:staff_profiles!bookings_operator_id_fkey(full_name)',
    )
    .order('scheduled_start', { ascending: true });
  if (error) throw error;
  return (data ?? []) as BookingRow[];
}

export async function fetchJobCards() {
  const client = requireClient();
  const { data, error } = await client
    .from('job_cards')
    .select(
      '*, bookings(id, service_type, frozen_rate_paise, rate_unit, group_discount_percent, farmers(full_name, phone), villages(name_en), machines!bookings_machine_id_fkey(code, name))',
    )
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as JobCardRow[];
}

export async function fetchBillsAndPayments() {
  const client = requireClient();
  const [billsRes, paymentsRes] = await Promise.all([
    client
      .from('bills')
      .select('*, farmers(full_name, phone), villages(name_en, name_hi)')
      .order('issued_at', { ascending: false }),
    client.from('payments').select('*').order('paid_at', { ascending: false }),
  ]);
  if (billsRes.error) throw billsRes.error;
  if (paymentsRes.error) throw paymentsRes.error;
  return {
    bills: (billsRes.data ?? []) as BillRow[],
    payments: (paymentsRes.data ?? []) as PaymentRow[],
  };
}

export async function fetchDieselAndMaintenance() {
  const client = requireClient();
  const [dieselRes, maintRes] = await Promise.all([
    client.from('diesel_logs').select('*').order('filled_at', { ascending: false }),
    client.from('maintenance_logs').select('*').order('performed_at', { ascending: false }),
  ]);
  if (dieselRes.error) throw dieselRes.error;
  if (maintRes.error) throw maintRes.error;
  return {
    dieselLogs: (dieselRes.data ?? []) as DieselLogRow[],
    maintenanceLogs: (maintRes.data ?? []) as Array<{
      id: string;
      machine_id: string;
      cost_paise: number;
      performed_at: string;
    }>,
  };
}

export async function fetchWhatsAppMessages() {
  const client = requireClient();
  const { data, error } = await client
    .from('whatsapp_messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as WhatsAppMessageRow[];
}

export async function uploadJobPhoto(bookingId: string, file: File): Promise<string> {
  const client = requireClient();
  const ext = file.name.split('.').pop() || 'jpg';
  const path = `${bookingId}/${Date.now()}.${ext}`;
  const { error } = await client.storage.from('job-photos').upload(path, file, {
    upsert: true,
    contentType: file.type || 'image/jpeg',
  });
  if (error) throw error;
  return path;
}

export async function getSignedJobPhotoUrl(path: string): Promise<string | null> {
  if (!supabase || !path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const { data, error } = await supabase.storage.from('job-photos').createSignedUrl(path, 3600);
  if (error) return null;
  return data.signedUrl;
}

export interface ToolRow {
  id: string;
  code: string;
  name_en: string;
  name_hi: string;
  category: 'battery_sprayer' | 'water_pump' | 'other';
  daily_rate_paise: number;
  deposit_paise: number;
  status: 'available' | 'checked_out' | 'damaged' | 'retired';
}

export interface ToolRentalRow {
  id: string;
  tool_id: string;
  farmer_id: string;
  checked_out_at: string;
  due_back_at: string;
  returned_at: string | null;
  checkout_condition: string;
  return_condition: string | null;
  daily_rate_paise: number;
  deposit_paise: number;
  late_fee_paise_per_day: number;
  rental_charge_paise: number;
  late_charge_paise: number;
  damage_deduction_paise: number;
  refund_paise: number;
  balance_due_paise: number;
  status: 'checked_out' | 'returned' | 'overdue' | 'lost';
  notes: string | null;
  tools?: { code: string; name_en: string; name_hi: string; category: string } | null;
  farmers?: { full_name: string; phone: string; villages?: { name_en: string } | null } | null;
}

export async function fetchToolsAndRentals() {
  const client = requireClient();
  const [toolsRes, rentalsRes] = await Promise.all([
    client.from('tools').select('*').order('code'),
    client
      .from('tool_rentals')
      .select('*, tools(code, name_en, name_hi, category), farmers(full_name, phone, villages(name_en))')
      .order('checked_out_at', { ascending: false }),
  ]);
  if (toolsRes.error) throw toolsRes.error;
  if (rentalsRes.error) throw rentalsRes.error;
  return {
    tools: (toolsRes.data ?? []) as ToolRow[],
    rentals: (rentalsRes.data ?? []) as ToolRentalRow[],
  };
}

export interface SparePartRow {
  id: string;
  part_code: string;
  name_en: string;
  name_hi: string;
  machine_category: string;
  quantity_in_stock: number;
  reorder_threshold: number;
  unit_cost_paise: number;
}

export interface BreakdownRow {
  id: string;
  machine_id: string;
  booking_id: string | null;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'acknowledged' | 'in_repair' | 'resolved';
  reported_at: string;
  resolved_at: string | null;
  resolution_notes: string | null;
  machines?: { code: string; name: string } | null;
}

export async function fetchMaintenanceData() {
  const client = requireClient();
  const [sparesRes, breakdownsRes, maintRes] = await Promise.all([
    client.from('spare_parts').select('*').order('part_code'),
    client
      .from('breakdowns')
      .select('*, machines(code, name)')
      .order('reported_at', { ascending: false }),
    client
      .from('maintenance_logs')
      .select('*, machines(code, name)')
      .order('performed_at', { ascending: false })
      .limit(30),
  ]);
  if (sparesRes.error) throw sparesRes.error;
  if (breakdownsRes.error) throw breakdownsRes.error;
  if (maintRes.error) throw maintRes.error;
  return {
    spareParts: (sparesRes.data ?? []) as SparePartRow[],
    breakdowns: (breakdownsRes.data ?? []) as BreakdownRow[],
    maintenanceLogs: (maintRes.data ?? []) as Array<{
      id: string;
      machine_id: string;
      service_type: string;
      engine_hours_at_service: number;
      cost_paise: number;
      notes: string | null;
      performed_at: string;
      machines?: { code: string; name: string } | null;
    }>,
  };
}
