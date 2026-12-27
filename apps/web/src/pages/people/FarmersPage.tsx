import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { KeyRound, Users } from 'lucide-react';
import { Button, Input, PageHeaderBand, SolidCard, StatePanel } from '../../components/ui/primitives';
import { useI18n } from '../../lib/i18n-context';
import { formatSupabaseError } from '../../lib/queries';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

interface FarmerRow {
  id: string;
  full_name: string;
  phone: string;
  villages: { name_en: string; name_hi: string } | null;
}

export function FarmersPage() {
  const { lang } = useI18n();
  const [search, setSearch] = useState('');
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const farmersQuery = useQuery({
    queryKey: ['farmers-admin-list'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase
        .from('farmers')
        .select('id, full_name, phone, villages(name_en, name_hi)')
        .order('full_name');
      if (error) throw error;
      return (data ?? []) as unknown as FarmerRow[];
    },
  });

  const handleResetPin = async (farmer: FarmerRow) => {
    if (!supabase) return;
    const newPin = (pinDrafts[farmer.id] ?? '').trim();
    if (!/^\d{6}$/.test(newPin)) {
      setErrorMsg(lang === 'hi' ? '6-अंकों का पिन डालें।' : 'Enter a 6-digit PIN.');
      return;
    }
    setBusyId(farmer.id);
    setFeedback(null);
    setErrorMsg(null);
    const { data, error } = await supabase.functions.invoke('admin-reset-farmer-pin', {
      body: { phone: farmer.phone, new_pin: newPin },
    });
    if (error || data?.error) {
      setErrorMsg(data?.error ?? error?.message ?? 'Failed to set PIN.');
    } else {
      setFeedback(
        lang === 'hi'
          ? `${farmer.full_name} का पिन सेट किया गया।`
          : `PIN updated for ${farmer.full_name}.`,
      );
      setPinDrafts((prev) => ({ ...prev, [farmer.id]: '' }));
    }
    setBusyId(null);
  };

  if (farmersQuery.isLoading) {
    return <StatePanel kind="loading" title={lang === 'hi' ? 'लोड हो रहा है...' : 'Loading farmers...'} message="" />;
  }

  if (farmersQuery.error) {
    return <StatePanel kind="error" title="Error" message={formatSupabaseError(farmersQuery.error)} />;
  }

  const rows = (farmersQuery.data ?? []).filter((f) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return f.full_name.toLowerCase().includes(q) || f.phone.includes(q);
  });

  return (
    <div className="space-y-6">
      <PageHeaderBand
        title={lang === 'hi' ? 'किसान और पिन प्रबंधन' : 'Farmers & PIN Management'}
        subtitle={
          lang === 'hi'
            ? 'पहले से जुड़े या नए किसानों के लिए 6-अंकों का पिन सेट या रीसेट करें।'
            : 'Set or reset 6-digit login PINs for seeded or staff-added farmers.'
        }
        icon={<Users className="h-6 w-6" />}
      />

      {feedback ? (
        <SolidCard className="border-l-4 border-l-[#1B4D3E] py-3 text-sm font-semibold">
          {feedback}
        </SolidCard>
      ) : null}

      {errorMsg ? (
        <SolidCard className="border-l-4 border-l-red-600 py-3 text-sm font-semibold text-red-700 dark:text-red-300">
          {errorMsg}
        </SolidCard>
      ) : null}

      <SolidCard className="space-y-4">
        <Input
          placeholder={lang === 'hi' ? 'नाम या मोबाइल से खोजें...' : 'Search by name or phone...'}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div className="space-y-3">
          {rows.map((f) => (
            <div
              key={f.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] p-3.5"
            >
              <div>
                <div className="font-bold">{f.full_name}</div>
                <div className="text-xs text-[var(--text-muted)]">
                  {f.phone} · {(lang === 'hi' ? f.villages?.name_hi : f.villages?.name_en) ?? '—'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6-digit PIN"
                  value={pinDrafts[f.id] ?? ''}
                  onChange={(e) => setPinDrafts((prev) => ({ ...prev, [f.id]: e.target.value }))}
                  className="w-32"
                />
                <Button
                  size="sm"
                  disabled={busyId === f.id}
                  onClick={() => void handleResetPin(f)}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {lang === 'hi' ? 'पिन सेट करें' : 'Set / Reset PIN'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </SolidCard>
    </div>
  );
}
