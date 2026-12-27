import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Send } from 'lucide-react';
import { Badge, Button, Input, SolidCard, StatePanel } from '../../components/ui/primitives';
import { fetchWhatsAppMessages, formatSupabaseError } from '../../lib/queries';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

const META_TEMPLATES = [
  {
    name: 'booking_confirmed',
    lang: 'hi',
    purpose: 'Confirm machine, time window, and frozen rate in simple Hindi',
  },
  {
    name: 'rain_reschedule',
    lang: 'hi',
    purpose: 'Notify farmer when monsoon rain shifts their booking slot',
  },
  {
    name: 'job_otp',
    lang: 'hi',
    purpose: 'Send 4-digit completion OTP (15 min expiry) to farmer',
  },
  {
    name: 'bill_issued',
    lang: 'hi',
    purpose: 'Send itemised 0% GST bill total after job completion',
  },
  {
    name: 'payment_reminder',
    lang: 'hi',
    purpose: 'Follow up on unpaid or mandi-credit balance dues',
  },
  {
    name: 'breakdown_farmer_alert',
    lang: 'hi',
    purpose: 'Warn waiting farmers immediately when a machine breaks down',
  },
];

export function WhatsAppPage() {
  const queryClient = useQueryClient();
  const messagesQuery = useQuery({
    queryKey: ['whatsapp-messages'],
    queryFn: fetchWhatsAppMessages,
    enabled: isSupabaseConfigured,
  });

  const [simPhone, setSimPhone] = useState('9826111001');
  const [simName, setSimName] = useState('Babulal Patidar');
  const [simKind, setSimKind] = useState<'whatsapp_text' | 'whatsapp_voice'>('whatsapp_voice');
  const [simText, setSimText] = useState(
    'कल सुबह 8 बजे 12 बीघा के लिए सीड ड्रिल भेज देना - सोयाबीन बोना है',
  );
  const [notice, setNotice] = useState<string | null>(null);

  const simulateInboundMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error('Supabase not configured');
      const { error: msgErr } = await supabase.from('whatsapp_messages').insert({
        direction: 'inbound',
        mode: 'simulate',
        phone: simPhone.trim(),
        language: 'hi',
        body_text: simText.trim(),
        status: 'received',
      });
      if (msgErr) throw msgErr;

      const { error: reqErr } = await supabase.from('booking_requests').insert({
        source: simKind,
        caller_name: simName.trim() || 'WhatsApp Farmer',
        caller_phone: simPhone.trim(),
        service_type: 'seed_drill',
        crop: 'soybean',
        crop_urgency: 2,
        notes: `[Simulated ${simKind}] ${simText.trim()}`,
        status: 'new',
      });
      if (reqErr) throw reqErr;
    },
    onSuccess: () => {
      setNotice('Simulated incoming WhatsApp message logged & routed to Request Inbox.');
      void queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] });
      void queryClient.invalidateQueries({ queryKey: ['booking-requests'] });
    },
    onError: (err) => setNotice(formatSupabaseError(err)),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">WhatsApp Cloud API (Simulate Mode)</h2>
          <p className="text-sm text-[var(--text-muted)]">
            WHATSAPP_MODE=simulate logs every Hindi farmer confirmation, OTP, bill, and reminder without external Meta calls.
          </p>
        </div>
        <Badge tone="amber">WHATSAPP_MODE = simulate</Badge>
      </div>

      {notice ? (
        <SolidCard className="border-l-4 border-l-[#1B4D3E] py-3">
          <p className="text-sm font-medium">{notice}</p>
        </SolidCard>
      ) : null}

      {/* Simulate Inbound Webhook */}
      {isSupabaseConfigured ? (
        <SolidCard className="space-y-3">
          <h3 className="text-base font-semibold flex items-center gap-2">
            <Send className="h-4 w-4 text-[#1B4D3E]" />
            Simulate Incoming Farmer WhatsApp Message / Voice Note
          </h3>
          <div className="grid gap-3 sm:grid-cols-4">
            <Input value={simName} onChange={(e) => setSimName(e.target.value)} placeholder="Farmer Name" />
            <Input value={simPhone} onChange={(e) => setSimPhone(e.target.value)} placeholder="Phone" />
            <select
              className="min-h-[44px] rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
              value={simKind}
              onChange={(e) => setSimKind(e.target.value as 'whatsapp_text' | 'whatsapp_voice')}
            >
              <option value="whatsapp_voice">WhatsApp Voice Note</option>
              <option value="whatsapp_text">WhatsApp Text</option>
            </select>
            <Button onClick={() => simulateInboundMutation.mutate()}>
              Inject to Request Inbox
            </Button>
          </div>
          <Input value={simText} onChange={(e) => setSimText(e.target.value)} />
        </SolidCard>
      ) : null}

      {/* Message Log */}
      <SolidCard>
        <h3 className="text-base font-semibold flex items-center gap-2 mb-3">
          <MessageSquare className="h-4 w-4 text-[#1B4D3E]" />
          Simulated Message Log
        </h3>
        {!isSupabaseConfigured ? (
          <StatePanel
            kind="empty"
            title="Supabase pending"
            message="Connect Supabase to view live simulated WhatsApp logs."
          />
        ) : messagesQuery.isLoading ? (
          <p className="text-sm text-[var(--text-muted)]">Loading WhatsApp log...</p>
        ) : (messagesQuery.data ?? []).length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No WhatsApp messages logged yet.</p>
        ) : (
          <div className="space-y-2.5">
            {(messagesQuery.data ?? []).map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-[var(--border-solid)] p-3 flex flex-col gap-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Badge tone={m.direction === 'inbound' ? 'amber' : 'mint'}>{m.direction}</Badge>
                    <span className="font-semibold">{m.phone}</span>
                    {m.template_name ? <Badge tone="slate">{m.template_name}</Badge> : null}
                  </div>
                  <span className="text-[var(--text-muted)]">
                    {new Date(m.created_at).toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="text-sm">{m.body_text}</p>
              </div>
            ))}
          </div>
        )}
      </SolidCard>

      {/* Meta Templates Required for Live Mode */}
      <SolidCard>
        <h3 className="text-base font-semibold mb-3">
          Meta Cloud API Templates Required Before Switching to Live Mode
        </h3>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {META_TEMPLATES.map((tpl) => (
            <div key={tpl.name} className="rounded-xl border border-[var(--border-solid)] p-3">
              <div className="flex items-center justify-between">
                <code className="text-xs font-bold">{tpl.name}</code>
                <Badge tone="slate">{tpl.lang}</Badge>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">{tpl.purpose}</p>
            </div>
          ))}
        </div>
      </SolidCard>
    </div>
  );
}
