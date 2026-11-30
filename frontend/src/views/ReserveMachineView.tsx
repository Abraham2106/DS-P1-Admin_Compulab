import { useCallback, useEffect, useMemo, useState } from 'react';
import { Monitor, Wrench, CheckCircle2, User, Clock, XCircle } from 'lucide-react';
import { Laboratorio } from '../services/api';
import { ToastMessage } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import {
  apiReservas,
  MaquinaAPI,
  ComprobanteReserva,
  ReservaActivaAPI,
} from '../services/api';

interface ReserveMachineViewProps {
  onToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

const START_TIMES = ['08:00', '09:00', '10:00', '12:00', '14:00', '15:00'];
const END_TIMES = ['09:00', '10:00', '11:00', '12:00', '13:00', '15:00', '16:00', '17:00'];

function toHours(t: string) {
  const [h, m] = t.split(':').map(Number);
  return h + (m || 0) / 60;
}

function hoyISO(): string {
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = String(hoy.getMonth() + 1).padStart(2, '0');
  const d = String(hoy.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ReserveMachineView({ onToast }: ReserveMachineViewProps) {
  const [labId, setLabId] = useState<string>('lab-01');
  const [date, setDate] = useState<string>(() => hoyISO());
  const [startTime, setStartTime] = useState<string>('09:00');
  const [endTime, setEndTime] = useState<string>('11:00');
  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [comprobante, setComprobante] = useState<ComprobanteReserva | null>(null);
  const [usedWeeklyHours, setUsedWeeklyHours] = useState(0);
  const [tieneReservaActiva, setTieneReservaActiva] = useState(false);

  const [machinesFromApi, setMachinesFromApi] = useState<MaquinaAPI[]>([]);
  const [zonas, setZonas] = useState<string[]>([]);
  const [labs, setLabs] = useState<Laboratorio[]>([]);
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reservaActiva, setReservaActiva] = useState<ReservaActivaAPI | null>(null);

  // Se cargan las máquinas y zonas al montar
  useEffect(() => {
    (async () => {
      try {
        const [zon, labsData] = await Promise.all([
          apiReservas.zonas(),
          apiReservas.laboratorios(),
        ]);
        setZonas(zon);
        setLabs(labsData);
        if (labsData.length) setLabId(labsData[0].id);
      } catch (e) {
        setErrorMsg((e as Error).message);
      }
    })();
  }, []);

  // Se consulta si hay turno de asistente en la franja elegida
  useEffect(() => {
    setAbierto(null);
    setSelectedMachineId(null);
    setMachinesFromApi([]);
    if (!labId || !date || !startTime || !endTime || toHours(endTime) <= toHours(startTime) || toHours(endTime) - toHours(startTime) > 2) return;
    let vigente = true;
    (async () => {
      try {
        const inicio = `${date}T${startTime}:00`;
        const fin = `${date}T${endTime}:00`;
        const [{ abierto: abiertoReal }, maquinas] = await Promise.all([
          apiReservas.hayTurnoEnFranja(labId, inicio, fin),
          apiReservas.maquinas(inicio, fin),
        ]);
        if (vigente) {
          setAbierto(abiertoReal);
          setMachinesFromApi(maquinas);
        }
      } catch {
        if (vigente) setAbierto(null);
      }
    })();
    return () => { vigente = false; };
  }, [labId, date, startTime, endTime]);

  // Se consultan las reservas activas y horas semanales del estudiante
  const recargarResumenSemana = useCallback(async () => {
  try {
    const resumen = await apiReservas.resumenSemana('est-1', date);
    setUsedWeeklyHours(resumen.horas_usadas);
    setTieneReservaActiva(resumen.activas.length > 0);
    setReservaActiva(resumen.activas[0] ?? null);   // ← nuevo
  } catch {
   
  }
}, [date]);

  useEffect(() => {
    recargarResumenSemana();
  }, [recargarResumenSemana]);

  const currentLab = labs.find((l) => l.id === labId) ?? { id: '', code: '', name: '', campus: '' };
  const duration = Math.max(0, toHours(endTime) - toHours(startTime));
  const invalidRange = toHours(endTime) <= toHours(startTime);

  const maxWeeklyHours = 6;

  const hasOpenShift = abierto === true;
  const exceedsTwoHours = duration > 2;
  const exceedsWeeklyLimit = !invalidRange && usedWeeklyHours + duration > maxWeeklyHours;

  const machinesByRow = useMemo(() => {
    const machinesOfLab = machinesFromApi.filter((m) => m.laboratorio_id === labId);
    return zonas
      .map((zone) => ({
        zone,
        items: machinesOfLab.filter((m) => m.zone === zone),
      }))
      .filter((group) => group.items.length > 0);
  }, [machinesFromApi, labId, zonas]);

  const selectedMachine = machinesFromApi.find((m) => m.id === selectedMachineId) ?? null;

  const canReserve =
    !exceedsTwoHours &&
    !invalidRange &&
    !exceedsWeeklyLimit &&
    !tieneReservaActiva &&
    hasOpenShift &&
    selectedMachine !== null &&
    selectedMachine.status === 'Disponible';

  const handleConfirm = async () => {
    if (!canReserve || !selectedMachine) return;

    try {
      const data = await apiReservas.reservar({
        estudiante_id: 'est-1',
        laboratorio_id: labId,
        maquina_id: selectedMachine.id,
        inicio: `${date}T${startTime}:00`,
        fin: `${date}T${endTime}:00`,
      });

      setComprobante(data);
      setReceiptOpen(true);
      onToast({
        title: 'Reserva confirmada',
        description: `${selectedMachine.code} reservada correctamente`,
        actionLabel: 'Cerrar',
        onAction: () => setReceiptOpen(false),
      });

      const maquinasActualizadas = await apiReservas.maquinas(`${date}T${startTime}:00`, `${date}T${endTime}:00`);
      setMachinesFromApi(maquinasActualizadas);
      await recargarResumenSemana();
    } catch (e) {
      const msg = (e as Error).message;
      onToast({
        title: 'Error al reservar',
        description: msg,
        actionLabel: 'Cerrar',
        onAction: () => {},
      });
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Reservar máquina
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Máximo 2 horas por reserva · Límite semanal de 6 horas
          </p>
        </div>

        <p className="font-mono text-sm font-medium text-zinc-700 tabular-nums">
          {usedWeeklyHours.toFixed(1)} / {maxWeeklyHours} h esta semana
        </p>
      </div>

      {/* Filtros */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-12">
          <div className="col-span-2 sm:col-span-5">
            <label htmlFor="res-lab" className="mb-1.5 block text-xs font-medium text-zinc-700">
              Laboratorio
            </label>
            <select
              id="res-lab"
              value={labId}
              onChange={(e) => setLabId(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-900"
            >
              {labs.map((lab) => (
                <option key={lab.id} value={lab.id}>
                  {lab.code} · {lab.name}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-2 sm:col-span-3">
            <label htmlFor="res-date" className="mb-1.5 block text-xs font-medium text-zinc-700">
              Fecha
            </label>
            <input
              id="res-date"
              type="date"
              value={date}
              min={hoyISO()}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-900"
            />
          </div>

          <div className="col-span-1 sm:col-span-2">
            <label htmlFor="res-start" className="mb-1.5 block text-xs font-medium text-zinc-700">
              Inicio
            </label>
            <select
              id="res-start"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm text-zinc-900"
            >
              {START_TIMES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-1 sm:col-span-2">
            <label htmlFor="res-end" className="mb-1.5 block text-xs font-medium text-zinc-700">
              Fin
            </label>
            <select
              id="res-end"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm text-zinc-900"
            >
              {END_TIMES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {invalidRange && (
          <p className="mt-2 text-sm text-rose-600">
            La hora de fin debe ser posterior a la de inicio.
          </p>
        )}
        {exceedsTwoHours && (
          <p className="mt-2 text-sm text-rose-600">La reserva no puede superar las 2 horas.</p>
        )}
        {exceedsWeeklyLimit && (
          <p className="mt-2 text-sm text-rose-600">
            Supera el límite de 6 horas semanales ({usedWeeklyHours.toFixed(1)} h usadas).
          </p>
        )}
        {tieneReservaActiva && (
          <p className="mt-2 text-sm text-rose-600">
            Ya tienes una reserva activa
            {reservaActiva
              ? `: ${reservaActiva.maquina_id} de ${reservaActiva.inicio} a ${reservaActiva.fin}`
              : ''}
            . Solo puedes tener una reserva activa a la vez.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3.5 text-sm">
          {abierto === null ? (
            <span className="inline-flex items-center gap-2 text-zinc-600">
              <Clock className="h-4 w-4 text-zinc-500" aria-hidden="true" />
              Consultando disponibilidad del laboratorio…
            </span>
          ) : hasOpenShift ? (
            <span className="inline-flex items-center gap-2 text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              Laboratorio abierto (hay turno de asistente en esta franja)
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 text-rose-800">
              <XCircle className="h-4 w-4 text-rose-700" aria-hidden="true" />
              Laboratorio cerrado: no hay turno de asistente en esta franja
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-mono text-sm text-zinc-700 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            {invalidRange ? 'Rango inválido' : `${duration} h`}
          </span>
        </div>
      </div>

      {/* Máquinas o estado cerrado */}
      {!hasOpenShift ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
          <p className="text-base font-semibold text-zinc-900">
            El laboratorio estará cerrado en esta franja
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-600">
            No hay un asistente asignado de {startTime} a {endTime}. Elija una franja con turno
            activo para ver las máquinas disponibles.
          </p>
          <div className="mt-5">
            <Button
              variant="secondary"
              onClick={() => {
                setStartTime('14:00');
                setEndTime('16:00');
              }}
            >
              Ver horario 14:00–16:00
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="space-y-5">
            {machinesByRow.map((group) => (
              <section key={group.zone} aria-label={group.zone}>
                <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-600">
                  {group.zone}
                </h2>
                <div
                  role="radiogroup"
                  aria-label={`Máquinas de ${group.zone}`}
                  className="grid grid-cols-2 gap-3 sm:grid-cols-4"
                >
                  {group.items.map((machine) => {
                    const isAvailable = machine.status === 'Disponible';
                    const isSelected = selectedMachineId === machine.id && isAvailable;
                    const isOut = machine.status === 'Fuera de servicio';

                    return (
                      <button
                        key={machine.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={!isAvailable}
                        onClick={() => setSelectedMachineId(machine.id)}
                        className={`flex min-h-[88px] flex-col justify-between rounded-xl border p-4 text-left transition ${
                          isSelected
                            ? 'border-[var(--color-primary)] bg-white ring-2 ring-[var(--color-primary)]/20'
                            : isAvailable
                              ? 'border-zinc-200 bg-white hover:border-zinc-400'
                              : 'cursor-not-allowed border-zinc-200/70 bg-zinc-50 opacity-70'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-sm font-semibold text-zinc-900">
                            {machine.code}
                          </span>
                          {isSelected ? (
                            <CheckCircle2
                              className="h-4 w-4 text-[var(--color-primary)]"
                              aria-hidden="true"
                            />
                          ) : (
                            <Monitor className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                          )}
                        </div>

                        <div className="mt-3 flex items-center gap-1.5 text-xs font-medium">
                          {isAvailable ? (
                            <>
                              <CheckCircle2
                                className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                                aria-hidden="true"
                              />
                              <span className="text-emerald-800">Disponible</span>
                            </>
                          ) : isOut ? (
                            <>
                              <Wrench
                                className="h-3.5 w-3.5 shrink-0 text-rose-700"
                                aria-hidden="true"
                              />
                              <span className="text-rose-800">Fuera de servicio</span>
                            </>
                          ) : (
                            <>
                              <User
                                className="h-3.5 w-3.5 shrink-0 text-zinc-600"
                                aria-hidden="true"
                              />
                              <span className="text-zinc-600">Ocupada</span>
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          {/* Barra inferior */}
          <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-zinc-200 bg-white px-5 py-4 sm:flex-row sm:items-center">
            <div className="text-sm text-zinc-700">
              {selectedMachine && selectedMachine.status === 'Disponible' ? (
                <>
                  <span className="font-mono font-semibold text-zinc-900">
                    {selectedMachine.code}
                  </span>{' '}
                  · {currentLab.code} · {date} ·{' '}
                  <span className="font-mono">
                    {startTime}–{endTime}
                  </span>
                </>
              ) : (
                'Seleccione una máquina disponible para continuar'
              )}
            </div>
            <Button disabled={!canReserve} onClick={handleConfirm} className="w-full sm:w-auto">
              Confirmar reserva
            </Button>
          </div>
        </div>
      )}

      {/* Comprobante */}
      <Modal
        open={receiptOpen && Boolean(comprobante)}
        title="Reserva confirmada"
        subtitle={comprobante ? `Estación ${comprobante.maquina}` : undefined}
        onClose={() => setReceiptOpen(false)}
      >
        {comprobante && (
          <>
            <dl className="divide-y divide-zinc-100 text-sm">
              <div className="flex justify-between py-2.5">
                <dt className="text-zinc-600">Comprobante</dt>
                <dd className="font-mono font-semibold text-zinc-900">
                  RES-{comprobante.idReserva.substring(0, 8).toUpperCase()}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-zinc-600">Máquina</dt>
                <dd className="font-medium text-zinc-900">{comprobante.maquina}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-zinc-600">Inicio</dt>
                <dd className="font-mono text-zinc-900">{comprobante.inicio}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-zinc-600">Fin</dt>
                <dd className="font-mono text-zinc-900">{comprobante.fin}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-zinc-600">Estado</dt>
                <dd className="font-medium text-emerald-700">{comprobante.mensaje}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-zinc-600">
              Si no ocupa la estación en los primeros 15 minutos, la reserva se liberará.
            </p>
            <div className="mt-5 flex justify-end">
              <Button onClick={() => setReceiptOpen(false)} className="w-full sm:w-auto">
                Listo
              </Button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}