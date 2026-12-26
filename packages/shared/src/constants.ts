export type StaffRole = 'owner' | 'manager' | 'staff' | 'operator' | 'mechanic';

export type ServiceType =
  | 'tractor_rotavator'
  | 'seed_drill'
  | 'combine_harvester'
  | 'straw_reaper';

export type RateUnit = 'per_hour' | 'per_acre';

export type AreaUnit = 'acre' | 'bigha';

export type CropType = 'soybean' | 'wheat' | 'other';

export type RequestSource =
  | 'call'
  | 'missed_call'
  | 'whatsapp_text'
  | 'whatsapp_voice'
  | 'walk_in'
  | 'auto_reaper'
  | 'farmer_app';

export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'rescheduled';

export type MachineCategory = 'tractor' | 'seed_drill' | 'combine_harvester' | 'straw_reaper';

export type MachineStatus = 'available' | 'busy' | 'maintenance' | 'breakdown';

export type PaymentMethod = 'cash' | 'upi' | 'mandi_credit' | 'bank_transfer';

export type LanguageCode = 'hi' | 'en';

export interface ServiceRateSpec {
  ratePaise: number;
  unit: RateUnit;
  labelEn: string;
  labelHi: string;
  requiresTractorAttachment: boolean;
}

/**
 * Core problem.pdf rates (non-GST, integer paise):
 * - Tractor + Rotavator: Rs 1,000 / hour = 100_000 paise/hour
 * - Seed Drill: Rs 900 / acre = 90_000 paise/acre
 * - Combine Harvester: Rs 2,000 / acre = 200_000 paise/acre
 * - Small Tools: Rs 300 / day = 30_000 paise/day, Rs 1,000 deposit = 100_000 paise
 *
 * Owner-editable demo defaults where problem.pdf gives no value:
 * - Straw Reaper: Rs 1,200 / acre (120_000 paise/acre)
 * - Operator hourly pay: Rs 150 / hour (15_000 paise/hour)
 * - Group booking discount: 10%
 * - Small tool late fee: Rs 150 / day (15_000 paise/day)
 * - Stuck-time charge: 0% by default (excluded unless manager approves)
 */
export const DEFAULT_OWNER_SETTINGS = {
  tractorRotavatorRatePaisePerHour: 100_000,
  seedDrillRatePaisePerAcre: 90_000,
  combineHarvesterRatePaisePerAcre: 200_000,
  strawReaperRatePaisePerAcre: 120_000,
  smallToolRatePaisePerDay: 30_000,
  smallToolDepositPaise: 100_000,
  smallToolLateFeePaisePerDay: 15_000,
  groupDiscountPercent: 10,
  operatorDefaultHourlyPayPaise: 15_000,
  stuckTimeChargePercent: 0,
  defaultTravelBufferMinutes: 30,
  defaultBighaToAcreFactor: 0.625,
} as const;

export const SERVICE_CATALOG: Record<ServiceType, ServiceRateSpec> = {
  tractor_rotavator: {
    ratePaise: DEFAULT_OWNER_SETTINGS.tractorRotavatorRatePaisePerHour,
    unit: 'per_hour',
    labelEn: 'Tractor + Rotavator',
    labelHi: 'ट्रैक्टर + रोटावेटर',
    requiresTractorAttachment: false,
  },
  seed_drill: {
    ratePaise: DEFAULT_OWNER_SETTINGS.seedDrillRatePaisePerAcre,
    unit: 'per_acre',
    labelEn: 'Seed Drill',
    labelHi: 'सीड ड्रिल',
    requiresTractorAttachment: true,
  },
  combine_harvester: {
    ratePaise: DEFAULT_OWNER_SETTINGS.combineHarvesterRatePaisePerAcre,
    unit: 'per_acre',
    labelEn: 'Combine Harvester',
    labelHi: 'कंबाइन हार्वेस्टर',
    requiresTractorAttachment: false,
  },
  straw_reaper: {
    ratePaise: DEFAULT_OWNER_SETTINGS.strawReaperRatePaisePerAcre,
    unit: 'per_acre',
    labelEn: 'Straw Reaper',
    labelHi: 'स्ट्रॉ रीपर',
    requiresTractorAttachment: true,
  },
};

export const CROP_URGENCY_LABELS: Record<1 | 2 | 3, { en: string; hi: string }> = {
  1: { en: 'Normal', hi: 'सामान्य' },
  2: { en: 'High (Sowing/Harvest window)', hi: 'उच्च (बुवाई/कटाई समय)' },
  3: { en: 'Critical (Weather/Pest alert)', hi: 'अति आवश्यक (मौसम/कीट चेतावनी)' },
};
