import { useMemo, useState, useEffect } from 'react';
import { Monitor, Wrench, CheckCircle2, User, Clock, XCircle } from 'lucide-react';
import { LABORATORIES } from '../data/mockData';
import { ToastMessage } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';

interface ReserveMachineViewProps {
  onToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

const START_TIMES = ['08:00', '09:00', '10:00', '12:00', '14:00', '15:00'];
const END_TIMES = ['09:00', '10:00', '11:00', '12:00', '13:00', '15:00', '16:00', '17:00'];

function toHours(t: string) {
  const [h, m] = t.split(':').map(Number);
  return h + (m || 0) / 60;
}

export function ReserveMachineView({ onToast }: ReserveMachineViewProps) {
  const [labId, setLabId] = useState<string>('lab-01');
  const [date, setDate] = useState<string>('2026-10-21');
  const [startTime, setStartTime] = useState<string>('09:00');
  const [endTime, setEndTime] = useState<string>('11:00');
  const [selectedMachineId, setSelectedMachineId] = useState<string | null>('m-03');
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [comprobante, setComprobante] = useState<any>(null);
  const [usedWeeklyHours, setUsedWeeklyHours] = useState(4);
  
  // Nuevo estado para las máquinas que vienen de la API
  const [machinesFromApi, setMachinesFromApi] = useState<any[]>([]);

  // Se Cargan las máquinas desde la API de Python al iniciar
  useEffect(() => {
    fetch('http://localhost:8000/api/maquinas')
      .then(res => res.json())
      .then(data => setMachinesFromApi(data))
      .catch(err => console.error("Error cargando máquinas:", err));
  }, []);

  const [zonas, setZonas] = useState<string[]>([]);

  useEffect(() => {
    fetch('http://localhost:8000/api/zonas')
      .then(res => res.json())
      .then(data => setZonas(data));
  }, []);

  const currentLab = LABORATORIES.find((l) => l.id === labId) ?? LABORATORIES[0];
  const duration = Math.max(0, toHours(endTime) - toHours(startTime));
  const invalidRange = toHours(endTime) <= toHours(startTime);

  const maxWeeklyHours = 6;

  const hasOpenShift = startTime !== '12:00';
  const exceedsTwoHours = duration > 2;
  const exceedsWeeklyLimit = !invalidRange && usedWeeklyHours + duration > maxWeeklyHours;

  // Se usan las máquinas de la API si ya cargaron
  const machines = useMemo(() => {
    return machinesFromApi;
  }, [machinesFromApi]);

  const machinesByRow = useMemo(() => {
    // Primero se filtran las máquinas que pertenecen al laboratorio seleccionado
    const machinesOfLab = machines.filter((m) => m.laboratorio_id === labId);
    
        return zonas.map((zone) => ({
        zone,
        items: machinesOfLab.filter((m) => m.zone === zone),
      }))
      .filter((group) => group.items.length > 0);
  }, [machines, labId, zonas])

  const selectedMachine = machines.find((m) => m.id === selectedMachineId) ?? null;

  const canReserve = !exceedsTwoHours && !invalidRange && selectedMachine !== null && selectedMachine.status === 'Disponible';

  // Función handleConfirm conectada a la API
  const handleConfirm = async () => {
    if (!canReserve || !selectedMachine) return;

    try {
      const response = await fetch('http://localhost:8000/api/reservar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          estudiante_id: "est-1",
          laboratorio_id: labId,
          maquina_id: selectedMachine.id,
          inicio: `${date}T${startTime}:00`,
          fin: `${date}T${endTime}:00`
        })
      });

      const data = await response.json();

      if (data.status === 'ok') {
        setComprobante(data.data);
        setReceiptOpen(true);
        onToast({
          title: 'Reserva confirmada',
          description: `${selectedMachine.code} reservada correctamente`,
          actionLabel: 'Cerrar',
          onAction: () => setReceiptOpen(false),
        });

      const horasReservadas = toHours(endTime) - toHours(startTime);
      setUsedWeeklyHours((prev) => prev + horasReservadas);

      const resMaquinas = await fetch('http://localhost:8000/api/maquinas');
      const maquinasActualizadas = await resMaquinas.json();
      setMachinesFromApi(maquinasActualizadas);

      } else {
        onToast({
          title: 'Error al reservar',
          description: data.mensaje || 'No se pudo crear la reserva',
          actionLabel: 'Cerrar',
          onAction: () => {},
        });
      }
    } catch (error) {
      console.error(error);
      onToast({
        title: 'Error de conexión',
        description: 'No se pudo conectar con el servidor de Python.',
        actionLabel: 'Cerrar',
        onAction: () => {},
      });
    }
  };

  const quotaPct = Math.round((usedWeeklyHours / maxWeeklyHours) * 100);

  return (
    <div className="space-y-6">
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

        <div className="w-full sm:w-52">
          <div className="flex items-center justify-between text-xs text-zinc-700 tabular-nums">
            <span>Cupo semanal</span>
            <span className="font-mono font-semibold">
              {usedWeeklyHours} / {maxWeeklyHours} h
            </span>
          </div>
          <div
            className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-200"
            role="progressbar"
            aria-valuenow={usedWeeklyHours}
            aria-valuemin={0}
            aria-valuemax={maxWeeklyHours}
            aria-label="Horas semanales reservadas"
          >
            <div
              style={{ width: `${quotaPct}%` }}
              className="h-full rounded-full bg-[var(--color-primary)]"
            />
          </div>
        </div>
      </div>

      {/* Single Clean Filter Row */}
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
              {LABORATORIES.map((lab) => (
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

        {exceedsTwoHours && (
          <p className="mt-2 text-sm text-rose-600">
            La reserva no puede superar las 2 horas.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3.5 text-sm">
          {hasOpenShift ? (
            <span className="inline-flex items-center gap-2 text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              Laboratorio abierto · Asistente: Sofía Méndez
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 text-rose-800">
              <XCircle className="h-4 w-4 text-rose-700" aria-hidden="true" />
              Laboratorio cerrado en esta franja
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-mono text-sm text-zinc-700 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            {invalidRange ? 'Rango inválido' : `${duration} h`}
          </span>
        </div>
      </div>

      {/* Machines Grid or Clean Closed State */}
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
              Ver horario abierto 14:00–16:00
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

          {/* Clean Bottom Action Bar */}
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

      {/* Minimal Receipt Modal */}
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