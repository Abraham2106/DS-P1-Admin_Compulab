const API_BASE = (import.meta as any).env?.VITE_API_BASE ?? 'http://localhost:8000';

export interface Laboratorio {
  id: string;
  code: string;
  name: string;
  campus: string;
}
export interface BloqueDisponibilidad {
  dia: number;
  inicio: string;
  fin: string;
}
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
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  aceptado_fuera_de_disponibilidad: boolean;
}
export interface MaquinaAPI {
  id: string;
  code: string;
  zone: string;
  laboratorio_id: string;
  status: 'Disponible' | 'Ocupada' | 'Fuera de servicio';
}
export interface ComprobanteReserva {
  idReserva: string;
  maquina: string;
  inicio: string;
  fin: string;
  mensaje: string;
}
export interface ReservaActivaAPI {
  id: string;
  maquina_id: string;
  inicio: string;
  fin: string;
}
export interface ResumenSemanaEstudiante {
  activas: ReservaActivaAPI[];
  minutos_usados: number;
  horas_usadas: number;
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
        `&desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`,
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

export const apiReservas = {
  maquinas: (inicio?: string, fin?: string) => getJSON<MaquinaAPI[]>(`${API_BASE}/api/maquinas` +
    (inicio && fin ? `?inicio=${encodeURIComponent(inicio)}&fin=${encodeURIComponent(fin)}` : '')),

  zonas: () => getJSON<string[]>(`${API_BASE}/api/zonas`),

  laboratorios: () => getJSON<Laboratorio[]>(`${API_BASE}/api/laboratorios`),

  hayTurnoEnFranja: (laboratorio_id: string, inicio: string, fin: string) =>
    getJSON<{ abierto: boolean }>(
      `${API_BASE}/api/turnos/franja?laboratorio_id=${encodeURIComponent(laboratorio_id)}` +
        `&inicio=${encodeURIComponent(inicio)}&fin=${encodeURIComponent(fin)}`,
    ),

  resumenSemana: (estudiante_id: string, fecha: string) =>
    getJSON<ResumenSemanaEstudiante>(
      `${API_BASE}/api/reservas/estudiante/${encodeURIComponent(estudiante_id)}/semana` +
        `?fecha=${encodeURIComponent(fecha)}`,
    ),

  reservar: async (payload: {
    estudiante_id: string;
    laboratorio_id: string;
    maquina_id: string;
    inicio: string;
    fin: string;
  }): Promise<ComprobanteReserva> => {
    const res = await fetch(`${API_BASE}/api/reservar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.status === 'error') throw new Error(data.mensaje);
    return data.data as ComprobanteReserva;
  },
};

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

export interface PagoCierre {
  asistente_id: string;
  horasPagadas: string;
  horasSinPaga: string;
  monto: string;
}

export interface PreviewCierre {
  mes: string;
  pagos: PagoCierre[];
  total: string;
  horasSinPaga: string[];
  incidencias: { asistente_id: string; motivo: string }[];
}

export interface ResultadoCierre {
  mes: string;
  total: string;
  archivo: { nombre: string; contenido: string };
  advertencias: string[];
}

export const apiCierre = {
  periodo: () =>
    getJSON<{ mes: string; ya_cerrado: boolean; desde: string; hasta: string }>(
      `${API_BASE}/api/cierre/periodo`,
    ),

  preview: async (): Promise<PreviewCierre> => {
    const res = await fetch(`${API_BASE}/api/cierre/preview`);
    const data = await res.json();
    if (data.status === 'error') throw new Error(data.mensaje);
    return data.data as PreviewCierre;
  },

  ejecutar: async (): Promise<ResultadoCierre> => {
    const res = await fetch(`${API_BASE}/api/cierre/ejecutar`, { method: 'POST' });
    const data = await res.json();
    if (data.status === 'error') throw new Error(data.mensaje);
    return data.data as ResultadoCierre;
  },

  descargarCsv: (mes: string) => `${API_BASE}/api/cierre/descargar/${encodeURIComponent(mes)}`,
};