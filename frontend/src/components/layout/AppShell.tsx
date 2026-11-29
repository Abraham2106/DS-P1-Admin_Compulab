import { ReactNode, useState } from 'react';
import { Calendar, Monitor, FileSpreadsheet, Smartphone, HelpCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export type ScreenId = 'shifts' | 'reserve' | 'close' | 'attendance';

const NAV_ITEMS: { id: ScreenId; label: string; icon: typeof Calendar }[] = [
  { id: 'shifts', label: 'Horarios', icon: Calendar },
  { id: 'reserve', label: 'Reservas', icon: Monitor },
  { id: 'close', label: 'Cierre', icon: FileSpreadsheet },
  { id: 'attendance', label: 'Asistencia', icon: Smartphone },
];

const ROLE_LABEL: Record<ScreenId, string> = {
  shifts: 'Coordinador',
  reserve: 'Estudiante',
  close: 'Soporte',
  attendance: 'Asistente',
};

const CONTEXT_HELP: Record<ScreenId, { title: string; steps: string[] }> = {
  shifts: {
    title: 'Cómo asignar un turno',
    steps: [
      'Seleccione el laboratorio y haga clic en “Asignar turno” o directamente sobre una franja del calendario.',
      'El sistema verifica que no haya traslapes en el laboratorio ni con otros turnos del asistente.',
      'Ningún asistente puede superar el tope semanal fijado por Becas.',
      'Si el bloque está fuera de la disponibilidad declarada, marque la casilla de aceptación del asistente.',
    ],
  },
  reserve: {
    title: 'Reglas para reservar una máquina',
    steps: [
      'Elija laboratorio, fecha y franja horaria. Solo se habilitan horarios con un asistente asignado.',
      'Cada reserva puede durar máximo 2 horas y el límite semanal es de 6 horas (lunes a domingo).',
      'Solo se permite una reserva activa a la vez por estudiante.',
      'Si la máquina no se ocupa en los primeros 15 minutos, la reserva se libera automáticamente.',
    ],
  },
  close: {
    title: 'Cómo funciona el cierre mensual',
    steps: [
      'El cierre solo se habilita cuando el mes ha finalizado por completo.',
      'Las horas se calculan desde las marcas de entrada y salida; los turnos con marcas incompletas no se pagan y se reportan.',
      'Los turnos que inician a las 18:00 o después, o en fin de semana, aplican recargo una sola vez.',
      'Una vez cerrado, el período es definitivo y genera el archivo CSV para Oficina de Becas.',
    ],
  },
  attendance: {
    title: 'Marcaje móvil de asistencia',
    steps: [
      'Toque “Marcar entrada” al abrir el laboratorio para iniciar el turno.',
      'Al finalizar, toque “Marcar salida” para registrar las horas trabajadas del cierre mensual.',
    ],
  },
};

interface AppShellProps {
  activeScreen: ScreenId;
  onSelectScreen: (screen: ScreenId) => void;
  children: ReactNode;
}

export function AppShell({ activeScreen, onSelectScreen, children }: AppShellProps) {
  const [helpOpen, setHelpOpen] = useState(false);
  const help = CONTEXT_HELP[activeScreen];

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] pb-20 text-zinc-900 sm:pb-0">
      {/* Desktop / Tablet Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-primary)]" aria-hidden="true" />
            <span className="text-base font-semibold tracking-tight text-zinc-900">CompuLab</span>
            <span className="text-sm text-zinc-500">TEC</span>
          </div>

          <nav aria-label="Navegación principal" className="hidden items-center gap-1 sm:flex">
            {NAV_ITEMS.map((item) => {
              const active = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectScreen(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-[40px] whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <span className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700">
              {ROLE_LABEL[activeScreen]}
            </span>
            <Button
              variant="icon"
              onClick={() => setHelpOpen(true)}
              aria-label="Ayuda sobre esta pantalla"
              title="Ayuda rápida"
            >
              <HelpCircle className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>

      {/* Mobile Bottom Tab Bar (estándar móvil — Guía de Componentes) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-zinc-200 bg-white sm:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeScreen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectScreen(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-medium transition-colors ${
                active ? 'text-[var(--color-primary)]' : 'text-zinc-600'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Contextual Help Modal (Heurística #10) */}
      <Modal
        open={helpOpen}
        title={help.title}
        subtitle="Guía rápida de esta vista"
        onClose={() => setHelpOpen(false)}
      >
        <ol className="list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-zinc-700">
          {help.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
        <div className="mt-6 flex justify-end">
          <Button variant="secondary" onClick={() => setHelpOpen(false)}>
            Entendido
          </Button>
        </div>
      </Modal>
    </div>
  );
}
