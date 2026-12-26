import { useState, type FormEvent } from 'react';
import {
  CalendarCheck2,
  Languages,
  Moon,
  ShieldCheck,
  Sprout,
  Sun,
  Tractor,
  Wallet,
  Wrench,
} from 'lucide-react';
import { Button, GlassCard, Input } from '../components/ui/primitives';
import { useAuth } from '../lib/auth-context';
import { useI18n } from '../lib/i18n-context';
import { useTheme } from '../lib/theme-context';

export function SignInPage() {
  const { signInWithPassword } = useAuth();
  const { lang, setLang, t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await signInWithPassword(email.trim(), password);
    if (res.error) setError(res.error);
    setSubmitting(false);
  };

  const highlights = [
    {
      icon: CalendarCheck2,
      title: lang === 'hi' ? 'सटीक बुकिंग और कतार' : 'Fair Queue & Overlap Lock',
      desc:
        lang === 'hi'
          ? 'एक ही मशीन या ऑपरेटर की डबल बुकिंग अपने आप रुकती है।'
          : 'Stops double-booking across machines, operators, and travel buffers.',
    },
    {
      icon: Tractor,
      title: lang === 'hi' ? 'मोबाइल जॉब कार्ड' : 'Field-Ready Job Cards',
      desc:
        lang === 'hi'
          ? 'घंटे, एकड़, फोटो और किसान के हस्ताक्षर सीधे खेत से।'
          : 'Capture hour meter, acres, photos, diesel, and farmer signature on-site.',
    },
    {
      icon: Wallet,
      title: lang === 'hi' ? 'पक्का और साफ बिल' : 'Itemised Billing & Dues',
      desc:
        lang === 'hi'
          ? 'जॉब कार्ड से तुरंत बिल, बकाया और छोटे औज़ारों का हिसाब।'
          : 'Instant bills from job cards, deposit tracking, and overdue alerts.',
    },
    {
      icon: Wrench,
      title: lang === 'hi' ? 'रखरखाव और रीपर फॉलो-अप' : 'Fleet Health & Maintenance',
      desc:
        lang === 'hi'
          ? 'इंजन घंटे के हिसाब से सर्विस अलर्ट और ब्रेकडाउन सूचना।'
          : 'Engine-hour service alerts, spare parts stock, and straw reaper follow-ups.',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top utility bar */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1B4D3E] text-white shadow-sm">
            <Sprout className="h-6 w-6" />
          </div>
          <div>
            <span className="text-lg font-extrabold tracking-tight">{t('brandName')}</span>
            <p className="text-xs font-medium text-[var(--text-muted)]">{t('brandTagline')}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>
            <Languages className="h-4 w-4" />
            {lang === 'en' ? 'हिंदी' : 'English'}
          </Button>
          <Button variant="secondary" size="sm" onClick={toggleTheme}>
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            {theme === 'light' ? t('darkMode') : t('lightMode')}
          </Button>
        </div>
      </header>

      {/* Main hero + sign-in grid */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1.2fr_0.85fr] lg:gap-12">
        <section className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#1B4D3E]/10 px-3.5 py-1.5 text-xs font-bold text-[#1B4D3E] dark:bg-[#2F6B4F]/30 dark:text-[#A9DEC4]">
            <ShieldCheck className="h-4 w-4" />
            {lang === 'hi' ? '40 गाँव · ट्रैक्टर, सीड ड्रिल, हार्वेस्टर और रीपर' : '40 Villages · Tractors, Seed Drills, Harvesters & Reapers'}
          </div>

          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
            {lang === 'hi'
              ? 'कृषि मशीनरी किराए का पूरा हिसाब — बुकिंग से बिल तक।'
              : 'Farm machinery rentals, scheduled fairly and billed cleanly.'}
          </h1>

          <p className="max-w-xl text-base text-[var(--text-muted)]">
            {t('signInProductLine')}
          </p>

          <div className="grid gap-3.5 sm:grid-cols-2">
            {highlights.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-4 backdrop-blur-md"
              >
                <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[#1B4D3E]/10 text-[#1B4D3E] dark:bg-[#2F6B4F]/30 dark:text-[#A9DEC4]">
                  <item.icon className="h-5 w-5" />
                </div>
                <h2 className="text-sm font-bold">{item.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <GlassCard className="w-full space-y-5 p-7 shadow-xl">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">{t('signInButton')}</h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{t('signInSubtitle')}</p>
          </div>

          {error ? (
            <div className="rounded-xl border border-red-400 bg-red-50 dark:bg-red-950/60 p-3 text-sm text-red-800 dark:text-red-200">
              {error}
            </div>
          ) : null}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('emailLabel')}</label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@dharti-demo.com"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('passwordLabel')}</label>
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? '...' : t('signInButton')}
            </Button>
          </form>
        </GlassCard>
      </main>
    </div>
  );
}
