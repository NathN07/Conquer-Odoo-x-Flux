import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Input, SolidCard } from '../ui/primitives';
import { useAuth } from '../../lib/auth-context';
import { useI18n } from '../../lib/i18n-context';
import { formatSupabaseError } from '../../lib/queries';
import { supabase } from '../../lib/supabase';

const selectClass =
  'w-full rounded-xl border border-[var(--border-solid)] bg-[var(--surface-solid)] px-3 py-2 text-sm';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1 text-xs font-semibold">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function AddMachineCard() {
  const { staffProfile } = useAuth();
  const { lang } = useI18n();
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('tractor');
  const [hours, setHours] = useState('0');
  const [interval, setIntervalHours] = useState('250');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  if (staffProfile?.role !== 'owner' && staffProfile?.role !== 'manager') return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    const { error } = await supabase.from('machines').insert({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      category,
      requires_tractor: category === 'seed_drill' || category === 'straw_reaper',
      current_engine_hours: Number(hours),
      last_service_hours: Number(hours),
      service_interval_hours: Number(interval),
    });
    setBusy(false);
    if (error) {
      setMessage(formatSupabaseError(error));
      return;
    }
    setMessage(lang === 'hi' ? 'मशीन जोड़ी गई।' : 'Machine added.');
    setCode('');
    setName('');
    void queryClient.invalidateQueries({ queryKey: ['reference-data'] });
  };

  return (
    <SolidCard className="space-y-3">
      <h3 className="text-base font-semibold">{lang === 'hi' ? 'नई मशीन जोड़ें' : 'Add machine'}</h3>
      <form onSubmit={(e) => void submit(e)} className="grid gap-3 sm:grid-cols-3">
        <Field label="Code"><Input required value={code} onChange={(e) => setCode(e.target.value)} /></Field>
        <Field label="Name"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Category">
          <select className={selectClass} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="tractor">Tractor</option>
            <option value="seed_drill">Seed drill</option>
            <option value="combine_harvester">Combine harvester</option>
            <option value="straw_reaper">Straw reaper</option>
          </select>
        </Field>
        <Field label="Engine hours now"><Input required type="number" min="0" step="0.1" value={hours} onChange={(e) => setHours(e.target.value)} /></Field>
        <Field label="Service every (hours)"><Input required type="number" min="1" value={interval} onChange={(e) => setIntervalHours(e.target.value)} /></Field>
        <div className="flex items-end"><Button type="submit" disabled={busy}>Add machine</Button></div>
      </form>
      {message ? <p role="status" className="text-sm font-semibold">{message}</p> : null}
    </SolidCard>
  );
}

export function ManageToolsCard() {
  const { lang } = useI18n();
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('battery_sprayer');
  const [rate, setRate] = useState('300');
  const [deposit, setDeposit] = useState('1000');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const damaged = useQuery({
    queryKey: ['damaged-tools'],
    enabled: Boolean(supabase),
    refetchInterval: 15000,
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase.from('tools').select('id, code, name_en').eq('status', 'damaged');
      if (error) throw error;
      return data ?? [];
    },
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['tools-rentals'] });
    void queryClient.invalidateQueries({ queryKey: ['damaged-tools'] });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    const { error } = await supabase.from('tools').insert({
      code: code.trim().toUpperCase(),
      name_en: name.trim(),
      name_hi: name.trim(),
      category,
      daily_rate_paise: Math.round(Number(rate) * 100),
      deposit_paise: Math.round(Number(deposit) * 100),
    });
    setBusy(false);
    if (error) {
      setMessage(formatSupabaseError(error));
      return;
    }
    setMessage(lang === 'hi' ? 'औज़ार जोड़ा गया।' : 'Tool added.');
    setCode('');
    setName('');
    refresh();
  };

  const markRepaired = async (id: string) => {
    if (!supabase) return;
    const { error } = await supabase.from('tools').update({ status: 'available' }).eq('id', id);
    setMessage(error ? formatSupabaseError(error) : 'Tool is available again.');
    refresh();
  };

  return (
    <SolidCard className="space-y-3">
      <h3 className="text-base font-semibold">{lang === 'hi' ? 'नया औज़ार जोड़ें' : 'Add tool'}</h3>
      <form onSubmit={(e) => void submit(e)} className="grid gap-3 sm:grid-cols-3">
        <Field label="Code"><Input required value={code} onChange={(e) => setCode(e.target.value)} /></Field>
        <Field label="Name"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Category">
          <select className={selectClass} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="battery_sprayer">Battery sprayer</option>
            <option value="water_pump">Water pump</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label="Rent per day (₹)"><Input required type="number" min="1" value={rate} onChange={(e) => setRate(e.target.value)} /></Field>
        <Field label="Deposit (₹)"><Input required type="number" min="0" value={deposit} onChange={(e) => setDeposit(e.target.value)} /></Field>
        <div className="flex items-end"><Button type="submit" disabled={busy}>Add tool</Button></div>
      </form>
      {(damaged.data ?? []).map((t) => (
        <div key={t.id} className="flex items-center justify-between gap-2 text-sm">
          <span>{t.code} · {t.name_en} is damaged</span>
          <Button size="sm" variant="secondary" onClick={() => void markRepaired(t.id)}>Mark repaired</Button>
        </div>
      ))}
      {message ? <p role="status" className="text-sm font-semibold">{message}</p> : null}
    </SolidCard>
  );
}
