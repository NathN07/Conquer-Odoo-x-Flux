import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatInrFromPaise, type PaymentMethod } from '@dharti/shared';
import { Check, IndianRupee, MessageCircle, ReceiptIndianRupee, Scale } from 'lucide-react';
import { BillReceiptCard } from '../../components/billing/BillReceiptCard';
import { Badge, Button, Input, PageHeaderBand, SolidCard, StatePanel } from '../../components/ui/primitives';
import {
  fetchBillsAndPayments,
  fetchJobCards,
  formatSupabaseError,
  type BillRow,
  type JobCardRow,
} from '../../lib/queries';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth-context';

export function BillingPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const billsQuery = useQuery({
    queryKey: ['bills-payments'],
    queryFn: fetchBillsAndPayments,
    enabled: isSupabaseConfigured,
  });
  const jobCardsQuery = useQuery({
    queryKey: ['job-cards'],
    queryFn: fetchJobCards,
    enabled: isSupabaseConfigured,
  });

  const [payingBill, setPayingBill] = useState<BillRow | null>(null);
  const [receipt, setReceipt] = useState<{ id: string; celebrate: boolean } | null>(null);
  const [payRupees, setPayRupees] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('upi');
  const [payRef, setPayRef] = useState('');
  const [reviewingCard, setReviewingCard] = useState<JobCardRow | null>(null);
  const [adjHours, setAdjHours] = useState('');
  const [adjAcres, setAdjAcres] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const approveReviewMutation = useMutation({
    mutationFn: async () => {
      if (!supabase || !reviewingCard) return;
      const { error: upErr } = await supabase
        .from('job_cards')
        .update({
          manager_review_status: adjHours || adjAcres ? 'adjusted' : 'approved',
          manager_adjusted_hours: adjHours ? Number(adjHours) : null,
          manager_adjusted_acres: adjAcres ? Number(adjAcres) : null,
          manager_reviewed_by: user?.id ?? null,
          manager_review_notes: reviewNotes.trim() || 'Reviewed by manager',
        })
        .eq('id', reviewingCard.id);
      if (upErr) throw upErr;

      const { error: billErr } = await supabase.rpc('generate_bill_for_job_card', {
        p_job_card_id: reviewingCard.id,
      });
      if (billErr) throw billErr;
    },
    onSuccess: () => {
      setReviewingCard(null);
      setAdjHours('');
      setAdjAcres('');
      setReviewNotes('');
      setNotice('Manager review approved & itemised bill generated.');
      void queryClient.invalidateQueries({ queryKey: ['job-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['bills-payments'] });
      void queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] });
    },
    onError: (err) => setNotice(formatSupabaseError(err)),
  });

  const recordPaymentMutation = useMutation({
    mutationFn: async () => {
      if (!supabase || !payingBill) return;
      const amountPaise = Math.round(Number(payRupees) * 100);
      if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
        throw new Error('Enter a positive payment amount in ₹');
      }
      const { error } = await supabase.from('payments').insert({
        bill_id: payingBill.id,
        farmer_id: payingBill.farmer_id,
        amount_paise: amountPaise,
        method: payMethod,
        reference_no: payRef.trim() || null,
        received_by: user?.id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      if (payingBill) setReceipt({ id: payingBill.id, celebrate: true });
      setPayingBill(null);
      setPayRupees('');
      setPayRef('');
      setNotice('Payment recorded and bill balance updated automatically.');
      void queryClient.invalidateQueries({ queryKey: ['bills-payments'] });
    },
    onError: (err) => setNotice(formatSupabaseError(err)),
  });

  const sendReminderMutation = useMutation({
    mutationFn: async (bill: BillRow) => {
      if (!supabase) return;
      const farmerName = bill.farmers?.full_name ?? 'किसान भाई';
      const phone = bill.farmers?.phone ?? '';
      const { error } = await supabase.from('whatsapp_messages').insert({
        direction: 'outbound',
        mode: 'simulate',
        farmer_id: bill.farmer_id,
        phone,
        template_name: 'payment_reminder',
        language: 'hi',
        body_text: `नमस्ते ${farmerName} जी, आपका बिल #${bill.bill_number} बकाया राशि ${formatInrFromPaise(bill.balance_paise)} शेष है। मंडी बिक्री या UPI से भुगतान करें। - धरती कृषि रेंटल्स`,
        payload: { bill_id: bill.id, balance_paise: bill.balance_paise },
        status: 'simulated',
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setNotice('Hindi payment reminder logged to WhatsApp (simulate mode).');
      void queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] });
    },
    onError: (err) => setNotice(formatSupabaseError(err)),
  });

  const villageDues = useMemo(() => {
    const map = new Map<string, { village: string; balancePaise: number; count: number }>();
    for (const bill of billsQuery.data?.bills ?? []) {
      if (bill.balance_paise <= 0) continue;
      const name = bill.villages?.name_en ?? 'Unknown';
      const entry = map.get(name) ?? { village: name, balancePaise: 0, count: 0 };
      entry.balancePaise += bill.balance_paise;
      entry.count += 1;
      map.set(name, entry);
    }
    return [...map.values()].sort((a, b) => b.balancePaise - a.balancePaise);
  }, [billsQuery.data?.bills]);

  if (!isSupabaseConfigured) {
    return (
      <StatePanel
        kind="empty"
        title="Connect Supabase to view Bills & Dues"
        message="Bills are derived from confirmed job cards in integer paise with 0% GST and automatic payment balance triggers."
      />
    );
  }

  if (billsQuery.isLoading || jobCardsQuery.isLoading) {
    return <StatePanel kind="loading" title="Loading Billing & Dues" message="Fetching itemised bills and payments..." />;
  }

  const pendingReviews = (jobCardsQuery.data ?? []).filter(
    (jc) => jc.manager_review_status === 'pending',
  );
  const bills = billsQuery.data?.bills ?? [];

  return (
    <div className="space-y-6">
      <PageHeaderBand
        title="Itemised Bills, Manager Review & Village Dues"
        subtitle="Every bill comes from a confirmed job card, carries no GST, and updates live when cash, UPI, or mandi payments arrive."
        icon={<ReceiptIndianRupee className="h-6 w-6 text-[#FDE68A]" />}
        right={<Badge tone="mint">No GST on Farm Hire</Badge>}
      />

      {notice ? (
        <SolidCard className="border-l-4 border-l-[#1B4D3E] py-3">
          <p className="text-sm font-medium">{notice}</p>
        </SolidCard>
      ) : null}

      {/* Pending Manager Reviews for Disputes / Stuck Time */}
      {pendingReviews.length > 0 ? (
        <SolidCard className="border-amber-500/60 space-y-3">
          <h3 className="text-base font-semibold flex items-center gap-2 text-[#D97706]">
            <Scale className="h-4 w-4" />
            Pending Manager Review ({pendingReviews.length})
          </h3>
          {pendingReviews.map((jc) => (
            <div
              key={jc.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-solid)] p-3"
            >
              <div>
                <div className="font-semibold">
                  {jc.bookings?.farmers?.full_name} · {jc.bookings?.machines?.code}
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Hours: {jc.computed_hours}h · Acres: {jc.actual_acres} ac · Stuck: {jc.stuck_minutes} min (
                  {jc.stuck_reason || jc.dispute_reason || 'Flagged'})
                </div>
              </div>
              <Button
                size="sm"
                variant="amber"
                onClick={() => {
                  setReviewingCard(jc);
                  setAdjHours(String(jc.computed_hours));
                  setAdjAcres(String(jc.actual_acres));
                }}
              >
                Review & Bill
              </Button>
            </div>
          ))}
        </SolidCard>
      ) : null}

      {reviewingCard ? (
        <SolidCard className="border-2 border-[#D97706] space-y-3">
          <h3 className="font-semibold">
            Manager Review: {reviewingCard.bookings?.farmers?.full_name}
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Approved Hours</label>
              <Input type="number" step="0.1" value={adjHours} onChange={(e) => setAdjHours(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Approved Acres</label>
              <Input type="number" step="0.1" value={adjAcres} onChange={(e) => setAdjAcres(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Manager Note</label>
              <Input value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} />
            </div>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => approveReviewMutation.mutate()}>
              <Check className="h-4 w-4" />
              Approve & Generate Bill
            </Button>
            <Button variant="ghost" onClick={() => setReviewingCard(null)}>
              Cancel
            </Button>
          </div>
        </SolidCard>
      ) : null}

      {/* Record Payment Panel */}
      {payingBill ? (
        <SolidCard className="border-2 border-[#1B4D3E] space-y-3">
          <h3 className="font-semibold flex items-center gap-2">
            <IndianRupee className="h-4 w-4 text-[#1B4D3E]" />
            Record Payment for {payingBill.bill_number} ({payingBill.farmers?.full_name} — Balance{' '}
            {formatInrFromPaise(payingBill.balance_paise)})
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Amount (₹)</label>
              <Input
                type="number"
                step="1"
                value={payRupees}
                onChange={(e) => setPayRupees(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Method</label>
              <select
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash (Field)</option>
                <option value="mandi_credit">Mandi Sale Settlement</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reference / Note</label>
              <Input
                placeholder="UPI ref or receipt #"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => recordPaymentMutation.mutate()}>Save Payment</Button>
            <Button variant="ghost" onClick={() => setPayingBill(null)}>
              Cancel
            </Button>
          </div>
        </SolidCard>
      ) : null}

      {/* Itemised Bills Table */}
      <SolidCard className="overflow-x-auto">
        <h3 className="text-base font-semibold mb-3">Itemised Bills</h3>
        {bills.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No bills issued yet.</p>
        ) : (
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-solid)] text-xs uppercase text-[var(--text-muted)]">
                <th className="py-2 pr-3">Bill #</th>
                <th className="py-2 pr-3">Farmer & Village</th>
                <th className="py-2 pr-3">Qty x Rate</th>
                <th className="py-2 pr-3">Deductions</th>
                <th className="py-2 pr-3">Total (0% GST)</th>
                <th className="py-2 pr-3">Balance</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.id} className="border-b border-[var(--border-solid)]/60">
                  <td className="py-3 pr-3 font-mono font-semibold">{b.bill_number}</td>
                  <td className="py-3 pr-3">
                    <div className="font-semibold">{b.farmers?.full_name}</div>
                    <div className="text-xs text-[var(--text-muted)]">{b.villages?.name_en}</div>
                  </td>
                  <td className="py-3 pr-3">
                    <div>
                      {b.billable_quantity} {b.rate_unit === 'per_hour' ? 'hr' : 'ac'} ×{' '}
                      {formatInrFromPaise(b.rate_paise)}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      Gross: {formatInrFromPaise(b.gross_amount_paise)}
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-xs">
                    {b.stuck_deduction_paise > 0
                      ? `Stuck -${formatInrFromPaise(b.stuck_deduction_paise)} `
                      : ''}
                    {b.discount_paise > 0 ? `Group -${formatInrFromPaise(b.discount_paise)}` : ''}
                    {b.stuck_deduction_paise === 0 && b.discount_paise === 0 ? '—' : ''}
                  </td>
                  <td className="py-3 pr-3 font-bold">{formatInrFromPaise(b.total_paise)}</td>
                  <td className="py-3 pr-3 font-bold text-[#D97706]">
                    {formatInrFromPaise(b.balance_paise)}
                  </td>
                  <td className="py-3 pr-3">
                    <Badge tone={b.status === 'paid' ? 'mint' : b.status === 'partial' ? 'amber' : 'red'}>
                      {b.status}
                    </Badge>
                  </td>
                  <td className="py-3 flex flex-wrap gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => setReceipt({ id: b.id, celebrate: false })}>
                      Receipt
                    </Button>
                    {b.balance_paise > 0 ? (
                      <>
                        <Button
                          size="sm"
                          onClick={() => {
                            setPayingBill(b);
                            setPayRupees(String(Math.round(b.balance_paise / 100)));
                          }}
                        >
                          Pay
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => sendReminderMutation.mutate(b)}
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Remind
                        </Button>
                      </>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">Settled</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SolidCard>

      {/* Village Dues Summary */}
      <SolidCard>
        <h3 className="text-base font-semibold mb-3">Outstanding Dues by Village</h3>
        {villageDues.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Zero pending dues across all villages.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {villageDues.map((v) => (
              <div
                key={v.village}
                className="rounded-xl border border-[var(--border-solid)] p-3.5 flex items-center justify-between"
              >
                <div>
                  <div className="font-semibold text-sm">{v.village}</div>
                  <div className="text-xs text-[var(--text-muted)]">{v.count} open bill(s)</div>
                </div>
                <div className="text-base font-bold text-[#D97706]">
                  {formatInrFromPaise(v.balancePaise)}
                </div>
              </div>
            ))}
          </div>
        )}
      </SolidCard>

      {bills
        .filter((b) => b.id === receipt?.id)
        .map((b) => (
          <BillReceiptCard
            key={b.id}
            bill={b}
            payments={(billsQuery.data?.payments ?? []).filter((p) => p.bill_id === b.id)}
            celebrate={receipt?.celebrate ?? false}
            onClose={() => setReceipt(null)}
          />
        ))}
    </div>
  );
}
