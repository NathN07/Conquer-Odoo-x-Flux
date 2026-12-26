import { DEFAULT_OWNER_SETTINGS, SERVICE_CATALOG, formatInrFromPaise } from '@dharti/shared';
import { AlertTriangle, CheckCircle2, Database, ShieldCheck } from 'lucide-react';
import { Badge, GlassCard, SolidCard, StatePanel } from '../components/ui/primitives';
import { useI18n } from '../lib/i18n-context';
import { isSupabaseConfigured } from '../lib/supabase';

export function OverviewPage({ sectionTitle }: { sectionTitle?: string }) {
  const { lang, t } = useI18n();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {sectionTitle ?? t('phase1Title')}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)] max-w-2xl">
            {t('phase1Subtitle')}
          </p>
        </div>
        <Badge tone="mint">
          <ShieldCheck className="h-3.5 w-3.5" />
          RLS + GiST Overlap Guard
        </Badge>
      </div>

      {!isSupabaseConfigured ? (
        <GlassCard className="border-amber-500/40">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-base">{t('supabaseMissingTitle')}</h3>
              <p className="mt-1 text-sm text-[var(--text-muted)]">{t('supabaseMissingBody')}</p>
            </div>
          </div>
        </GlassCard>
      ) : (
        <StatePanel
          kind="empty"
          title="Supabase Connected — Live Modules Next"
          message="Phase 1 database foundation is active. Phase 2 will wire the live Request Inbox, Scheduler, and End-to-End Web Demo."
        />
      )}

      {/* Official Rate Card from problem.pdf + owner-editable defaults */}
      <SolidCard>
        <div className="flex items-center justify-between gap-2 mb-4">
          <h3 className="text-base font-semibold flex items-center gap-2">
            <Database className="h-4 w-4 text-[#1B4D3E]" />
            Canonical Machinery Rates (0% GST · Stored in Integer Paise)
          </h3>
          <Badge tone="mint">problem.pdf + Owner Defaults</Badge>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(SERVICE_CATALOG).map(([key, spec]) => (
            <div
              key={key}
              className="rounded-xl border border-[var(--border-solid)] p-3.5 flex flex-col justify-between"
            >
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {lang === 'hi' ? spec.labelHi : spec.labelEn}
              </span>
              <div className="mt-2 text-lg font-bold">
                {formatInrFromPaise(spec.ratePaise)}{' '}
                <span className="text-xs font-normal text-[var(--text-muted)]">
                  / {spec.unit === 'per_hour' ? 'hr' : 'acre'}
                </span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-xs text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#1B4D3E]" />
            Small Tools: {formatInrFromPaise(DEFAULT_OWNER_SETTINGS.smallToolRatePaisePerDay)}/day ·
            Deposit {formatInrFromPaise(DEFAULT_OWNER_SETTINGS.smallToolDepositPaise)}
          </span>
          <span>·</span>
          <span>
            Default Bigha Factor: {DEFAULT_OWNER_SETTINGS.defaultBighaToAcreFactor} acres/bigha
            (district configurable)
          </span>
        </div>
      </SolidCard>
    </div>
  );
}
