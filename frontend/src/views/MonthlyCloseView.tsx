import { useMemo, useState } from 'react';
import { Lock, Download, AlertTriangle } from 'lucide-react';
import {
  AssistantSettlement,
  MONTHLY_SETTLEMENTS_OCT,
  MONTHLY_SETTLEMENTS_SEP,
} from '../data/mockData';
import { ToastMessage } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { Modal } from '../components/ui/Modal';

interface MonthlyCloseViewProps {
  onToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

type PeriodKey = '2026-10' | '2026-09' | '2026-11';

function formatCRC(value: number) {
  return `₡${value.toLocaleString('es-CR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function MonthlyCloseView({ onToast }: MonthlyCloseViewProps) {
  const [period, setPeriod] = useState<PeriodKey>('2026-10');
  const [octClosed, setOctClosed] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);

  const periodStatus: 'open' | 'closed' | 'in-progress' =
    period === '2026-09'
      ? 'closed'
      : period === '2026-11'
        ? 'in-progress'
        : octClosed
          ? 'closed'
          : 'open';

  const periodLabel =
    period === '2026-10'
      ? 'Octubre 2026'
      : period === '2026-09'
        ? 'Septiembre 2026'
        : 'Noviembre 2026';

  const rows: AssistantSettlement[] =
    period === '2026-10'
      ? MONTHLY_SETTLEMENTS_OCT
      : period === '2026-09'
        ? MONTHLY_SETTLEMENTS_SEP
        : [];


  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        paid: acc.paid + r.paidHours,
        unpaid: acc.unpaid + r.unpaidHours,
        amount: acc.amount + r.amountToPay,
      }),
      { paid: 0, unpaid: 0, amount: 0 },
    );
  }, [rows]);

  const handleExecuteClose = () => {
    setConfirmModalOpen(false);
    setOctClosed(true);
    onToast({
      title: `Cierre de ${periodLabel} completado`,
      description: 'CSV generado para Becas y enviado a Planilla.',
    });
  };

  const handleDownloadCsv = () => {
    onToast({
      title: `becas_${period}.csv descargado`,
      description: 'Archivo listo para la Oficina de Becas.',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Cierre mensual
          </h1>
          <p className="mt-1 text-sm text-zinc-600">Liquidación a partir de marcas de asistencia</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodKey)}
            aria-label="Seleccionar período mensual"
            className="min-h-[44px] rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-900"
          >
            <option value="2026-10">
              Octubre 2026 {octClosed ? '· Cerrado' : '· Abierto'}
            </option>
            <option value="2026-09">Septiembre 2026 · Cerrado</option>
            <option value="2026-11">Noviembre 2026 · En curso</option>
          </select>


          <Button disabled={periodStatus !== 'open'} onClick={() => setConfirmModalOpen(true)}>
            <Lock className="h-4 w-4" aria-hidden="true" />
            {periodStatus === 'closed' ? 'Mes cerrado' : 'Cerrar mes'}
          </Button>
        </div>
      </div>

      {periodStatus === 'in-progress' ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-16 text-center">
          <p className="text-base font-semibold text-zinc-900">Noviembre 2026 sigue en curso</p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-600">
            El cierre definitivo estará habilitado a partir del 1 de diciembre de 2026. Mientras
            tanto, puede revisar octubre o consultar septiembre.
          </p>
          <div className="mt-5">
            <Button variant="secondary" onClick={() => setPeriod('2026-10')}>
              Ir a Octubre 2026
            </Button>
          </div>
        </div>
      ) : (
        <>
          {periodStatus === 'closed' ? (
            <Alert
              variant="success"
              action={
                <Button
                  variant="secondary"
                  className="min-h-[36px] px-3 py-1.5"
                  onClick={handleDownloadCsv}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Descargar CSV Becas
                </Button>
              }
            >
              <span>
                <strong>Cierre definitivo de {periodLabel}.</strong> No modificable y entregado a
                Planilla.
              </span>
            </Alert>
          ) : (
            <Alert variant="warning">
              <span>
                Se detectó <strong>1 marca incompleta</strong> (sin salida) y{' '}
                <strong>{totals.unpaid} h sin paga</strong> por tope semanal. El cierre puede
                continuar y se notificará a Soporte.
              </span>
            </Alert>
          )}

          {/* Desktop Table: Tufte high Data-Ink Ratio, sticky header, sortable columns */}
          <div className="hidden overflow-hidden rounded-xl border border-zinc-200 bg-white md:block">
            <div className="max-h-[460px] overflow-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-zinc-200 bg-white text-xs font-semibold text-zinc-600">
                  <tr>
                    <th className="px-5 py-3.5">Asistente</th>
                    <th className="px-3 py-3.5">Cat.</th>
                    <th className="px-3 py-3.5 text-right">Trabajadas</th>
                    <th className="px-3 py-3.5 text-right">Extra</th>
                    <th className="px-3 py-3.5 text-right">Pagadas</th>
                    <th className="px-3 py-3.5 text-right">Sin paga</th>
                    <th className="px-4 py-3.5 text-right">Monto</th>
                    <th className="px-5 py-3.5">Observación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {rows.map((row) => (
                    <tr key={row.id} className="hover:bg-zinc-50/70">
                      <td className="px-5 py-3.5">
                        <span className="font-medium text-zinc-900">{row.name}</span>
                        {row.status === 'Dado de baja' && (
                          <span className="ml-2 rounded bg-zinc-100 px-1.5 py-0.5 text-xs text-zinc-600">
                            Baja
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-zinc-700">{row.category}</td>
                      <td className="px-3 py-3.5 text-right font-mono text-zinc-800 tabular-nums">
                        {row.workedHours} h
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-zinc-600 tabular-nums">
                        {row.extraHours > 0 ? `${row.extraHours} h` : '—'}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono font-medium text-zinc-900 tabular-nums">
                        {row.paidHours} h
                      </td>
                      <td
                        className={`px-3 py-3.5 text-right font-mono tabular-nums ${
                          row.unpaidHours > 0 ? 'font-semibold text-amber-800' : 'text-zinc-500'
                        }`}
                      >
                        {row.unpaidHours > 0 ? `${row.unpaidHours} h` : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-zinc-900 tabular-nums">
                        {formatCRC(row.amountToPay)}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-zinc-600">
                        {row.incidence ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {row.incidence}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Stacked Cards (adaptación responsiva de tablas — Guía de Componentes) */}
          <div className="space-y-3 md:hidden">
            {rows.map((row) => (
              <article
                key={row.id}
                className="rounded-xl border border-zinc-200 bg-white p-4 text-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-zinc-900">{row.name}</h2>
                    <p className="text-xs text-zinc-600">
                      Cat. {row.category}
                      {row.status === 'Dado de baja' ? ' · Baja' : ''}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                    {formatCRC(row.amountToPay)}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-zinc-100 pt-3 text-xs">
                  <div>
                    <span className="block text-zinc-600">Trabajadas</span>
                    <span className="font-mono font-medium text-zinc-900">{row.workedHours} h</span>
                  </div>
                  <div>
                    <span className="block text-zinc-600">Pagadas</span>
                    <span className="font-mono font-medium text-zinc-900">{row.paidHours} h</span>
                  </div>
                  <div>
                    <span className="block text-zinc-600">Sin paga</span>
                    <span
                      className={`font-mono font-medium ${
                        row.unpaidHours > 0 ? 'text-amber-800' : 'text-zinc-600'
                      }`}
                    >
                      {row.unpaidHours > 0 ? `${row.unpaidHours} h` : '—'}
                    </span>
                  </div>
                </div>
                {row.incidence && (
                  <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {row.incidence}
                  </p>
                )}
              </article>
            ))}
          </div>

        </>
      )}

      {/* Confirm Irreversible Close Modal (Heurística #5) */}
      <Modal
        open={confirmModalOpen}
        title={`¿Cerrar ${periodLabel}?`}
        subtitle="Esta acción es definitiva"
        onClose={() => setConfirmModalOpen(false)}
      >
        <p className="text-sm leading-relaxed text-zinc-700">
          Se generará el archivo CSV para la Oficina de Becas y se entregará el resultado a
          Planilla. Un mes cerrado no puede recalcularse ni modificarse.
        </p>
        <div className="mt-6 flex justify-end gap-2.5">
          <Button variant="secondary" onClick={() => setConfirmModalOpen(false)}>
            Cancelar
          </Button>
          <Button onClick={handleExecuteClose}>Confirmar cierre</Button>
        </div>
      </Modal>

    </div>
  );
}
