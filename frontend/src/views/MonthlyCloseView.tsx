import { useEffect, useMemo, useState } from 'react';
import { Lock, Download, AlertTriangle } from 'lucide-react';
import { apiCierre, PreviewCierre, PagoCierre } from '../services/api';
import { ToastMessage } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { Modal } from '../components/ui/Modal';

interface MonthlyCloseViewProps {
  onToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

function formatCRC(value: number) {
  return `₡${value.toLocaleString('es-CR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function MonthlyCloseView({ onToast }: MonthlyCloseViewProps) {
  const [period, setPeriod] = useState<string>('');
  const [periodLabel, setPeriodLabel] = useState<string>('Cargando…');
  const [yaCerrado, setYaCerrado] = useState(false);
  const [preview, setPreview] = useState<PreviewCierre | null>(null);
  const [advertencias, setAdvertencias] = useState<string[]>([]);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Se carga el período que se va a cerrar
  useEffect(() => {
    (async () => {
      try {
        const p = await apiCierre.periodo();
        setPeriod(p.mes);
        setYaCerrado(p.ya_cerrado);
        const [anio, mesNum] = p.mes.split('-');
        const meses = [
          'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
          'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
        ];
        setPeriodLabel(`${meses[Number(mesNum) - 1]} ${anio}`);
      } catch (e) {
        setErrorMsg((e as Error).message);
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  // Se carga la preview, para el cálculo sin guardar
  useEffect(() => {
    if (!period || yaCerrado) return;
    (async () => {
      try {
        const p = await apiCierre.preview();
        setPreview(p);
      } catch (e) {
        setErrorMsg((e as Error).message);
      }
    })();
  }, [period, yaCerrado]);

  const rows: PagoCierre[] = preview?.pagos ?? [];

  const totals = useMemo(() => {
    const pagos = preview?.pagos ?? [];
    const paid = pagos.reduce((acc, p) => acc + Number(p.horasPagadas), 0);
    const unpaid = pagos.reduce((acc, p) => acc + Number(p.horasSinPaga), 0);
    const amount = pagos.reduce((acc, p) => acc + Number(p.monto), 0);
    return { paid, unpaid, amount };
  }, [preview]);

  const handleExecuteClose = async () => {
    setConfirmModalOpen(false);
    try {
      const res = await apiCierre.ejecutar();
      setAdvertencias(res.advertencias ?? []);
      setYaCerrado(true);
      onToast({
        title: `Cierre de ${periodLabel} completado`,
        description: `CSV generado: ${res.archivo.nombre}`,
      });
    } catch (e) {
      onToast({ title: 'Error al cerrar', description: (e as Error).message });
    }
  };

  const handleDownloadCsv = () => {
    if (!period) return;
    window.open(apiCierre.descargarCsv(period), '_blank');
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
          <span className="inline-flex min-h-[44px] items-center rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-900">
            {periodLabel} {yaCerrado ? '· Cerrado' : '· Abierto'}
          </span>

          <Button disabled={yaCerrado || !period || cargando} onClick={() => setConfirmModalOpen(true)}>
            <Lock className="h-4 w-4" aria-hidden="true" />
            {yaCerrado ? 'Mes cerrado' : 'Cerrar mes'}
          </Button>
        </div>
      </div>

      {cargando && <p className="text-sm text-zinc-600">Cargando cierre…</p>}
      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {!cargando && (
        <>
          {yaCerrado ? (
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
                <strong>Cierre definitivo de {periodLabel}.</strong> No modificable. La entrega a Planilla y la notificación a Soporte se solicitan mediante los adaptadores de demostración.
              </span>
            </Alert>
          ) : (
            <Alert variant="warning">
              <span>
                {totals.unpaid > 0 ? (
                  <>
                    Se detectaron <strong>{totals.unpaid.toFixed(2)} h sin paga</strong> por tope
                    semanal. El cierre puede continuar y se notificará a Soporte.
                  </>
                ) : (
                  <>No se detectaron horas sin paga. El cierre puede ejecutarse.</>
                )}
              </span>
            </Alert>
          )}

          {preview?.incidencias?.map((incidencia, i) => (
            <Alert key={i} variant="warning">{incidencia.asistente_id}: {incidencia.motivo}. No se paga esa marca.</Alert>
          ))}
          {advertencias.map((advertencia, i) => (
            <Alert key={i} variant="warning">{advertencia}</Alert>
          ))}

          {/* Tabla escritorio */}
          <div className="hidden overflow-hidden rounded-xl border border-zinc-200 bg-white md:block">
            <div className="max-h-[460px] overflow-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-zinc-200 bg-white text-xs font-semibold text-zinc-600">
                  <tr>
                    <th className="px-5 py-3.5">Asistente</th>
                    <th className="px-3 py-3.5 text-right">Pagadas</th>
                    <th className="px-3 py-3.5 text-right">Sin paga</th>
                    <th className="px-4 py-3.5 text-right">Monto</th>
                    <th className="px-5 py-3.5">Observación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-sm text-zinc-600">
                        No hay pagos calculados para este período.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={row.asistente_id} className="hover:bg-zinc-50/70">
                        <td className="px-5 py-3.5">
                          <span className="font-medium text-zinc-900">{row.asistente_id}</span>
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono font-medium text-zinc-900 tabular-nums">
                          {row.horasPagadas} h
                        </td>
                        <td
                          className={`px-3 py-3.5 text-right font-mono tabular-nums ${
                            Number(row.horasSinPaga) > 0
                              ? 'font-semibold text-amber-800'
                              : 'text-zinc-500'
                          }`}
                        >
                          {Number(row.horasSinPaga) > 0 ? `${row.horasSinPaga} h` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-zinc-900 tabular-nums">
                          {formatCRC(Number(row.monto))}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-zinc-600">
                          {Number(row.horasSinPaga) > 0 ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              Horas sin paga por tope semanal
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tarjetas móvil */}
          <div className="space-y-3 md:hidden">
            {rows.length === 0 ? (
              <p className="rounded-xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
                No hay pagos calculados para este período.
              </p>
            ) : (
              rows.map((row) => (
                <article
                  key={row.asistente_id}
                  className="rounded-xl border border-zinc-200 bg-white p-4 text-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-zinc-900">{row.asistente_id}</h2>
                    <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                      {formatCRC(Number(row.monto))}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-3 text-xs">
                    <div>
                      <span className="block text-zinc-600">Pagadas</span>
                      <span className="font-mono font-medium text-zinc-900">
                        {row.horasPagadas} h
                      </span>
                    </div>
                    <div>
                      <span className="block text-zinc-600">Sin paga</span>
                      <span
                        className={`font-mono font-medium ${
                          Number(row.horasSinPaga) > 0 ? 'text-amber-800' : 'text-zinc-600'
                        }`}
                      >
                        {Number(row.horasSinPaga) > 0 ? `${row.horasSinPaga} h` : '—'}
                      </span>
                    </div>
                  </div>
                  {Number(row.horasSinPaga) > 0 && (
                    <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Horas sin paga por tope semanal
                    </p>
                  )}
                </article>
              ))
            )}
          </div>
        </>
      )}

      {/* Modal de confirmación */}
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