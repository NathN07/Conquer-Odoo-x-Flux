import type { RateUnit } from './constants.js';

export interface BillCalculationInput {
  ratePaise: number;
  rateUnit: RateUnit;
  computedHours: number;
  actualAcres: number;
  stuckMinutes?: number;
  stuckTimeChargePercent?: number;
  groupDiscountPercent?: number;
  managerAdjustedHours?: number | null;
  managerAdjustedAcres?: number | null;
}

export interface BillCalculationResult {
  billableQuantity: number;
  grossAmountPaise: number;
  stuckDeductionPaise: number;
  discountPaise: number;
  gstPaise: 0;
  totalPaise: number;
}

export function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

/**
 * Calculates a GST-free farm machinery rental bill in integer paise.
 * - Hourly services use meter hours minus uncharged stuck time (configurable percent).
 * - Acreage services use actual covered acres (or manager-adjusted acres).
 * - All arithmetic rounds cleanly to integer paise.
 */
export function calculateJobBillPaise(input: BillCalculationInput): BillCalculationResult {
  const {
    ratePaise,
    rateUnit,
    computedHours,
    actualAcres,
    stuckMinutes = 0,
    stuckTimeChargePercent = 0,
    groupDiscountPercent = 0,
    managerAdjustedHours,
    managerAdjustedAcres,
  } = input;

  if (!Number.isInteger(ratePaise) || ratePaise < 0) {
    throw new Error('ratePaise must be a non-negative integer');
  }
  if (stuckTimeChargePercent < 0 || stuckTimeChargePercent > 100) {
    throw new Error('stuckTimeChargePercent must be between 0 and 100');
  }
  if (groupDiscountPercent < 0 || groupDiscountPercent > 100) {
    throw new Error('groupDiscountPercent must be between 0 and 100');
  }

  let billableQuantity = 0;
  let grossAmountPaise = 0;
  let stuckDeductionPaise = 0;

  if (rateUnit === 'per_hour') {
    const rawHours = Math.max(0, managerAdjustedHours ?? computedHours);
    const stuckHours = Math.min(rawHours, Math.max(0, stuckMinutes) / 60);
    const unchargedFraction = (100 - stuckTimeChargePercent) / 100;
    const rawGross = Math.round(rawHours * ratePaise);
    stuckDeductionPaise = Math.round(stuckHours * unchargedFraction * ratePaise);
    grossAmountPaise = rawGross;
    billableQuantity = Math.round((rawHours - stuckHours * unchargedFraction) * 100) / 100;
  } else {
    const acres = Math.max(0, managerAdjustedAcres ?? actualAcres);
    billableQuantity = Math.round(acres * 1000) / 1000;
    grossAmountPaise = Math.round(billableQuantity * ratePaise);
  }

  const netBeforeDiscount = Math.max(0, grossAmountPaise - stuckDeductionPaise);
  const discountPaise = Math.round((netBeforeDiscount * groupDiscountPercent) / 100);
  const totalPaise = Math.max(0, netBeforeDiscount - discountPaise);

  return {
    billableQuantity,
    grossAmountPaise,
    stuckDeductionPaise,
    discountPaise,
    gstPaise: 0,
    totalPaise,
  };
}

export interface ToolSettlementInput {
  daysUsed: number;
  expectedDays: number;
  dailyRatePaise: number;
  depositPaise: number;
  lateFeePaisePerDay: number;
  damageDeductionPaise: number;
}

export interface ToolSettlementResult {
  rentalChargePaise: number;
  lateDays: number;
  lateChargePaise: number;
  damageDeductionPaise: number;
  totalChargesPaise: number;
  refundPaise: number;
  balanceDuePaise: number;
}

const IST_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getIstCalendarDateUtcMs(dateInput: string | number | Date): number {
  const parts = IST_DATE_FORMATTER.format(new Date(dateInput)).split('-');
  return Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

export function istCalendarDaysBetween(
  startInput: string | number | Date,
  endInput: string | number | Date,
): number {
  return Math.round(
    (getIstCalendarDateUtcMs(endInput) - getIstCalendarDateUtcMs(startInput)) / 86_400_000,
  );
}

export function calculateToolLateDaysIst(
  dueBackAt: string | number | Date,
  nowInput: string | number | Date,
): number {
  return Math.max(0, istCalendarDaysBetween(dueBackAt, nowInput));
}

export function calculateToolSettlementIst(input: {
  checkedOutAt: string | number | Date;
  dueBackAt: string | number | Date;
  returnedAt: string | number | Date;
  dailyRatePaise: number;
  depositPaise: number;
  lateFeePaisePerDay: number;
  damageDeductionPaise: number;
}): ToolSettlementResult {
  const daysUsed = Math.max(1, istCalendarDaysBetween(input.checkedOutAt, input.returnedAt));
  const expectedDays = Math.max(1, istCalendarDaysBetween(input.checkedOutAt, input.dueBackAt));
  const lateDays = Math.max(0, istCalendarDaysBetween(input.dueBackAt, input.returnedAt));
  const billedBaseDays = Math.max(1, Math.min(daysUsed, expectedDays));

  const rentalChargePaise = billedBaseDays * input.dailyRatePaise;
  const lateChargePaise = lateDays * input.lateFeePaisePerDay;
  const damageDeductionPaise = Math.max(0, Math.round(input.damageDeductionPaise));
  const totalChargesPaise = rentalChargePaise + lateChargePaise + damageDeductionPaise;

  const refundPaise = Math.max(0, input.depositPaise - totalChargesPaise);
  const balanceDuePaise = Math.max(0, totalChargesPaise - input.depositPaise);

  return {
    rentalChargePaise,
    lateDays,
    lateChargePaise,
    damageDeductionPaise,
    totalChargesPaise,
    refundPaise,
    balanceDuePaise,
  };
}

/**
 * Itemises small-tool checkout settlement against the upfront deposit.
 * Late days are charged on their own; damage is deducted from deposit; remaining deposit is refunded
 * (or extra balance due is surfaced if total charges + damage exceed the deposit).
 */
export function calculateToolSettlementPaise(
  input: ToolSettlementInput,
): ToolSettlementResult {
  const days = Math.max(1, Math.ceil(input.daysUsed));
  const expected = Math.max(1, Math.ceil(input.expectedDays));
  const lateDays = Math.max(0, days - expected);
  const billedBaseDays = Math.min(days, expected);

  const rentalChargePaise = billedBaseDays * input.dailyRatePaise;
  const lateChargePaise = lateDays * input.lateFeePaisePerDay;
  const damageDeductionPaise = Math.max(0, Math.round(input.damageDeductionPaise));
  const totalChargesPaise = rentalChargePaise + lateChargePaise + damageDeductionPaise;

  const refundPaise = Math.max(0, input.depositPaise - totalChargesPaise);
  const balanceDuePaise = Math.max(0, totalChargesPaise - input.depositPaise);

  return {
    rentalChargePaise,
    lateDays,
    lateChargePaise,
    damageDeductionPaise,
    totalChargesPaise,
    refundPaise,
    balanceDuePaise,
  };
}

export interface FairQueueCandidate {
  id: string;
  requestedAt: string | Date;
  cropUrgency: 1 | 2 | 3;
  manualRank?: number | null;
}

/**
 * Fair queue order:
 * 1. Explicit manager-audited override rank (if present)
 * 2. Earlier request time (FIFO by calendar day/timestamp) — wait: prompt says:
 *    "Fair queue: request time, then crop urgency. Manual jumps need a reason and audit."
 * So primary key is requestedAt ascending, tie-broken by cropUrgency descending (3 before 1).
 */
export function sortFairQueue<T extends FairQueueCandidate>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const aOverride = a.manualRank ?? Number.POSITIVE_INFINITY;
    const bOverride = b.manualRank ?? Number.POSITIVE_INFINITY;
    if (aOverride !== bOverride) {
      return aOverride - bOverride;
    }
    const timeA = new Date(a.requestedAt).getTime();
    const timeB = new Date(b.requestedAt).getTime();
    if (timeA !== timeB) {
      return timeA - timeB;
    }
    return b.cropUrgency - a.cropUrgency;
  });
}
