import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  AlertCircle,
  CheckCircle2,
  Clock,
  ChevronLeft,
  ChevronRight,
  X,
  XCircle,
} from 'lucide-react';
import { DAYS_OF_WEEK, Shift } from '../data/mockData';
import { ToastMessage } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import {
  api,
  AsistenteAPI,
  Laboratorio,
  TurnoAPI,
  estaDisponible,
} from '../services/api';

interface AssignShiftViewProps {
  onToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

const HOURS = Array.from({ length: 13 }, (_, i) => i + 7);
const HOUR_HEIGHT = 48;

function formatHour(h: number) {
  return `${String(h).padStart(2, '0')}:00`;
}

// --- Helpers de fecha (sin toISOString para evitar desfase UTC en Costa Rica) ---
const HOY = new Date();

function lunesDeEstaSemana(base: Date): Date {
  const l = new Date(base);
  l.setHours(0, 0, 0, 0);
  l.setDate(base.getDate() - ((base.getDay() + 6) % 7));
  return l;
}

function fechaDeCelda(dayIndex: number, base: Date = HOY): Date {
  const lunes = lunesDeEstaSemana(base);
  const d = new Date(lunes);
  d.setDate(lunes.getDate() + dayIndex);
  return d;
}

function esFechaPasada(dayIndex: number, startHour: number, base: Date = HOY): boolean {
  const fecha = fechaDeCelda(dayIndex, base);
  fecha.setHours(startHour, 0, 0, 0);
  return fecha.getTime() <= HOY.getTime();
}

function formatoISO(fecha: Date): string {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function turnoToShift(t: TurnoAPI): Shift {
  const f = new Date(t.fecha + 'T00:00:00');
  const dayIndex = (f.getDay() + 6) % 7;
  const asignado = Boolean(t.asistente_id);
  return {
    id: t.id,
    labId: t.laboratorio_id,
    dayIndex,
    dateLabel: String(f.getDate()),
    startHour: Number(t.hora_inicio.split(':')[0]),
    endHour: Number(t.hora_fin.split(':')[0]),
    assistantId: t.asistente_id,
    assistantName: asignado ? t.asistente_nombre : null,
    status: asignado ? 'Asignado' : 'Sin cubrir',
    acceptedOutsideAvailability: t.aceptado_fuera_de_disponibilidad,
  };
}

export function AssignShiftView({ onToast }: AssignShiftViewProps) {
  const [labs, setLabs] = useState<Laboratorio[]>([]);
  const [assistants, setAssistants] = useState<AsistenteAPI[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [selectedLabId, setSelectedLabId] = useState<string>('');
  const [semanaBase, setSemanaBase] = useState<Date>(() => lunesDeEstaSemana(HOY));

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [targetShiftId, setTargetShiftId] = useState<string | null>(null);
  const [dayIndex, setDayIndex] = useState<number>(2);
  const [startHour, setStartHour] = useState<number>(8);
  const [endHour, setEndHour] = useState<number>(11);
  const [selectedAssistantId, setSelectedAssistantId] = useState<string>('');
  const [acceptedOutsideAvailability, setAcceptedOutsideAvailability] = useState(false);

  // Cargar laboratorios al montar
  useEffect(() => {
    (async () => {
      try {
        const data = await api.laboratorios();
        setLabs(data);
        if (data.length) setSelectedLabId(data[0].id);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Cargar asistentes y turnos al cambiar de laboratorio o de semana
  useEffect(() => {
    if (!selectedLabId) return;
    (async () => {
      try {
        const desde = formatoISO(fechaDeCelda(0, semanaBase));
        const hasta = formatoISO(fechaDeCelda(6, semanaBase));
        const [asis, turnos] = await Promise.all([
          api.asistentes(selectedLabId),
          api.turnos(selectedLabId, desde, hasta),
        ]);
        setAssistants(asis);
        setShifts(turnos.map(turnoToShift));
        const firstActive = asis.find((a) => a.status === 'Activo');
        if (firstActive) setSelectedAssistantId(firstActive.id);
        else if (asis.length) setSelectedAssistantId(asis[0].id);
        else setSelectedAssistantId('');
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [selectedLabId, semanaBase]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const currentLab = labs.find((l) => l.id === selectedLabId) ?? labs[0];
  const labShifts = useMemo(
    () => shifts.filter((s) => s.labId === selectedLabId),
    [shifts, selectedLabId],
  );

  const uncoveredShifts = labShifts.filter((s) => s.status !== 'Asignado');
  const eligibleAssistants = assistants;

  const duration = endHour - startHour;
  const invalidRange = duration <= 0;

  const overlappingLabShift = useMemo(() => {
    if (invalidRange) return null;
    return (
      labShifts.find(
        (s) =>
          s.id !== targetShiftId &&
          s.dayIndex === dayIndex &&
          s.startHour < endHour &&
          s.endHour > startHour,
      ) ?? null
    );
  }, [labShifts, targetShiftId, dayIndex, startHour, endHour, invalidRange]);

  const selectedAssistant =
    eligibleAssistants.find((a) => a.id === selectedAssistantId) ?? eligibleAssistants[0];

  const availableForSlot = selectedAssistant
    ? estaDisponible(selectedAssistant.disponibilidad, dayIndex, startHour, endHour)
    : false;

  const hasConflictOnSlot = useMemo(() => {
    if (!selectedAssistant) return false;
    return labShifts.some(
      (s) =>
        s.id !== targetShiftId &&
        s.assistantId === selectedAssistant.id &&
        s.dayIndex === dayIndex &&
        s.startHour < endHour &&
        s.endHour > startHour,
    );
  }, [labShifts, selectedAssistant, targetShiftId, dayIndex, startHour, endHour]);

  const validationError = useMemo(() => {
    if (invalidRange) {
      return 'La hora de fin debe ser posterior a la de inicio. Ajuste la hora de fin para continuar.';
    }
    if (esFechaPasada(dayIndex, startHour, semanaBase)) {
      return 'La fecha y hora de inicio ya pasaron. Elija una franja futura.';
    }
    if (overlappingLabShift) {
      return `Esta franja se traslapa con un turno existente (${formatHour(overlappingLabShift.startHour)}–${formatHour(overlappingLabShift.endHour)}). Elija otro horario libre.`;
    }
    if (!selectedAssistant) return 'Seleccione un asistente activo para continuar.';
    if (selectedAssistant.status !== 'Activo') {
      return 'Este asistente se encuentra inactivo en el semestre. Seleccione un asistente activo.';
    }
    if (hasConflictOnSlot) {
      return 'El asistente tiene otro turno en esta misma franja. Seleccione otro asistente o cambie el horario.';
    }
    if (selectedAssistant.assignedHoursThisWeek + duration > selectedAssistant.weeklyCapHours) {
      const remaining = Math.max(
        0,
        selectedAssistant.weeklyCapHours - selectedAssistant.assignedHoursThisWeek,
      );
      return `Supera el tope semanal de ${selectedAssistant.weeklyCapHours} h (quedan ${remaining} h disponibles). Reduzca la duración o elija otro asistente.`;
    }
    if (!availableForSlot && !acceptedOutsideAvailability) {
      return 'El bloque está fuera de la disponibilidad declarada. Marque la aceptación del asistente o elija otro horario.';
    }
    return null;
  }, [
    invalidRange,
    dayIndex,
    startHour,
    semanaBase,
    overlappingLabShift,
    selectedAssistant,
    hasConflictOnSlot,
    availableForSlot,
    acceptedOutsideAvailability,
    duration,
  ]);

  const openDrawer = (prefill?: {
    dayIndex?: number;
    startHour?: number;
    endHour?: number;
    shiftId?: string | null;
  }) => {
    setTargetShiftId(prefill?.shiftId ?? null);
    setDayIndex(prefill?.dayIndex ?? 2);
    setStartHour(prefill?.startHour ?? 8);
    setEndHour(prefill?.endHour ?? 11);
    setAcceptedOutsideAvailability(false);
    const firstActive = eligibleAssistants.find((a) => a.status === 'Activo');
    if (firstActive) setSelectedAssistantId(firstActive.id);
    setDrawerOpen(true);
  };

  const handleConfirm = async () => {
    if (validationError || !selectedAssistant) return;
    setSaving(true);
    setError(null);
    try {
      const turno = await api.asignarTurno({
        laboratorio_id: selectedLabId,
        asistente_id: selectedAssistant.id,
        fecha: formatoISO(fechaDeCelda(dayIndex, semanaBase)),
        hora_inicio: formatHour(startHour),
        hora_fin: formatHour(endHour),
        acepto_fuera_disponibilidad: !availableForSlot && acceptedOutsideAvailability,
      });

      setShifts((prev) => {
        const sinAnterior = prev.filter((s) => s.id !== targetShiftId);
        return [...sinAnterior, turnoToShift(turno)];
      });

      try {
        const refreshed = await api.asistentes(selectedLabId);
        setAssistants(refreshed);
      } catch {
        /* no crítico */
      }

      setDrawerOpen(false);
      const shortName = selectedAssistant.name.split(' ').slice(0, 2).join(' ');
      onToast({
        title: 'Turno asignado',
        description: `${shortName} · ${DAYS_OF_WEEK[dayIndex].full} ${formatHour(startHour)}–${formatHour(endHour)}`,
      });
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      onToast({ title: 'No se pudo asignar', description: msg });
    } finally {
      setSaving(false);
    }
  };

  const irSemanaAnterior = () => {
    const nueva = new Date(semanaBase);
    nueva.setDate(semanaBase.getDate() - 7);
    setSemanaBase(nueva);
  };

  const irSemanaSiguiente = () => {
    const nueva = new Date(semanaBase);
    nueva.setDate(semanaBase.getDate() + 7);
    setSemanaBase(nueva);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Horarios</h1>
          <p className="mt-1 text-sm text-zinc-600">{currentLab?.campus ?? ''}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedLabId}
            onChange={(e) => setSelectedLabId(e.target.value)}
            aria-label="Seleccionar laboratorio"
            className="min-h-[44px] rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-900"
          >
            {labs.map((lab) => (
              <option key={lab.id} value={lab.id}>
                {lab.code} · {lab.name}
              </option>
            ))}
          </select>

          <div className="inline-flex min-h-[44px] items-center rounded-lg border border-zinc-300 bg-white px-1 text-sm text-zinc-700">
            <Button
              variant="icon"
              aria-label="Semana anterior"
              title="Semana anterior"
              className="h-9 w-9"
              onClick={irSemanaAnterior}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2 font-medium tabular-nums">
              {fechaDeCelda(0, semanaBase).toLocaleDateString('es-CR', {
                day: 'numeric',
                month: 'short',
              })}{' '}
              –{' '}
              {fechaDeCelda(6, semanaBase).toLocaleDateString('es-CR', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </span>
            <Button
              variant="icon"
              aria-label="Semana siguiente"
              title="Semana siguiente"
              className="h-9 w-9"
              onClick={irSemanaSiguiente}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Button onClick={() => openDrawer()} disabled={!labs.length}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Asignar turno
          </Button>
        </div>
      </div>

      {loading && <p className="text-sm text-zinc-600">Cargando horario…</p>}
      {error && <Alert variant="error">{error}</Alert>}

      {uncoveredShifts.length > 0 && (
        <Alert
          variant="error"
          action={
            <Button
              variant="secondary"
              className="min-h-[36px] border-rose-300 px-3 py-1.5 text-rose-800 hover:bg-rose-100/60"
              onClick={() =>
                openDrawer({
                  dayIndex: uncoveredShifts[0].dayIndex,
                  startHour: uncoveredShifts[0].startHour,
                  endHour: uncoveredShifts[0].endHour,
                  shiftId: uncoveredShifts[0].id,
                })
              }
            >
              Cubrir turno
            </Button>
          }
        >
          <span>
            Hay{' '}
            <strong>
              {uncoveredShifts.length}{' '}
              {uncoveredShifts.length === 1 ? 'turno sin cubrir' : 'turnos sin cubrir'}
            </strong>{' '}
            esta semana. Sin cobertura no se habilitan reservas en esas franjas.
          </span>
        </Alert>
      )}

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b border-zinc-200 bg-zinc-50/70">
              <div className="border-r border-zinc-200/80" />
              {DAYS_OF_WEEK.map((day) => {
                const fecha = fechaDeCelda(day.index, semanaBase);
                const esPasado = esFechaPasada(day.index, 7, semanaBase);
                return (
                  <div
                    key={day.index}
                    className={`border-r border-zinc-200/60 px-2 py-3 text-center last:border-r-0 ${
                      esPasado ? 'opacity-50' : ''
                    }`}
                  >
                    <span className="text-sm font-semibold text-zinc-900">{day.short}</span>
                    <span className="ml-1.5 text-xs text-zinc-600">
                      {fecha.getDate()} {fecha.toLocaleString('es-CR', { month: 'short' })}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="relative grid grid-cols-[64px_repeat(7,1fr)]">
              <div className="border-r border-zinc-200/80">
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    style={{ height: HOUR_HEIGHT }}
                    className="flex items-start justify-end border-b border-zinc-100 pr-2.5 pt-1.5 font-mono text-xs text-zinc-600 tabular-nums"
                  >
                    {formatHour(hour)}
                  </div>
                ))}
              </div>

              {DAYS_OF_WEEK.map((day) => {
                const dayShifts = labShifts.filter((s) => s.dayIndex === day.index);
                return (
                  <div key={day.index} className="relative border-r border-zinc-100 last:border-r-0">
                    {HOURS.map((hour) => {
                      const pasado = esFechaPasada(day.index, hour, semanaBase);
                      return (
                        <button
                          key={hour}
                          type="button"
                          disabled={pasado}
                          onClick={() =>
                            openDrawer({
                              dayIndex: day.index,
                              startHour: hour,
                              endHour: Math.min(hour + 2, 20),
                              shiftId: null,
                            })
                          }
                          style={{ height: HOUR_HEIGHT }}
                          aria-label={`Asignar turno ${day.full} ${formatHour(hour)}`}
                          className={`block w-full border-b border-zinc-100 transition-colors ${
                            pasado ? 'cursor-not-allowed bg-zinc-50/60' : 'hover:bg-zinc-50'
                          }`}
                        />
                      );
                    })}

                    {dayShifts.map((shift) => {
                      const top = (shift.startHour - 7) * HOUR_HEIGHT + 3;
                      const height = (shift.endHour - shift.startHour) * HOUR_HEIGHT - 6;
                      const isUncovered = shift.status !== 'Asignado';

                      return (
                        <div
                          key={shift.id}
                          style={{ top, height }}
                          role={isUncovered ? 'button' : undefined}
                          tabIndex={isUncovered ? 0 : undefined}
                          onClick={() =>
                            isUncovered
                              ? openDrawer({
                                  dayIndex: shift.dayIndex,
                                  startHour: shift.startHour,
                                  endHour: shift.endHour,
                                  shiftId: shift.id,
                                })
                              : undefined
                          }
                          onKeyDown={(e) => {
                            if (isUncovered && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              openDrawer({
                                dayIndex: shift.dayIndex,
                                startHour: shift.startHour,
                                endHour: shift.endHour,
                                shiftId: shift.id,
                              });
                            }
                          }}
                          className={`absolute inset-x-1.5 z-10 flex flex-col justify-between overflow-hidden rounded-lg border px-2.5 py-2 text-left ${
                            isUncovered
                              ? 'cursor-pointer border-rose-300 bg-rose-50 hover:border-rose-400'
                              : 'border-zinc-200 bg-zinc-50/95'
                          }`}
                        >
                          <div>
                            <p
                              className={`font-mono text-xs tabular-nums ${
                                isUncovered ? 'text-rose-800' : 'text-zinc-600'
                              }`}
                            >
                              {formatHour(shift.startHour)}–{formatHour(shift.endHour)}
                            </p>
                            <p
                            className={`mt-0.5 flex items-center gap-1 truncate text-sm font-medium ${
                              isUncovered ? 'text-rose-900' : 'text-zinc-900'
                            }`}
                            >
                              {isUncovered && (
                                <AlertCircle
                                className="h-3.5 w-3.5 shrink-0 text-rose-700"
                                aria-hidden="true"
                                />
                                )}
                                <span className="truncate">
                                  {isUncovered ? 'Sin cubrir' : shift.assistantName}
                                </span>
                            </p>
                            <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">
                              {labs.find((l) => l.id === shift.labId)?.code ?? shift.labId}
                            </p>
                          </div>
                          {shift.acceptedOutsideAvailability && (
                            <span className="inline-flex items-center gap-1 text-xs text-amber-800">
                              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                              Fuera de disp.
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-zinc-950/35 backdrop-blur-[1px]"
          onClick={() => setDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-shift-title"
        >
          <div
            className="flex h-full w-full max-w-md flex-col bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
              <div>
                <h2 id="drawer-shift-title" className="text-base font-semibold text-zinc-900">
                  {targetShiftId ? 'Cubrir turno' : 'Asignar turno'}
                </h2>
                <p className="text-sm text-zinc-600">
                  {currentLab?.code ?? ''} · {currentLab?.name ?? ''}
                </p>
              </div>
              <Button
                variant="icon"
                onClick={() => setDrawerOpen(false)}
                aria-label="Cerrar panel"
                title="Cerrar (Esc)"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="shift-day" className="mb-1.5 block text-xs font-medium text-zinc-700">
                    Día
                  </label>
                  <select
                    id="shift-day"
                    value={dayIndex}
                    onChange={(e) => setDayIndex(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm text-zinc-900"
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d.index} value={d.index}>
                        {d.short} {fechaDeCelda(d.index, semanaBase).getDate()}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="shift-start" className="mb-1.5 block text-xs font-medium text-zinc-700">
                    Inicio
                  </label>
                  <select
                    id="shift-start"
                    value={startHour}
                    onChange={(e) => setStartHour(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 font-mono text-sm text-zinc-900"
                  >
                    {HOURS.map((h) => (
                      <option key={h} value={h}>
                        {formatHour(h)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="shift-end" className="mb-1.5 block text-xs font-medium text-zinc-700">
                    Fin
                  </label>
                  <select
                    id="shift-end"
                    value={endHour}
                    onChange={(e) => setEndHour(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 font-mono text-sm text-zinc-900"
                  >
                    {Array.from({ length: 13 }, (_, i) => i + 8).map((h) => (
                      <option key={h} value={h}>
                        {formatHour(h)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div role="radiogroup" aria-label="Seleccionar asistente" className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-zinc-700">Asistente</p>
                  <span className="font-mono text-xs text-zinc-600 tabular-nums">
                    {duration > 0 ? `${duration} h` : '—'}
                  </span>
                </div>

                {eligibleAssistants.length === 0 && (
                  <p className="text-sm text-zinc-600">No hay asistentes para este laboratorio.</p>
                )}

                {eligibleAssistants.map((asist) => {
                  const selected = selectedAssistantId === asist.id;
                  const exceedsCap =
                    duration > 0 && asist.assignedHoursThisWeek + duration > asist.weeklyCapHours;
                  const inactive = asist.status !== 'Activo';
                  const disponible = estaDisponible(
                    asist.disponibilidad,
                    dayIndex,
                    startHour,
                    endHour,
                  );
                  const conflicto = labShifts.some(
                    (s) =>
                      s.id !== targetShiftId &&
                      s.assistantId === asist.id &&
                      s.dayIndex === dayIndex &&
                      s.startHour < endHour &&
                      s.endHour > startHour,
                  );

                  let statusLabel = 'Disponible';
                  let statusTone = 'text-emerald-700';
                  let StatusIcon = CheckCircle2;
                  if (inactive) {
                    statusLabel = 'Inactivo';
                    statusTone = 'text-zinc-600';
                    StatusIcon = XCircle;
                  } else if (conflicto) {
                    statusLabel = 'Traslape';
                    statusTone = 'text-rose-700';
                    StatusIcon = XCircle;
                  } else if (exceedsCap) {
                    statusLabel = 'Supera tope';
                    statusTone = 'text-rose-700';
                    StatusIcon = XCircle;
                  } else if (!disponible) {
                    statusLabel = 'Fuera de disp.';
                    statusTone = 'text-amber-800';
                    StatusIcon = Clock;
                  }

                  return (
                    <button
                      key={asist.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setSelectedAssistantId(asist.id);
                        setAcceptedOutsideAvailability(false);
                      }}
                      className={`w-full rounded-xl border p-3.5 text-left transition ${
                        selected
                          ? 'border-[var(--color-primary)] bg-zinc-50 ring-1 ring-[var(--color-primary)]'
                          : 'border-zinc-200 hover:border-zinc-300'
                      } ${inactive ? 'opacity-65' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-900">{asist.name}</p>
                          <p className="mt-0.5 font-mono text-xs text-zinc-600 tabular-nums">
                            {asist.assignedHoursThisWeek} / {asist.weeklyCapHours} h · Cat.{' '}
                            {asist.category}
                          </p>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium ${statusTone}`}
                        >
                          <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          {statusLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedAssistant &&
                selectedAssistant.status === 'Activo' &&
                !availableForSlot &&
                !hasConflictOnSlot && (
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-sm text-amber-950">
                    <input
                      type="checkbox"
                      checked={acceptedOutsideAvailability}
                      onChange={(e) => setAcceptedOutsideAvailability(e.target.checked)}
                      className="h-4 w-4 rounded border-amber-500 accent-[var(--color-primary)]"
                    />
                    El asistente aceptó cubrir este bloque fuera de su disponibilidad
                  </label>
                )}

              {validationError && <Alert variant="error">{validationError}</Alert>}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-zinc-200 px-6 py-4">
              <Button variant="secondary" onClick={() => setDrawerOpen(false)} disabled={saving}>
                Cancelar
              </Button>
              <Button disabled={Boolean(validationError) || saving} onClick={handleConfirm}>
                {saving ? 'Guardando…' : 'Guardar turno'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}