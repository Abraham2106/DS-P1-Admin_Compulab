const API_BASE = (import.meta as any).env?.VITE_API_BASE ?? 'http://localhost:8000';

export interface Laboratorio { id: string; code: string; name: string; campus: string; }
export interface BloqueDisponibilidad { dia: number; inicio: string; fin: string; }
export interface AsistenteAPI {
  id: string;
  name: string;
  category: 'A' | 'B';
  labIds: string[];
  status: 'Activo' | 'Inactivo';
  weeklyCapHours: number;
  assignedHoursThisWeek: number;
  disponibilidad: BloqueDisponibilidad[];
}
export interface TurnoAPI {
  id: string;
  laboratorio_id: string;
  asistente_id: string | null;
  asistente_nombre: string;
  fecha: string;       // YYYY-MM-DD
  hora_inicio: string; // HH:MM
  hora_fin: string;    // HH:MM
  aceptado_fuera_de_disponibilidad: boolean;
}

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  return res.json();
}

export const api = {
  laboratorios: () => getJSON<Laboratorio[]>(`${API_BASE}/api/laboratorios`),

  asistentes: (laboratorio_id: string) =>
    getJSON<AsistenteAPI[]>(
      `${API_BASE}/api/asistentes?laboratorio_id=${encodeURIComponent(laboratorio_id)}`,
    ),

  turnos: (laboratorio_id: string, desde: string, hasta: string) =>
    getJSON<TurnoAPI[]>(
      `${API_BASE}/api/turnos?laboratorio_id=${encodeURIComponent(laboratorio_id)}` +
        `&desde=${desde}&hasta=${hasta}`,
    ),

  asignarTurno: async (payload: {
    laboratorio_id: string;
    asistente_id: string;
    fecha: string;
    hora_inicio: string;
    hora_fin: string;
    acepto_fuera_disponibilidad: boolean;
  }): Promise<TurnoAPI> => {
    const res = await fetch(`${API_BASE}/api/asignar-turno`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.status === 'error') throw new Error(data.mensaje);
    return data.data as TurnoAPI;
  },
};

// Helper para saber si un asistente cubre una franja según su disponibilidad
export function estaDisponible(
  disponibilidad: BloqueDisponibilidad[],
  dayIndex: number,
  startHour: number,
  endHour: number,
): boolean {
  for (const b of disponibilidad) {
    if (b.dia !== dayIndex) continue;
    const [bi] = b.inicio.split(':').map(Number);
    const [bf] = b.fin.split(':').map(Number);
    if (bi <= startHour && endHour <= bf) return true;
  }
  return false;
}