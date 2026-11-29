from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from datetime import datetime, time, timedelta
from uuid import uuid4

from src.app.reservarMaquina import ReservaFacade
from src.reservas import (
    Franja as FranjaReserva,
    HORA_COSTA_RICA as HORA_CR_RESERVA,
    ErrorReserva,
    Maquina,
    EstadoMaquina,
)

from src.app.asignar_turno import AsignarTurno
from src.horario import (
    Asistente,
    Aceptacion,
    BloqueDisponible,
    Coordinador,
    ErrorAsignacion,
    Franja as FranjaTurno,
    Rol,
    Turno,
    HORA_COSTA_RICA as HORA_CR_TURNO,
)

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
)

# ============================================================
# CU RESERVAR MÁQUINA — repos mock (lo que ya tenías)
# ============================================================
class RepositorioReservasMock:
    def __init__(self):
        self.reservas = []
        self.maquinas = {
            "m-01": {"id": "m-01", "code": "M-01", "zone": "Fila A", "laboratorio_id": "lab-01", "status": "Disponible"},
            "m-02": {"id": "m-02", "code": "M-02", "zone": "Fila A", "laboratorio_id": "lab-01", "status": "Disponible"},
            "m-03": {"id": "m-03", "code": "M-03", "zone": "Fila B", "laboratorio_id": "lab-01", "status": "Disponible"},
            "m-04": {"id": "m-04", "code": "M-04", "zone": "Fila B", "laboratorio_id": "lab-01", "status": "Fuera de servicio"},
            "m-05": {"id": "m-05", "code": "M-05", "zone": "Fila A", "laboratorio_id": "lab-02", "status": "Disponible"},
            "m-06": {"id": "m-06", "code": "M-06", "zone": "Fila A", "laboratorio_id": "lab-02", "status": "Disponible"},
            "m-07": {"id": "m-07", "code": "M-07", "zone": "Fila A", "laboratorio_id": "lab-03", "status": "Disponible"},
            "m-08": {"id": "m-08", "code": "M-08", "zone": "Fila A", "laboratorio_id": "lab-04", "status": "Disponible"},
            "m-09": {"id": "m-09", "code": "M-09", "zone": "Fila A", "laboratorio_id": "lab-04", "status": "Disponible"},
            "m-10": {"id": "m-10", "code": "M-10", "zone": "Fila B", "laboratorio_id": "lab-04", "status": "Fuera de servicio"},
        }

    def hay_turno_en_franja(self, laboratorio_id, franja): return True
    def obtener(self, maquina_id):
        m = self.maquinas.get(maquina_id)
        if m is None: return None
        estado = EstadoMaquina.DISPONIBLE if m["status"] == "Disponible" else EstadoMaquina.FUERA_DE_SERVICIO
        return Maquina(m["id"], m["laboratorio_id"], estado)
    def de_maquina_franja(self, maquina_id, franja):
        return [r for r in self.reservas if r.maquina_id == maquina_id]
    def del_estudiante_semana(self, estudiante_id, desde, hasta): return self.reservas
    def guardar(self, reserva): self.reservas.append(reserva)
    def ahora(self): return datetime.now(HORA_CR_RESERVA)

repo_reservas = RepositorioReservasMock()
facade_reservas = ReservaFacade(repo_reservas, repo_reservas, repo_reservas, repo_reservas)

# ============================================================
# CU ASIGNAR TURNO — repos mock (nuevo)
# ============================================================

# Metadatos que el dominio no modela (nombre, categoría) pero el frontend necesita.
_ASISTENTES_META = {
    "asist-01": {"name": "Ana Jiménez",   "category": "A"},
    "asist-02": {"name": "Luis Mora",     "category": "A"},
    "asist-03": {"name": "Sofía Vargas",  "category": "B"},
    "asist-04": {"name": "Diego Rojas",   "category": "B"},
}

_LABORATORIOS = [
    {"id": "lab-01", "code": "L1", "name": "Laboratorio 1", "campus": "Campus Central"},
    {"id": "lab-02", "code": "L2", "name": "Laboratorio 2", "campus": "Campus Central"},
    {"id": "lab-03", "code": "L3", "name": "Laboratorio 3", "campus": "Campus Norte"},
    {"id": "lab-04", "code": "L4", "name": "Laboratorio 4", "campus": "Campus Norte"},
]


class RelojMock:
    def ahora(self): return datetime.now(HORA_CR_TURNO)


class RepositorioAsistentesMock:
    def __init__(self):
        self._asistentes = {
            "asist-01": Asistente(
                id="asist-01", activo=True,
                tope_semanal_minutos=20 * 60,
                laboratorios=frozenset({"lab-01", "lab-02"}),
                disponibilidad=(
                    BloqueDisponible(0, time(7), time(13)),
                    BloqueDisponible(2, time(7), time(13)),
                    BloqueDisponible(4, time(7), time(13)),
                ),
            ),
            "asist-02": Asistente(
                id="asist-02", activo=True,
                tope_semanal_minutos=15 * 60,
                laboratorios=frozenset({"lab-01"}),
                disponibilidad=(
                    BloqueDisponible(1, time(13), time(19)),
                    BloqueDisponible(3, time(13), time(19)),
                ),
            ),
            "asist-03": Asistente(
                id="asist-03", activo=True,
                tope_semanal_minutos=20 * 60,
                laboratorios=frozenset({"lab-03", "lab-04"}),
                disponibilidad=(
                    BloqueDisponible(0, time(7), time(12)),
                    BloqueDisponible(5, time(9), time(15)),
                ),
            ),
            "asist-04": Asistente(
                id="asist-04", activo=False,   # inactivo a propósito
                tope_semanal_minutos=10 * 60,
                laboratorios=frozenset({"lab-04"}),
                disponibilidad=(BloqueDisponible(2, time(7), time(12)),),
            ),
        }

    def obtener(self, asistente_id, fecha):
        return self._asistentes.get(asistente_id)

    def listar_por_laboratorio(self, laboratorio_id):
        return [a for a in self._asistentes.values() if laboratorio_id in a.laboratorios]

    def meta(self, asistente_id):
        return _ASISTENTES_META.get(asistente_id, {"name": "", "category": ""})


class RepositorioTurnosMock:
    def __init__(self, reloj: RelojMock):
        self._reloj = reloj
        self._turnos: list[Turno] = []
        self._seed_semana_actual()

    def _seed_semana_actual(self):
        hoy = self._reloj.ahora()
        lunes = hoy.date() - timedelta(days=hoy.weekday())
        # martes 08–11 (asist-01) y jueves 14–17 (asist-02) en lab-01
        self._turnos.append(self._crear("lab-01", "asist-01", lunes + timedelta(days=1), 8, 11))
        self._turnos.append(self._crear("lab-01", "asist-02", lunes + timedelta(days=3), 14, 17))

    def _crear(self, lab, asist, fecha, h_ini, h_fin):
        inicio = datetime.combine(fecha, time(h_ini), tzinfo=HORA_CR_TURNO)
        fin = datetime.combine(fecha, time(h_fin), tzinfo=HORA_CR_TURNO)
        return Turno(
            id=uuid4(), laboratorio_id=lab,
            franja=FranjaTurno(inicio, fin), asistente_id=asist,
        )

    def del_asistente(self, asistente_id, desde, hasta):
        return [t for t in self._turnos
                if t.asistente_id == asistente_id and desde <= t.franja.inicio < hasta]

    def del_laboratorio(self, laboratorio_id, franja):
        # devuelve todos los del mismo día; el CU filtra por traslape
        return [t for t in self._turnos
                if t.laboratorio_id == laboratorio_id
                and t.franja.inicio.date() == franja.inicio.date()]

    def guardar(self, turno):
        self._turnos.append(turno)

    def por_laboratorio(self, laboratorio_id, desde, hasta):
        return [t for t in self._turnos
                if t.laboratorio_id == laboratorio_id
                and desde <= t.franja.inicio < hasta]


reloj_turnos = RelojMock()
repo_asistentes = RepositorioAsistentesMock()
repo_turnos = RepositorioTurnosMock(reloj_turnos)
asignar_turno_service = AsignarTurno(repo_asistentes, repo_turnos, reloj_turnos)


# Helpers de serialización
def _minutos_semana(asistente_id: str, fecha: datetime) -> int:
    lunes = fecha.date() - timedelta(days=fecha.weekday())
    inicio = datetime.combine(lunes, time.min, tzinfo=HORA_CR_TURNO)
    fin = inicio + timedelta(days=7)
    return sum(t.franja.minutos for t in repo_turnos.del_asistente(asistente_id, inicio, fin))


def _turno_to_dict(t: Turno) -> dict:
    meta = repo_asistentes.meta(t.asistente_id) if t.asistente_id else {"name": ""}
    return {
        "id": str(t.id),
        "laboratorio_id": t.laboratorio_id,
        "asistente_id": t.asistente_id,
        "asistente_nombre": meta["name"] if t.asistente_id else "",
        "fecha": t.franja.inicio.strftime("%Y-%m-%d"),
        "hora_inicio": t.franja.inicio.strftime("%H:%M"),
        "hora_fin": t.franja.fin.strftime("%H:%M"),
        "aceptado_fuera_de_disponibilidad": bool(t.aceptacion),
    }


# ============================================================
# ENDPOINTS — Reservar máquina (los que ya tenías)
# ============================================================

@app.get("/api/maquinas")
def obtener_maquinas():
    return list(repo_reservas.maquinas.values())


@app.get("/api/zonas")
def obtener_zonas():
    return sorted({m["zone"] for m in repo_reservas.maquinas.values()})


class ReservaRequest(BaseModel):
    estudiante_id: str
    laboratorio_id: str
    maquina_id: str
    inicio: str
    fin: str


@app.post("/api/reservar")
def reservar(req: ReservaRequest):
    try:
        inicio = datetime.fromisoformat(req.inicio).replace(tzinfo=HORA_CR_RESERVA)
        fin = datetime.fromisoformat(req.fin).replace(tzinfo=HORA_CR_RESERVA)
        franja = FranjaReserva(inicio, fin)
        resultado = facade_reservas.reservar(req.estudiante_id, req.laboratorio_id, req.maquina_id, franja)
        if req.maquina_id in repo_reservas.maquinas:
            repo_reservas.maquinas[req.maquina_id]["status"] = "Ocupada"
        return {"status": "ok", "data": resultado}
    except ErrorReserva as e:
        return {"status": "error", "mensaje": str(e)}
    except Exception as e:
        return {"status": "error", "mensaje": f"Error inesperado: {e}"}


# ============================================================
# ENDPOINTS — Asignar turno (nuevos)
# ============================================================

@app.get("/api/laboratorios")
def listar_laboratorios():
    return _LABORATORIOS


@app.get("/api/asistentes")
def listar_asistentes(laboratorio_id: str):
    fecha_ref = reloj_turnos.ahora()
    resultado = []
    for a in repo_asistentes.listar_por_laboratorio(laboratorio_id):
        meta = repo_asistentes.meta(a.id)
        resultado.append({
            "id": a.id,
            "name": meta["name"],
            "category": meta["category"],
            "labIds": sorted(a.laboratorios),
            "status": "Activo" if a.activo else "Inactivo",
            "weeklyCapHours": a.tope_semanal_minutos // 60,
            "assignedHoursThisWeek": _minutos_semana(a.id, fecha_ref) // 60,
            "disponibilidad": [
                {"dia": b.dia, "inicio": b.inicio.strftime("%H:%M"), "fin": b.fin.strftime("%H:%M")}
                for b in a.disponibilidad
            ],
        })
    return resultado


@app.get("/api/turnos")
def listar_turnos(laboratorio_id: str, desde: str, hasta: str):
    d_ini = datetime.fromisoformat(desde).replace(tzinfo=HORA_CR_TURNO)
    d_fin = datetime.fromisoformat(hasta).replace(tzinfo=HORA_CR_TURNO) + timedelta(days=1)
    return [_turno_to_dict(t) for t in repo_turnos.por_laboratorio(laboratorio_id, d_ini, d_fin)]


class AsignarTurnoRequest(BaseModel):
    coordinador_id: str = "coord-soporte-1"
    rol: str = "soporte"                      # "soporte" | "laboratorio"
    laboratorio_id: str
    asistente_id: str
    fecha: str                                # "YYYY-MM-DD"
    hora_inicio: str                          # "HH:MM"
    hora_fin: str                             # "HH:MM"
    acepto_fuera_disponibilidad: bool = False


@app.post("/api/asignar-turno")
def asignar_turno(req: AsignarTurnoRequest):
    try:
        fecha = datetime.strptime(req.fecha, "%Y-%m-%d").date()
        inicio = datetime.combine(fecha, datetime.strptime(req.hora_inicio, "%H:%M").time(), tzinfo=HORA_CR_TURNO)
        fin    = datetime.combine(fecha, datetime.strptime(req.hora_fin, "%H:%M").time(), tzinfo=HORA_CR_TURNO)
        franja = FranjaTurno(inicio, fin)

        if req.rol == "laboratorio":
            coordinador = Coordinador(req.coordinador_id, Rol.LABORATORIO, req.laboratorio_id)
        else:
            coordinador = Coordinador(req.coordinador_id, Rol.SOPORTE)

        turno = asignar_turno_service.ejecutar(
            coordinador, req.laboratorio_id, req.asistente_id, franja,
            asistente_acepto=req.acepto_fuera_disponibilidad,
        )
        return {"status": "ok", "data": _turno_to_dict(turno)}
    except ErrorAsignacion as e:
        return {"status": "error", "mensaje": str(e)}
    except Exception as e:
        return {"status": "error", "mensaje": f"Error inesperado: {e}"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)