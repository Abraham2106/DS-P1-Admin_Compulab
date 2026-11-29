export interface Laboratory {
  id: string;
  code: string;
  name: string;
  campus: string;
  machineCount: number;
  coordinatorName: string;
}

export interface Assistant {
  id: string;
  name: string;
  carne: string;
  category: 'A' | 'B' | 'Especial';
  weeklyCapHours: number;
  assignedHoursThisWeek: number;
  status: 'Activo' | 'Inactivo';
  labIds: string[];
  declaredAvailability: string;
  hasConflictOnSlot?: boolean;
  conflictDetail?: string;
  availableForSelectedSlot: boolean;
}

export interface Shift {
  id: string;
  labId: string;
  dayIndex: number;
  dateLabel: string;
  startHour: number;
  endHour: number;
  assistantId: string | null;
  assistantName: string | null;
  assistantCategory?: string;
  status: 'Asignado' | 'Sin cubrir' | 'Pendiente de reasignación';
  acceptedOutsideAvailability?: boolean;
}

export interface Machine {
  id: string;
  code: string;
  labId: string;
  zone: string;
  specs: string;
  status: 'Disponible' | 'Ocupada' | 'Fuera de servicio';
  detail?: string;
}

export interface AssistantSettlement {
  id: string;
  assistantId: string;
  name: string;
  category: 'A' | 'B' | 'Especial';
  status: 'Activo' | 'Dado de baja';
  weeklyCap: number;
  workedHours: number;
  regularHours: number;
  extraHours: number;
  paidHours: number;
  unpaidHours: number;
  baseRate: number;
  amountToPay: number;
  incidence?: string;
}

export interface RateRule {
  category: 'A' | 'B' | 'Especial';
  hourlyRate: number;
  surchargePercent: number;
  effectiveFrom: string;
  note: string;
}

export const LABORATORIES: Laboratory[] = [
  { id: 'lab-01', code: 'LAB-01', name: 'Lab. Ada Lovelace', campus: 'Campus Central Cartago', machineCount: 20, coordinatorName: 'Ing. Randall Campos' },
  { id: 'lab-02', code: 'LAB-02', name: 'Lab. Alan Turing', campus: 'Campus Central Cartago', machineCount: 18, coordinatorName: 'M.Sc. Mariana Quesada' },
  { id: 'lab-03', code: 'LAB-03', name: 'Lab. Grace Hopper', campus: 'Campus Tecnológico Local San José', machineCount: 16, coordinatorName: 'Ing. Esteban Mora' },
  { id: 'lab-04', code: 'LAB-04', name: 'Lab. Donald Knuth', campus: 'Campus Tecnológico Local San José', machineCount: 14, coordinatorName: 'Ing. Valeria Rojas' },
];

export const DAYS_OF_WEEK = [
  { index: 0, short: 'Lun', full: 'Lunes', date: '' },
  { index: 1, short: 'Mar', full: 'Martes', date: '' },
  { index: 2, short: 'Mié', full: 'Miércoles', date: '' },
  { index: 3, short: 'Jue', full: 'Jueves', date: '' },
  { index: 4, short: 'Vie', full: 'Viernes', date: '' },
  { index: 5, short: 'Sáb', full: 'Sábado', date: '' },
  { index: 6, short: 'Dom', full: 'Domingo', date: '' },
];

export const ASSISTANTS: Assistant[] = [
  { id: 'asist-01', name: 'Sofía Méndez Vargas', carne: '2023104821', category: 'A', weeklyCapHours: 12, assignedHoursThisWeek: 6, status: 'Activo', labIds: ['lab-01', 'lab-02'], declaredAvailability: 'Lun–Vie 08:00–16:00', availableForSelectedSlot: true },
  { id: 'asist-02', name: 'Diego Fallas Ureña', carne: '2022189402', category: 'B', weeklyCapHours: 10, assignedHoursThisWeek: 6, status: 'Activo', labIds: ['lab-01', 'lab-03'], declaredAvailability: 'Mar–Sáb 13:00–20:00', availableForSelectedSlot: false },
  { id: 'asist-03', name: 'Camila Navarro Solís', carne: '2024091533', category: 'A', weeklyCapHours: 12, assignedHoursThisWeek: 11, status: 'Activo', labIds: ['lab-01', 'lab-02'], declaredAvailability: 'Lun–Jue 07:00–18:00', availableForSelectedSlot: true },
  { id: 'asist-04', name: 'Andrés Cordero Chavarría', carne: '2022044190', category: 'Especial', weeklyCapHours: 16, assignedHoursThisWeek: 8, status: 'Activo', labIds: ['lab-01', 'lab-02', 'lab-03', 'lab-04'], declaredAvailability: 'Lun–Vie 09:00–19:00', hasConflictOnSlot: true, conflictDetail: 'Traslape con turno en LAB-02 (Cartago) 14:00–16:00', availableForSelectedSlot: true },
  { id: 'asist-05', name: 'Lucía Brenes Alpízar', carne: '2023112098', category: 'B', weeklyCapHours: 10, assignedHoursThisWeek: 4, status: 'Inactivo', labIds: ['lab-01'], declaredAvailability: 'Baja registrada el 14 Oct', availableForSelectedSlot: false },
];

export const INITIAL_SHIFTS: Shift[] = [
  { id: 'sh-1', labId: 'lab-01', dayIndex: 0, dateLabel: '19 Oct', startHour: 8, endHour: 11, assistantId: 'asist-01', assistantName: 'Sofía Méndez', assistantCategory: 'Cat. A', status: 'Asignado' },
  { id: 'sh-2', labId: 'lab-01', dayIndex: 0, dateLabel: '19 Oct', startHour: 13, endHour: 16, assistantId: 'asist-03', assistantName: 'Camila Navarro', assistantCategory: 'Cat. A', status: 'Asignado' },
  { id: 'sh-3', labId: 'lab-01', dayIndex: 1, dateLabel: '20 Oct', startHour: 9, endHour: 12, assistantId: 'asist-04', assistantName: 'Andrés Cordero', assistantCategory: 'Especial', status: 'Asignado' },
  { id: 'sh-4', labId: 'lab-01', dayIndex: 1, dateLabel: '20 Oct', startHour: 16, endHour: 19, assistantId: 'asist-02', assistantName: 'Diego Fallas', assistantCategory: 'Cat. B', status: 'Asignado', acceptedOutsideAvailability: true },
  { id: 'sh-5', labId: 'lab-01', dayIndex: 2, dateLabel: '21 Oct', startHour: 8, endHour: 11, assistantId: null, assistantName: null, status: 'Pendiente de reasignación' },
  { id: 'sh-6', labId: 'lab-01', dayIndex: 2, dateLabel: '21 Oct', startHour: 14, endHour: 17, assistantId: 'asist-01', assistantName: 'Sofía Méndez', assistantCategory: 'Cat. A', status: 'Asignado' },
  { id: 'sh-7', labId: 'lab-01', dayIndex: 3, dateLabel: '22 Oct', startHour: 10, endHour: 13, assistantId: 'asist-03', assistantName: 'Camila Navarro', assistantCategory: 'Cat. A', status: 'Asignado' },
  { id: 'sh-8', labId: 'lab-01', dayIndex: 4, dateLabel: '23 Oct', startHour: 13, endHour: 16, assistantId: null, assistantName: null, status: 'Sin cubrir' },
  { id: 'sh-9', labId: 'lab-01', dayIndex: 5, dateLabel: '24 Oct', startHour: 9, endHour: 12, assistantId: 'asist-02', assistantName: 'Diego Fallas', assistantCategory: 'Cat. B', status: 'Asignado' },
  { id: 'sh-10', labId: 'lab-02', dayIndex: 0, dateLabel: '19 Oct', startHour: 9, endHour: 12, assistantId: 'asist-04', assistantName: 'Andrés Cordero', assistantCategory: 'Especial', status: 'Asignado' },
  { id: 'sh-11', labId: 'lab-02', dayIndex: 2, dateLabel: '21 Oct', startHour: 14, endHour: 16, assistantId: 'asist-04', assistantName: 'Andrés Cordero', assistantCategory: 'Especial', status: 'Asignado' },
  { id: 'sh-12', labId: 'lab-02', dayIndex: 3, dateLabel: '22 Oct', startHour: 15, endHour: 18, assistantId: null, assistantName: null, status: 'Sin cubrir' },
  { id: 'sh-13', labId: 'lab-03', dayIndex: 1, dateLabel: '20 Oct', startHour: 13, endHour: 16, assistantId: 'asist-02', assistantName: 'Diego Fallas', assistantCategory: 'Cat. B', status: 'Asignado' },
];

export const MACHINES: Machine[] = [
  { id: 'm-01', code: 'PC-01', labId: 'lab-01', zone: 'Fila A', specs: 'Ubuntu 24.04 · 32 GB RAM', status: 'Disponible' },
  { id: 'm-02', code: 'PC-02', labId: 'lab-01', zone: 'Fila A', specs: 'Ubuntu 24.04 · 32 GB RAM', status: 'Ocupada', detail: 'Reservada 09:00–11:00' },
  { id: 'm-03', code: 'PC-03', labId: 'lab-01', zone: 'Fila A', specs: 'Ubuntu 24.04 · 32 GB RAM', status: 'Disponible' },
  { id: 'm-04', code: 'PC-04', labId: 'lab-01', zone: 'Fila A', specs: 'Ubuntu 24.04 · 32 GB RAM', status: 'Disponible' },
  { id: 'm-05', code: 'PC-05', labId: 'lab-01', zone: 'Fila B', specs: 'Dual Boot · GPU RTX 4060', status: 'Fuera de servicio', detail: 'Falla de fuente reportada' },
  { id: 'm-06', code: 'PC-06', labId: 'lab-01', zone: 'Fila B', specs: 'Dual Boot · GPU RTX 4060', status: 'Disponible' },
  { id: 'm-07', code: 'PC-07', labId: 'lab-01', zone: 'Fila B', specs: 'Dual Boot · GPU RTX 4060', status: 'Ocupada', detail: 'Reservada 09:00–10:30' },
  { id: 'm-08', code: 'PC-08', labId: 'lab-01', zone: 'Fila B', specs: 'Dual Boot · GPU RTX 4060', status: 'Disponible' },
  { id: 'm-09', code: 'PC-09', labId: 'lab-01', zone: 'Fila C', specs: 'Windows 11 / WSL2 · 16 GB', status: 'Disponible' },
  { id: 'm-10', code: 'PC-10', labId: 'lab-01', zone: 'Fila C', specs: 'Windows 11 / WSL2 · 16 GB', status: 'Ocupada', detail: 'Reservada 08:30–10:30' },
  { id: 'm-11', code: 'PC-11', labId: 'lab-01', zone: 'Fila C', specs: 'Windows 11 / WSL2 · 16 GB', status: 'Disponible' },
  { id: 'm-12', code: 'PC-12', labId: 'lab-01', zone: 'Fila C', specs: 'Windows 11 / WSL2 · 16 GB', status: 'Fuera de servicio', detail: 'Mantenimiento preventivo' },
];

export const ACTIVE_RATES: RateRule[] = [
  { category: 'A', hourlyRate: 2450, surchargePercent: 25, effectiveFrom: '01/08/2026', note: 'Asistencia regular · Recargo aplica a turnos >= 18:00 o fin de semana (una sola vez)' },
  { category: 'B', hourlyRate: 2800, surchargePercent: 25, effectiveFrom: '01/08/2026', note: 'Asistencia avanzada · Vigente desde inicio II Semestre 2026' },
  { category: 'Especial', hourlyRate: 3350, surchargePercent: 25, effectiveFrom: '15/10/2026', note: 'Actualizada a mitad de mes · Se aplica tarifa vigente en la fecha de cada turno' },
];

export const MONTHLY_SETTLEMENTS_OCT: AssistantSettlement[] = [
  { id: 'liq-1', assistantId: 'AS-2023104821', name: 'Sofía Méndez Vargas', category: 'A', status: 'Activo', weeklyCap: 12, workedHours: 44, regularHours: 38, extraHours: 6, paidHours: 44, unpaidHours: 0, baseRate: 2450, amountToPay: 111475.0 },
  { id: 'liq-2', assistantId: 'AS-2022189402', name: 'Diego Fallas Ureña', category: 'B', status: 'Activo', weeklyCap: 10, workedHours: 42.5, regularHours: 28, extraHours: 12, paidHours: 40, unpaidHours: 2.5, baseRate: 2800, amountToPay: 120400.0, incidence: '2.5 h exceden tope semanal' },
  { id: 'liq-3', assistantId: 'AS-2024091533', name: 'Camila Navarro Solís', category: 'A', status: 'Activo', weeklyCap: 12, workedHours: 39, regularHours: 35, extraHours: 4, paidHours: 39, unpaidHours: 0, baseRate: 2450, amountToPay: 98000.0, incidence: 'Marca incompleta (18 Oct sin salida)' },
  { id: 'liq-4', assistantId: 'AS-2022044190', name: 'Andrés Cordero Chavarría', category: 'Especial', status: 'Activo', weeklyCap: 16, workedHours: 59, regularHours: 46, extraHours: 12, paidHours: 58, unpaidHours: 1, baseRate: 3350, amountToPay: 204350.0, incidence: '1.0 h sin paga · Cambio de tarifa 15 Oct' },
  { id: 'liq-5', assistantId: 'AS-2023112098', name: 'Lucía Brenes Alpízar', category: 'B', status: 'Dado de baja', weeklyCap: 10, workedHours: 18, regularHours: 18, extraHours: 0, paidHours: 18, unpaidHours: 0, baseRate: 2800, amountToPay: 50400.0, incidence: 'Baja el 14 Oct · Horas previas liquidadas' },
];

export const MONTHLY_SETTLEMENTS_SEP: AssistantSettlement[] = [
  { id: 'liq-s1', assistantId: 'AS-2023104821', name: 'Sofía Méndez Vargas', category: 'A', status: 'Activo', weeklyCap: 12, workedHours: 46, regularHours: 42, extraHours: 4, paidHours: 46, unpaidHours: 0, baseRate: 2450, amountToPay: 115150.0 },
  { id: 'liq-s2', assistantId: 'AS-2022189402', name: 'Diego Fallas Ureña', category: 'B', status: 'Activo', weeklyCap: 10, workedHours: 38, regularHours: 30, extraHours: 8, paidHours: 38, unpaidHours: 0, baseRate: 2800, amountToPay: 112000.0 },
  { id: 'liq-s3', assistantId: 'AS-2022044190', name: 'Andrés Cordero Chavarría', category: 'Especial', status: 'Activo', weeklyCap: 16, workedHours: 60, regularHours: 50, extraHours: 10, paidHours: 60, unpaidHours: 0, baseRate: 3200, amountToPay: 200000.0 },
];