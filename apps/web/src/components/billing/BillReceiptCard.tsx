// Receipt card adapted from the "Ticket Confirmation Card" by @ravikatiyar162 on 21st.dev.
import { useEffect, useState } from 'react';
import { formatInrFromPaise } from '@dharti/shared';
import { CheckCircle2, Clock, Printer, X } from 'lucide-react';
import { Button } from '../ui/primitives';
import type { BillRow, PaymentRow } from '../../lib/queries';

const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#8b5cf6', '#f97316'];
const METHODS: Record<string, string> = {
  upi: 'UPI',
  cash: 'Cash',
  mandi_credit: 'Mandi settlement',
  bank_transfer: 'Bank transfer',
};
// Repeatable "random" number from 0 to 1, so rendering stays pure.
const noise = (n: number) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;

function Confetti() {
  const [show, setShow] = useState(
    () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const timer = setTimeout(() => setShow(false), 6000);
    return () => clearTimeout(timer);
  }, []);
  if (!show) return null;
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden print:hidden" aria-hidden="true">
      <style>{`@keyframes receipt-fall{to{transform:translateY(115vh) rotate(720deg);opacity:0}}`}</style>
      {Array.from({ length: 80 }, (_, i) => (
        <div
          key={i}
          className="absolute h-4 w-2"
          style={{
            left: `${noise(i + 1) * 100}%`,
            top: '-5%',
            backgroundColor: COLORS[i % COLORS.length],
            animation: `receipt-fall ${2.5 + noise(i + 2) * 2.5}s ${noise(i + 3) * 1.5}s linear forwards`,
          }}
        />
      ))}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-neutral-500">{label}</span>
      <span className="text-right font-semibold">{value}</span>
    </div>
  );
}

const Dashed = () => <div className="border-t-2 border-dashed border-neutral-300" aria-hidden="true" />;

interface Props {
  bill: BillRow;
  payments: PaymentRow[];
  celebrate: boolean;
  onClose: () => void;
}

export function BillReceiptCard({ bill, payments, celebrate, onClose }: Props) {
  const paid = bill.balance_paise <= 0;
  const Icon = paid ? CheckCircle2 : Clock;
  const issued = new Date(bill.issued_at).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Receipt ${bill.bill_number}`}
      className="fixed inset-0 z-[2000] overflow-y-auto bg-neutral-900 p-4 print:absolute print:bg-white"
    >
      {/* When printing, show only the receipt */}
      <style>{`@media print{body *{visibility:hidden}[role=dialog],[role=dialog] *{visibility:visible}}`}</style>
      {celebrate && paid ? <Confetti /> : null}
      <div className="relative mx-auto w-full max-w-sm rounded-2xl bg-white text-neutral-900 shadow-lg">
        <div className="flex flex-col items-center p-8 pb-6 text-center">
          <div className={`rounded-full p-3 ${paid ? 'bg-emerald-100' : 'bg-amber-100'}`}>
            <Icon className={`h-10 w-10 ${paid ? 'text-emerald-700' : 'text-amber-600'}`} />
          </div>
          <h2 className="mt-4 text-2xl font-semibold">{paid ? 'Thank you!' : 'Payment pending'}</h2>
          <p className="mt-1 text-neutral-500">
            {paid ? 'This bill is fully paid' : `${formatInrFromPaise(bill.balance_paise)} still due`}
          </p>
        </div>

        <div className="relative">
          <span className="absolute -left-4 -top-4 h-8 w-8 rounded-full bg-neutral-900 print:hidden" />
          <span className="absolute -right-4 -top-4 h-8 w-8 rounded-full bg-neutral-900 print:hidden" />
        </div>

        <div className="space-y-4 px-8 pb-8 text-sm">
          <Dashed />
          <Row label="Bill number" value={bill.bill_number} />
          <Row label="Issued" value={issued} />
          <Row label="Farmer" value={bill.farmers?.full_name ?? '—'} />
          <Row label="Village" value={bill.villages?.name_en ?? '—'} />
          <Dashed />
          <Row
            label={`${bill.billable_quantity} ${bill.rate_unit === 'per_hour' ? 'hours' : 'acres'} × ${formatInrFromPaise(bill.rate_paise)}`}
            value={formatInrFromPaise(bill.gross_amount_paise)}
          />
          {bill.stuck_deduction_paise > 0 ? (
            <Row label="Stuck time deduction" value={`-${formatInrFromPaise(bill.stuck_deduction_paise)}`} />
          ) : null}
          {bill.discount_paise > 0 ? (
            <Row label="Group discount" value={`-${formatInrFromPaise(bill.discount_paise)}`} />
          ) : null}
          <Row label="Total (no GST)" value={formatInrFromPaise(bill.total_paise)} />
          {payments.map((p) => (
            <Row key={p.id} label={`Paid by ${METHODS[p.method] ?? p.method}`} value={formatInrFromPaise(p.amount_paise)} />
          ))}
          <Row label="Balance" value={formatInrFromPaise(bill.balance_paise)} />
          <Dashed />
          <p className="text-center text-xs text-neutral-500">Dharti Agri Rentals · {bill.bill_number}</p>
          <div className="flex justify-center gap-2 print:hidden">
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print / PDF
            </Button>
            <Button size="sm" variant="amber" onClick={onClose}>
              <X className="h-4 w-4" /> Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
