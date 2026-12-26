import { useState, type FormEvent } from 'react';
import { Sprout } from 'lucide-react';
import { Button, GlassCard, Input } from '../components/ui/primitives';
import { useAuth } from '../lib/auth-context';
import { useI18n } from '../lib/i18n-context';

export function SignInPage() {
  const { signInWithPassword } = useAuth();
  const { t } = useI18n();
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
    <div className="min-h-screen flex items-center justify-center p-4">
      <GlassCard className="w-full max-w-md space-y-5 p-6 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#1B4D3E] text-white">
            <Sprout className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold">{t('brandName')}</h1>
            <p className="text-xs text-[var(--text-muted)]">{t('signInTitle')}</p>
          </div>
        </div>

        <p className="text-sm text-[var(--text-muted)]">{t('signInSubtitle')}</p>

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
              placeholder="owner@dharti.local"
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
