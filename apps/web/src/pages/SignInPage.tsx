import { useState, type FormEvent } from 'react';
import { Languages, Moon, Sprout, Sun } from 'lucide-react';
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

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md flex justify-end gap-2 mb-3">
        <Button variant="secondary" size="sm" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>
          <Languages className="h-4 w-4" />
          {lang === 'en' ? 'हिंदी' : 'English'}
        </Button>
        <Button variant="secondary" size="sm" onClick={toggleTheme}>
          {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          {theme === 'light' ? t('darkMode') : t('lightMode')}
        </Button>
      </div>

      <GlassCard className="w-full max-w-md space-y-5 p-7 shadow-lg">
        <div className="flex items-center gap-3.5">
          <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-[#1B4D3E] text-white shadow-sm">
            <Sprout className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">{t('brandName')}</h1>
            <p className="text-xs font-medium text-[var(--text-muted)]">{t('brandTagline')}</p>
          </div>
        </div>

        <div className="rounded-xl bg-[#E2F5EC]/80 dark:bg-[#18382C]/70 px-3.5 py-2.5 text-sm font-semibold text-[#143B2F] dark:text-[#C3E8D7]">
          {t('signInProductLine')}
        </div>

        <p className="text-xs text-[var(--text-muted)]">{t('signInSubtitle')}</p>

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
    </div>
  );
}
