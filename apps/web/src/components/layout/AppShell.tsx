import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  CalendarClock,
  ClipboardCheck,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  ReceiptIndianRupee,
  Settings,
  Sprout,
  Sun,
  Moon,
  Languages,
  Wrench,
  Hammer,
  LogOut,
  Users,
} from 'lucide-react';
import { useAuth } from '../../lib/auth-context';
import { cn } from '../../lib/cn';
import { useI18n, type TranslationKey } from '../../lib/i18n-context';
import { useTheme } from '../../lib/theme-context';
import { Badge, Button } from '../ui/primitives';

interface NavItem {
  to: string;
  labelKey: TranslationKey;
  icon: typeof LayoutDashboard;
  roles: Array<'owner' | 'manager' | 'staff' | 'operator' | 'mechanic'>;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'navDashboard', icon: LayoutDashboard, roles: ['owner'] },
  { to: '/manager', labelKey: 'navManagerHome' as TranslationKey, icon: LayoutDashboard, roles: ['manager', 'staff'] },
  { to: '/inbox', labelKey: 'navInbox', icon: Inbox, roles: ['owner', 'manager', 'staff'] },
  { to: '/scheduler', labelKey: 'navScheduler', icon: CalendarClock, roles: ['owner', 'manager', 'staff'] },
  { to: '/job-card', labelKey: 'navJobCard', icon: ClipboardCheck, roles: ['owner', 'manager', 'staff', 'operator'] },
  { to: '/billing', labelKey: 'navBilling', icon: ReceiptIndianRupee, roles: ['owner', 'manager', 'staff'] },
  { to: '/farmers', labelKey: 'navFarmers' as TranslationKey, icon: Users, roles: ['owner', 'manager', 'staff'] },
  { to: '/tools', labelKey: 'navTools', icon: Hammer, roles: ['owner', 'manager', 'staff'] },
  { to: '/maintenance', labelKey: 'navMaintenance', icon: Wrench, roles: ['owner', 'manager', 'staff', 'mechanic'] },
  { to: '/whatsapp', labelKey: 'navWhatsApp', icon: MessageSquare, roles: ['owner', 'manager', 'staff'] },
  { to: '/staff', labelKey: 'navStaff' as TranslationKey, icon: Users, roles: ['owner'] },
  { to: '/settings', labelKey: 'navSettings', icon: Settings, roles: ['owner'] },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { lang, setLang, t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { staffProfile, user, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Glassmorphic Navigation Rail */}
      <aside className="glass-panel lg:w-72 lg:min-h-screen lg:sticky lg:top-0 z-30 flex flex-col justify-between p-4 border-b lg:border-b-0 lg:border-r">
        <div>
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--border-glass)]">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1B4D3E] text-white shadow-sm">
                <Sprout className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-base font-bold leading-tight">{t('brandName')}</h1>
                <p className="text-xs text-[var(--text-muted)]">{t('brandTagline')}</p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? '✕' : '☰'}
            </Button>
          </div>

          <nav className={cn('mt-4 space-y-1.5', mobileMenuOpen ? 'block' : 'hidden lg:block')}>
            {NAV_ITEMS.filter(
              (item) => !staffProfile || item.roles.includes(staffProfile.role),
            ).map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-[46px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors',
                      isActive
                        ? 'bg-[#1B4D3E] text-white shadow-sm dark:bg-[#2E7D63]'
                        : 'text-[var(--text-primary)] hover:bg-[#E2F5EC]/80 dark:hover:bg-[#18382C]/80',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t(item.labelKey)}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="mt-6 hidden lg:flex flex-col gap-2 pt-4 border-t border-[var(--border-glass)]">
          {staffProfile ? (
            <div className="rounded-xl border border-[var(--border-glass)] px-3 py-2 text-xs">
              <div className="font-semibold">{staffProfile.full_name}</div>
              <div className="text-[var(--text-muted)] uppercase">{staffProfile.role}</div>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="amber">{t('whatsappSimulate')}</Badge>
            <Badge tone="mint">{t('noGstNotice')}</Badge>
          </div>
          <div className="text-[11px] font-medium text-[var(--text-muted)] px-1">
            {new Date().toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata',
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            IST
          </div>
          <div className="flex gap-2 mt-2">
            <Button
              variant="secondary"
              size="sm"
              className="flex-1"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
            >
              <Languages className="h-4 w-4" />
              {lang === 'en' ? 'हिंदी' : 'English'}
            </Button>
            <Button variant="secondary" size="sm" className="flex-1" onClick={toggleTheme}>
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              {theme === 'light' ? t('darkMode') : t('lightMode')}
            </Button>
          </div>
          {user ? (
            <Button variant="ghost" size="sm" onClick={() => void signOut()}>
              <LogOut className="h-4 w-4" />
              {t('signOutButton')}
            </Button>
          ) : null}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6 lg:hidden">
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="amber">{t('whatsappSimulate')}</Badge>
            <Badge tone="mint">{t('noGstNotice')}</Badge>
          </div>
          <div className="text-[11px] font-medium text-[var(--text-muted)] px-1">
            {new Date().toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata',
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            IST
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>
              <Languages className="h-4 w-4" />
              {lang === 'en' ? 'हिंदी' : 'EN'}
            </Button>
            <Button variant="secondary" size="sm" onClick={toggleTheme}>
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>
            {user ? (
              <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                <LogOut className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}
