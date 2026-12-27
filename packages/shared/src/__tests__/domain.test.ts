import { describe, expect, it } from 'vitest';
import {
  acresToBigha,
  bookingCreateSchema,
  calculateJobBillPaise,
  calculateToolLateDaysIst,
  calculateToolSettlementIst,
  calculateToolSettlementPaise,
  convertToAcres,
  formatInrFromPaise,
  jobCardSubmitSchema,
  sortFairQueue,
  voiceAssistantResponseSchema,
} from '../index.js';

describe('@dharti/shared domain rules', () => {
  it('converts district-specific bigha to canonical acres accurately', () => {
    // 12 bigha in Indore/Malwa (0.625 acres/bigha) = 7.5 acres
    expect(convertToAcres(12, 'bigha', 0.625)).toBe(7.5);
    // Different district (0.4 acres/bigha)
    expect(convertToAcres(12, 'bigha', 0.4)).toBe(4.8);
    expect(convertToAcres(3.25, 'acre', 0.625)).toBe(3.25);
    expect(acresToBigha(7.5, 0.625)).toBe(12);
  });

  it('calculates GST-free hourly rotavator bill with uncharged stuck time (DH-DEMO-0001: 4h meter - 1h stuck = 3h billable = Rs 3,000)', () => {
    // 4 hours total on meter, 60 mins stuck in black soil, 0% stuck charge => 3 billable hours @ Rs 1,000/hr
    const bill = calculateJobBillPaise({
      ratePaise: 100_000,
      rateUnit: 'per_hour',
      computedHours: 4,
      actualAcres: 3,
      stuckMinutes: 60,
      stuckTimeChargePercent: 0,
    });
    expect(bill.gstPaise).toBe(0);
    expect(bill.grossAmountPaise).toBe(400_000);
    expect(bill.stuckDeductionPaise).toBe(100_000);
    expect(bill.billableQuantity).toBe(3);
    expect(bill.totalPaise).toBe(300_000);
    expect(formatInrFromPaise(bill.totalPaise)).toBe('₹3,000');
  });

  it('calculates acreage bill with group discount in integer paise', () => {
    // 4 acres Seed Drill @ Rs 900/acre = Rs 3,600 gross, 10% group discount = Rs 360 => Rs 3,240
    const bill = calculateJobBillPaise({
      ratePaise: 90_000,
      rateUnit: 'per_acre',
      computedHours: 2.5,
      actualAcres: 4,
      groupDiscountPercent: 10,
    });
    expect(bill.grossAmountPaise).toBe(360_000);
    expect(bill.discountPaise).toBe(36_000);
    expect(bill.totalPaise).toBe(324_000);
    expect(bill.gstPaise).toBe(0);
  });

  it('itemises small-tool late fees and damage deductions from Rs 1,000 deposit', () => {
    // Expected 1 day (Rs 300), returned 3 days late (4 days total => 3 late days * Rs 150 = Rs 450),
    // cracked tank damage = Rs 200. Total charges = 300 + 450 + 200 = Rs 950; refund = Rs 50.
    const settlement = calculateToolSettlementPaise({
      daysUsed: 4,
      expectedDays: 1,
      dailyRatePaise: 30_000,
      depositPaise: 100_000,
      lateFeePaisePerDay: 15_000,
      damageDeductionPaise: 20_000,
    });
    expect(settlement.rentalChargePaise).toBe(30_000);
    expect(settlement.lateDays).toBe(3);
    expect(settlement.lateChargePaise).toBe(45_000);
    expect(settlement.damageDeductionPaise).toBe(20_000);
    expect(settlement.refundPaise).toBe(5_000);
    expect(settlement.balanceDuePaise).toBe(0);
  });

  it('counts tool late days by Asia/Kolkata calendar dates (due 24 Dec, today 26 Dec => 2 days)', () => {
    const checkedOutAt = '2026-12-23T09:10:00+05:30';
    const dueBackAt = '2026-12-24T09:10:00+05:30';
    const nowIst = '2026-12-26T14:47:20+05:30';

    expect(calculateToolLateDaysIst(dueBackAt, nowIst)).toBe(2);

    const istSettlement = calculateToolSettlementIst({
      checkedOutAt,
      dueBackAt,
      returnedAt: nowIst,
      dailyRatePaise: 30_000,
      depositPaise: 100_000,
      lateFeePaisePerDay: 15_000,
      damageDeductionPaise: 0,
    });
    expect(istSettlement.lateDays).toBe(2);
    expect(istSettlement.rentalChargePaise).toBe(30_000);
    expect(istSettlement.lateChargePaise).toBe(30_000);
    expect(istSettlement.refundPaise).toBe(40_000);
  });

  it('orders fair queue by request time first, then crop urgency, honoring manual rank overrides', () => {
    const sorted = sortFairQueue([
      { id: 'late-urgent', requestedAt: '2026-06-15T10:00:00Z', cropUrgency: 3 },
      { id: 'early-normal', requestedAt: '2026-06-15T08:00:00Z', cropUrgency: 1 },
      { id: 'early-urgent', requestedAt: '2026-06-15T08:00:00Z', cropUrgency: 3 },
      { id: 'manual-top', requestedAt: '2026-06-15T11:00:00Z', cropUrgency: 1, manualRank: 1 },
    ]);
    expect(sorted.map((s) => s.id)).toEqual([
      'manual-top',
      'early-urgent',
      'early-normal',
      'late-urgent',
    ]);
  });

  it('rejects invalid booking time windows and missing signature on signature confirmation', () => {
    const badBooking = bookingCreateSchema.safeParse({
      farmerId: '11111111-1111-4111-8111-111111111111',
      fieldId: '11111111-1111-4111-8111-111111111111',
      villageId: '11111111-1111-4111-8111-111111111111',
      serviceType: 'tractor_rotavator',
      machineId: '11111111-1111-4111-8111-111111111111',
      operatorId: '11111111-1111-4111-8111-111111111111',
      scheduledStart: '2026-06-15T10:00:00Z',
      scheduledEnd: '2026-06-15T09:00:00Z',
      travelBufferMinutes: 30,
    });
    expect(badBooking.success).toBe(false);

    const badJobCard = jobCardSubmitSchema.safeParse({
      bookingId: '11111111-1111-4111-8111-111111111111',
      hourMeterStart: 100,
      hourMeterEnd: 103,
      actualAcres: 2.5,
      confirmationMethod: 'signature',
      farmerSignatureDataUrl: null,
    });
    expect(badJobCard.success).toBe(false);
  });

  it('validates voice assistant JSON with null unknowns and rejects invalid slot names', () => {
    const validPartial = voiceAssistantResponseSchema.safeParse({
      transcript: 'Hello, I want combine harvester',
      service_type: 'combine_harvester',
      requested_date: null,
      preferred_time_slot: null,
      field_id: null,
      reply: 'Combine harvester selected. Please pick date and slot.',
    });
    expect(validPartial.success).toBe(true);

    const badSlot = voiceAssistantResponseSchema.safeParse({
      transcript: 'Book tractor',
      service_type: 'tractor_rotavator',
      requested_date: '2026-12-28',
      preferred_time_slot: '22:00 - 24:00',
      field_id: null,
      reply: 'Invalid slot.',
    });
    expect(badSlot.success).toBe(false);
  });
});
