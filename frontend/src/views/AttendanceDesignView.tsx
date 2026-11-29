import { useState } from 'react';
import { LogIn, LogOut, RotateCcw, Clock, CheckCircle2 } from 'lucide-react';
import { ToastMessage } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';

interface AttendanceDesignViewProps {
  onToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

export function AttendanceDesignView({ onToast }: AttendanceDesignViewProps) {
  const [status, setStatus] = useState<'pending' | 'in-shift' | 'completed'>('pending');
  const [checkInTime, setCheckInTime] = useState<string | null>(null);
  const [checkOutTime, setCheckOutTime] = useState<string | null>(null);

  const handleCheckIn = () => {
    setStatus('in-shift');
    setCheckInTime('08:01');
    onToast({
      title: 'Entrada registrada',
      description: 'LAB-01 abierto · 08:01',
    });
  };

  const handleCheckOut = () => {
    setStatus('completed');
    setCheckOutTime('11:00');
    onToast({
      title: 'Salida registrada',
      description: 'Turno completado · 11:00',
    });
  };

  const handleReset = () => {
    setStatus('pending');
    setCheckInTime(null);
    setCheckOutTime(null);
  };

  return (
    <div className="flex flex-col items-center py-6">
      <div className="w-full max-w-[360px] rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-zinc-700">Sofía Méndez</span>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              status === 'in-shift'
                ? 'text-emerald-800'
                : status === 'completed'
                  ? 'text-zinc-700'
                  : 'text-amber-800'
            }`}
          >
            {status === 'pending' ? (
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {status === 'in-shift'
              ? 'Turno en curso'
              : status === 'completed'
                ? 'Finalizado'
                : 'Por iniciar'}
          </span>
        </div>

        <div className="mt-5 border-y border-zinc-100 py-5">
          <h1 className="text-base font-semibold text-zinc-900">LAB-01 · Ada Lovelace</h1>
          <p className="mt-1 font-mono text-2xl font-semibold tracking-tight text-zinc-900 tabular-nums">
            08:00 – 11:00
          </p>
          <div className="mt-4 flex gap-8 text-sm">
            <div>
              <span className="block text-xs text-zinc-600">Entrada</span>
              <span className="font-mono font-medium text-zinc-900">{checkInTime ?? '—:—'}</span>
            </div>
            <div>
              <span className="block text-xs text-zinc-600">Salida</span>
              <span className="font-mono font-medium text-zinc-900">
                {checkOutTime ?? '—:—'}
              </span>
            </div>
          </div>
        </div>

        {/* Objetivos táctiles amplios ≥ 56px (Ley de Fitts + Apple/Material HIG) */}
        <div className="mt-5 space-y-3">
          <Button
            disabled={status !== 'pending'}
            onClick={handleCheckIn}
            className="min-h-[56px] w-full rounded-xl text-base"
          >
            <LogIn className="h-5 w-5" aria-hidden="true" />
            Marcar entrada
          </Button>

          <Button
            variant="secondary"
            disabled={status !== 'in-shift'}
            onClick={handleCheckOut}
            className="min-h-[56px] w-full rounded-xl text-base"
          >
            <LogOut className="h-5 w-5" aria-hidden="true" />
            Marcar salida
          </Button>
        </div>

        {status !== 'pending' && (
          <Button
            variant="ghost"
            onClick={handleReset}
            className="mt-4 w-full text-xs text-zinc-600"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reiniciar vista
          </Button>
        )}
      </div>
      <p className="mt-3 text-xs text-zinc-600">Vista móvil de marcaje · Solo diseño</p>
    </div>
  );
}
