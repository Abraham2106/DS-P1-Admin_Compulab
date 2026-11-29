import { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';

type AlertVariant = 'info' | 'warning' | 'error' | 'success';

interface AlertProps {
  variant: AlertVariant;
  children: ReactNode;
  action?: ReactNode;
}

const STYLES: Record<AlertVariant, { wrap: string; icon: typeof Info; iconClass: string }> = {
  info: {
    wrap: 'border-zinc-200 bg-white text-zinc-800',
    icon: Info,
    iconClass: 'text-zinc-600',
  },
  warning: {
    wrap: 'border-amber-300/80 bg-amber-50 text-amber-950',
    icon: AlertTriangle,
    iconClass: 'text-amber-700',
  },
  error: {
    wrap: 'border-rose-300/80 bg-rose-50 text-rose-950',
    icon: AlertCircle,
    iconClass: 'text-rose-700',
  },
  success: {
    wrap: 'border-emerald-300/80 bg-emerald-50/70 text-emerald-950',
    icon: CheckCircle2,
    iconClass: 'text-emerald-700',
  },
};

export function Alert({ variant, children, action }: AlertProps) {
  const cfg = STYLES[variant];
  const Icon = cfg.icon;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex flex-col gap-3 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${cfg.wrap}`}
    >
      <div className="flex items-start gap-3">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconClass}`} aria-hidden="true" />
        <div className="leading-relaxed">{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
