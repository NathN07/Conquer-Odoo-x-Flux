import { z } from 'zod';

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^(\+91)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');

export const areaUnitSchema = z.enum(['acre', 'bigha']);
export const cropTypeSchema = z.enum(['soybean', 'wheat', 'other']);
export const serviceTypeSchema = z.enum([
  'tractor_rotavator',
  'seed_drill',
  'combine_harvester',
  'straw_reaper',
]);
export const requestSourceSchema = z.enum([
  'call',
  'missed_call',
  'whatsapp_text',
  'whatsapp_voice',
  'walk_in',
  'auto_reaper',
  'farmer_app',
]);

export const farmerSchema = z.object({
  fullName: z.string().trim().min(2, 'Farmer name is required'),
  phone: phoneSchema,
  villageId: z.string().uuid('Select a valid village'),
  preferredLanguage: z.enum(['hi', 'en']).default('hi'),
  notes: z.string().trim().max(500).optional(),
});

export const fieldSchema = z.object({
  farmerId: z.string().uuid(),
  villageId: z.string().uuid(),
  nameLabel: z.string().trim().min(1, 'Field label is required').max(120),
  originalAreaValue: z.number().positive('Area must be greater than 0'),
  originalAreaUnit: areaUnitSchema,
  crop: cropTypeSchema,
  soilType: z.string().trim().max(80).optional(),
});

export const bookingRequestCreateSchema = z.object({
  source: requestSourceSchema,
  farmerId: z.string().uuid().optional().nullable(),
  fieldId: z.string().uuid().optional().nullable(),
  villageId: z.string().uuid().optional().nullable(),
  farmerGroupId: z.string().uuid().optional().nullable(),
  callerName: z.string().trim().min(1, 'Caller name or label is required').max(120),
  callerPhone: phoneSchema,
  serviceType: serviceTypeSchema,
  requestedDate: z.string().min(1, 'Requested date is required'),
  crop: cropTypeSchema.default('soybean'),
  cropUrgency: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
  originalAreaValue: z.number().positive().optional().nullable(),
  originalAreaUnit: areaUnitSchema.default('bigha'),
  notes: z.string().trim().max(1000).optional(),
});

export const missedCallQuickEntrySchema = z.object({
  callerPhone: phoneSchema,
  callerName: z.string().trim().max(120).optional(),
  villageId: z.string().uuid().optional().nullable(),
  serviceType: serviceTypeSchema.default('tractor_rotavator'),
  notes: z.string().trim().max(500).optional(),
});

export const bookingCreateSchema = z
  .object({
    requestId: z.string().uuid().optional().nullable(),
    farmerId: z.string().uuid('Farmer is required'),
    fieldId: z.string().uuid('Field is required'),
    villageId: z.string().uuid('Village is required'),
    farmerGroupId: z.string().uuid().optional().nullable(),
    serviceType: serviceTypeSchema,
    machineId: z.string().uuid('Machine is required'),
    attachmentMachineId: z.string().uuid().optional().nullable(),
    operatorId: z.string().uuid('Operator is required'),
    scheduledStart: z.string().datetime({ offset: true }),
    scheduledEnd: z.string().datetime({ offset: true }),
    travelBufferMinutes: z.number().int().min(0).max(240).default(30),
    queueOverrideReason: z.string().trim().max(500).optional().nullable(),
  })
  .refine((data) => new Date(data.scheduledEnd) > new Date(data.scheduledStart), {
    message: 'End time must be after start time',
    path: ['scheduledEnd'],
  });

export const rainRescheduleSchema = z.object({
  bookingIds: z.array(z.string().uuid()).min(1, 'Select at least one booking'),
  shiftHours: z.number().int().min(1).max(720),
  reason: z.string().trim().min(3, 'Enter a reason (e.g. 100mm monsoon rain)'),
});

export const jobCardSubmitSchema = z
  .object({
    bookingId: z.string().uuid(),
    hourMeterStart: z.number().min(0),
    hourMeterEnd: z.number().min(0),
    actualAcres: z.number().positive('Actual acres must be greater than 0'),
    stuckMinutes: z.number().int().min(0).max(600).default(0),
    stuckReason: z.string().trim().max(400).optional(),
    photoUrl: z.string().trim().min(1).optional().nullable(),
    confirmationMethod: z.enum(['otp', 'signature', 'manager_override']),
    farmerSignatureDataUrl: z.string().optional().nullable(),
    farmerOtpCode: z.string().trim().length(4).optional().nullable(),
    disputeFlag: z.boolean().default(false),
    disputeReason: z.string().trim().max(500).optional(),
    dieselLiters: z.number().min(0).max(500).optional().nullable(),
    dieselCostPaise: z.number().int().min(0).optional().nullable(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((data) => data.hourMeterEnd >= data.hourMeterStart, {
    message: 'End hour meter cannot be less than start hour meter',
    path: ['hourMeterEnd'],
  })
  .refine(
    (data) =>
      data.confirmationMethod !== 'signature' ||
      (typeof data.farmerSignatureDataUrl === 'string' &&
        data.farmerSignatureDataUrl.startsWith('data:image/')),
    {
      message: 'Farmer signature is required when confirming by signature',
      path: ['farmerSignatureDataUrl'],
    },
  );

export const paymentCreateSchema = z.object({
  billId: z.string().uuid(),
  amountPaise: z.number().int().positive('Payment must be positive'),
  method: z.enum(['cash', 'upi', 'mandi_credit', 'bank_transfer']),
  referenceNo: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const ownerSettingsUpdateSchema = z.object({
  tractorRotavatorRatePaisePerHour: z.number().int().positive(),
  seedDrillRatePaisePerAcre: z.number().int().positive(),
  combineHarvesterRatePaisePerAcre: z.number().int().positive(),
  strawReaperRatePaisePerAcre: z.number().int().positive(),
  smallToolRatePaisePerDay: z.number().int().positive(),
  smallToolDepositPaise: z.number().int().nonnegative(),
  smallToolLateFeePaisePerDay: z.number().int().nonnegative(),
  groupDiscountPercent: z.number().min(0).max(50),
  operatorDefaultHourlyPayPaise: z.number().int().nonnegative(),
  stuckTimeChargePercent: z.number().min(0).max(100),
  defaultTravelBufferMinutes: z.number().int().min(0).max(180),
});

export const VOICE_ASSISTANT_SLOTS = [
  '06:00 - 09:00',
  '09:00 - 12:00',
  '12:00 - 15:00',
  '15:00 - 18:00',
] as const;

export const voiceAssistantResponseSchema = z.object({
  transcript: z.string(),
  service_type: serviceTypeSchema.nullable(),
  requested_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  preferred_time_slot: z.enum(VOICE_ASSISTANT_SLOTS).nullable(),
  field_id: z.string().uuid().nullable(),
  reply: z.string().min(1).max(400),
});

export type VoiceAssistantResponse = z.infer<typeof voiceAssistantResponseSchema>;
