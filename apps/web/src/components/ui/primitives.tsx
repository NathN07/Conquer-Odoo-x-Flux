import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'amber' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  type = 'button',
  ...props
}: ButtonProps) {
  const variants = {
    primary: 'bg-[#1B4D3E] text-white hover:bg-[#143B2F] dark:bg-[#2E7D63] dark:hover:bg-[#3A9979]',
    secondary:
      'solid-panel text-[var(--text-primary)] hover:bg-[#E2F5EC] dark:hover:bg-[#18382C]',
    amber: 'bg-[#D97706] text-white hover:bg-[#B45309]',
    ghost: 'hover:bg-[#E2F5EC]/70 dark:hover:bg-[#18382C]/70 text-[var(--text-primary)]',
    danger: 'bg-red-700 text-white hover:bg-red-800',
  };
  const sizes = {
    sm: 'min-h-[38px] px-3 py-1.5 text-sm',
    md: 'min-h-[44px] px-4 py-2 text-sm font-medium',
    lg: 'min-h-[52px] px-5 py-3 text-base font-semibold',
  };

  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4D3E] disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}

export function GlassCard({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div className={cn('glass-panel rounded-2xl p-5 shadow-sm', className)} {...props}>
      {children}
    </div>
  );
}

export function SolidCard({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div className={cn('solid-panel rounded-2xl p-5 shadow-sm', className)} {...props}>
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = 'mint',
  className,
}: {
  children: ReactNode;
  tone?: 'mint' | 'amber' | 'red' | 'slate';
  className?: string;
}) {
  const tones = {
    mint: 'bg-[#E2F5EC] text-[#143B2F] border-[#9AD8BC] dark:bg-[#183D30] dark:text-[#C3E8D7] dark:border-[#2E7D63]',
    amber:
      'bg-[#FEF3C7] text-[#78350F] border-[#F59E0B] dark:bg-[#452408] dark:text-[#FDE68A] dark:border-[#D97706]',
    red: 'bg-red-100 text-red-900 border-red-300 dark:bg-red-950 dark:text-red-200 dark:border-red-700',
    slate:
      'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#1B4D3E] focus:outline-none',
        className,
      )}
      {...props}
    />
  );
}

export function StatePanel({
  kind,
  title,
  message,
  action,
}: {
  kind: 'loading' | 'empty' | 'error';
  title: string;
  message: string;
  action?: ReactNode;
}) {
  const tone = kind === 'error' ? 'red' : kind === 'loading' ? 'mint' : 'amber';
  return (
    <SolidCard className="flex flex-col items-start gap-3">
      <Badge tone={tone}>{kind.toUpperCase()}</Badge>
      <div>
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-[var(--text-muted)]">{message}</p>
      </div>
      {action}
    </SolidCard>
  );
}

export function PageHeaderBand({
  title,
  subtitle,
  icon,
  right,
}: {
  title: string;
  subtitle: string;
  icon?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="rounded-3xl bg-gradient-to-br from-[#0A241B] via-[#1B4D3E] to-[#246450] p-6 sm:p-7 text-white shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
            {icon}
            {title}
          </h2>
          <p className="text-sm text-[#C3E8D7] max-w-2xl">{subtitle}</p>
        </div>
        {right ? <div className="flex flex-wrap items-center gap-2">{right}</div> : null}
      </div>
    </div>
  );
}

export function PageHero({
  title,
  subtitle,
  badge,
  actions,
}: {
  title: string;
  subtitle: string;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="rounded-3xl bg-gradient-to-br from-[#0A241B] via-[#1B4D3E] to-[#246450] p-6 sm:p-7 text-white shadow-lg">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{title}</h2>
          <p className="text-sm text-[#C3E8D7] max-w-2xl">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {badge}
          {actions}
        </div>
      </div>
    </div>
  );
}

export function StatGlassCard({
  label,
  value,
  sublabel,
  icon,
  tone = 'mint',
}: {
  label: string;
  value: ReactNode;
  sublabel?: string;
  icon: ReactNode;
  tone?: 'mint' | 'amber' | 'red';
}) {
  const iconBg =
    tone === 'red'
      ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
      : tone === 'amber'
        ? 'bg-[#FEF3C7] text-[#D97706] dark:bg-[#452408] dark:text-[#FBBF24]'
        : 'bg-[#E2F5EC] text-[#1B4D3E] dark:bg-[#18382C] dark:text-[#4BB08E]';

  return (
    <GlassCard className="flex items-start justify-between gap-3">
      <div>
        <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">{label}</div>
        <div className="mt-2 text-2xl font-extrabold">{value}</div>
        {sublabel ? <div className="mt-1 text-xs text-[var(--text-muted)]">{sublabel}</div> : null}
      </div>
      <div className={`rounded-xl p-2.5 shrink-0 ${iconBg}`}>{icon}</div>
    </GlassCard>
  );
}
