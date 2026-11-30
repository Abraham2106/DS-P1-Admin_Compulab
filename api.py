# Se realizaron cambios con respecto al commit 6e9fa4f ya que su comportamiento
# debia ser el del cierre del mes del documento: tarifa por categoria, marcas
# incompletas informadas, y entrega a Planilla y notificacion a Soporte.

from fastapi import FastAPI, HTTPException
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

import io
from copy import deepcopy
from threading import Lock
from decimal import Decimal
from fastapi.responses import StreamingResponse

from src.app.cerrarMes import (
    CierreFacade,
    ErrorCierre,
    Marca,
    RepositorioMarcas,
    RepositorioAsistentes as RepositorioAsistentesCierre,
    RepositorioTarifas,
    RepositorioCierres,
    Reloj as RelojCierre,
)

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
)


# Clase de Repositorio de ReservasMock para el CU de Reservar una máquina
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

    def hay_turno_en_franja(self, laboratorio_id, franja):
        return any(t.habilita_reservas and t.franja.inicio <= franja.inicio
                   and franja.fin <= t.franja.fin
                   for t in repo_turnos.del_laboratorio(laboratorio_id, franja))
    def obtener(self, maquina_id):
        m = self.maquinas.get(maquina_id)
        if m is None: return None
        estado = EstadoMaquina.DISPONIBLE if m["status"] == "Disponible" else EstadoMaquina.FUERA_DE_SERVICIO
        return Maquina(m["id"], m["laboratorio_id"], estado)
    def de_maquina_franja(self, maquina_id, franja):
        return [r for r in self.reservas if r.maquina_id == maquina_id
                and r.franja.inicio < franja.fin and franja.inicio < r.franja.fin]
    def del_estudiante_semana(self, estudiante_id, desde, hasta):
        return [r for r in self.reservas if r.estudiante_id == estudiante_id
                and desde <= r.franja.inicio < hasta]
    def activas_del_estudiante(self, estudiante_id):
        return [r for r in self.reservas if r.estudiante_id == estudiante_id
                and r.estado.esta_activa()]
    def guardar(self, reserva): self.reservas.append(reserva)
    def ahora(self): return datetime.now(HORA_CR_RESERVA)

repo_reservas = RepositorioReservasMock()
facade_reservas = ReservaFacade(repo_reservas, repo_reservas, repo_reservas, repo_reservas)


# CU de Asignar turno a un asistente

# Nombre y categoría del asistente como mocks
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
                id="asist-01", activo=True, categoria="A",
                tope_semanal_minutos=20 * 60,
                laboratorios=frozenset({"lab-01", "lab-02"}),
                disponibilidad=(
                    BloqueDisponible(0, time(7), time(13)),
                    BloqueDisponible(2, time(7), time(13)),
                    BloqueDisponible(4, time(7), time(13)),
                ),
            ),
            "asist-02": Asistente(
                id="asist-02", activo=True, categoria="A",
                tope_semanal_minutos=15 * 60,
                laboratorios=frozenset({"lab-01"}),
                disponibilidad=(
                    BloqueDisponible(1, time(13), time(19)),
                    BloqueDisponible(3, time(13), time(19)),
                ),
            ),
            "asist-03": Asistente(
                id="asist-03", activo=True, categoria="B",
                tope_semanal_minutos=20 * 60,
                laboratorios=frozenset({"lab-03", "lab-04"}),
                disponibilidad=(
                    BloqueDisponible(0, time(7), time(12)),
                    BloqueDisponible(5, time(9), time(15)),
                ),
            ),
            "asist-04": Asistente(
                id="asist-04", activo=False, categoria="B",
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
        # Se retornan todos los del mismo día, el CU filtra por traslape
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


# Helpers de la serialización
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

# Mocks del caso de uso de Cerrar el mes

class RelojCierreMock:
    def ahora(self):
        # Se simula que "hoy" es 1 de diciembre de 2026 (cierra noviembre)
        # En producción, el reloj se reemplaza por el del sistema
        return datetime(2026, 12, 1, 0, 0, tzinfo=HORA_CR_TURNO)

class RepositorioMarcasMock:
    def __init__(self):
        self._marcas = [
            Marca(
                asistente_id="asist-01",
                inicioTurno=datetime(2026, 11, 3, 8, 0, tzinfo=HORA_CR_TURNO),
                entrada=datetime(2026, 11, 3, 8, 0, tzinfo=HORA_CR_TURNO),
                salida=datetime(2026, 11, 3, 11, 0, tzinfo=HORA_CR_TURNO),
            ),
            Marca(
                asistente_id="asist-01",
                inicioTurno=datetime(2026, 11, 4, 14, 0, tzinfo=HORA_CR_TURNO),
                entrada=datetime(2026, 11, 4, 14, 0, tzinfo=HORA_CR_TURNO),
                salida=datetime(2026, 11, 4, 17, 0, tzinfo=HORA_CR_TURNO),
            ),
            Marca(
                asistente_id="asist-02",
                inicioTurno=datetime(2026, 11, 7, 9, 0, tzinfo=HORA_CR_TURNO),
                entrada=datetime(2026, 11, 7, 9, 0, tzinfo=HORA_CR_TURNO),
                salida=datetime(2026, 11, 7, 12, 0, tzinfo=HORA_CR_TURNO),
            ),
            Marca(
                asistente_id="asist-02",
                inicioTurno=datetime(2026, 11, 10, 18, 0, tzinfo=HORA_CR_TURNO),
                entrada=datetime(2026, 11, 10, 18, 0, tzinfo=HORA_CR_TURNO),
                salida=datetime(2026, 11, 10, 20, 0, tzinfo=HORA_CR_TURNO),
            ),
        ]

    def periodo(self, desde, hasta):
        return [
            m for m in self._marcas
            if desde <= m.inicioTurno < hasta
        ]

class RepositorioAsistentesCierreMock:
    def __init__(self, repo_asistentes):
        self._repo = repo_asistentes

    def obtener(self, asistente_id, fecha):
        return self._repo.obtener(asistente_id, fecha)


class RepositorioTarifasMock:
    def __init__(self):
        # Tarifa por hora de cada categoría
        self._tarifas = {"A": Decimal("2450"), "B": Decimal("2800")}

    def tarifaPorHora(self, categoria, fecha):
        return self._tarifas.get(categoria)

    def extras(self, fecha):
        # Se agrega un 25% de recargo
        return Decimal("0.25")


class RepositorioCierresMock:
    def __init__(self):
        self._cerrados = {}
        self._lock = Lock()

    def mesCerrado(self, mes):
        return mes in self._cerrados

    def guardar(self, mes, resultado):
        with self._lock:
            if mes in self._cerrados:
                raise ErrorCierre(f"El mes {mes} ya fue cerrado.")
            self._cerrados[mes] = deepcopy(resultado)


class PlanillaYNotificadorMock:
    def __init__(self):
        self.entregas = []
        self.notificaciones = []

    def entregarPlanilla(self, resultado):
        self.entregas.append(deepcopy(resultado))

    def notificarCierre(self, resultado):
        self.notificaciones.append(deepcopy(resultado))


reloj_cierre = RelojCierreMock()
repo_marcas = RepositorioMarcasMock()
repo_asistentes_cierre = RepositorioAsistentesCierreMock(repo_asistentes)
repo_tarifas = RepositorioTarifasMock()
repo_cierres = RepositorioCierresMock()

cierre_facade = CierreFacade(
    marcas=repo_marcas,
    asistentes=repo_asistentes_cierre,
    tarifas=repo_tarifas,
    cierres=repo_cierres,
    planilla=PlanillaYNotificadorMock(),
    notificador=PlanillaYNotificadorMock(),
    reloj=reloj_cierre,
)

# Endpoints del CU de Reservar una máquina

@app.get("/api/maquinas")
def obtener_maquinas(inicio: str | None = None, fin: str | None = None):
    maquinas = [dict(m) for m in repo_reservas.maquinas.values()]
    if inicio is None and fin is None:
        return maquinas
    if inicio is None or fin is None:
        raise HTTPException(400, "Indique inicio y fin")
    try:
        franja = FranjaReserva(datetime.fromisoformat(inicio).replace(tzinfo=HORA_CR_RESERVA),
                              datetime.fromisoformat(fin).replace(tzinfo=HORA_CR_RESERVA))
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    for m in maquinas:
        if m["status"] == "Disponible" and any(r.estado.esta_activa()
                for r in repo_reservas.de_maquina_franja(m["id"], franja)):
            m["status"] = "Ocupada"
    return maquinas

@app.get("/api/zonas")
def obtener_zonas():
    return sorted({m["zone"] for m in repo_reservas.maquinas.values()})

class ReservaRequest(BaseModel):
    estudiante_id: str
    laboratorio_id: str
    maquina_id: str
    inicio: str
    fin: str

@app.get("/api/turnos/franja")
def hay_turno_en_franja(laboratorio_id: str, inicio: str, fin: str):
    """Se indica si existe un turno de asistente que cubra la franja solicitada."""
    from datetime import datetime as _dt
    inicio_dt = _dt.fromisoformat(inicio).replace(tzinfo=HORA_CR_TURNO)
    fin_dt = _dt.fromisoformat(fin).replace(tzinfo=HORA_CR_TURNO)
    franja = FranjaTurno(inicio_dt, fin_dt)
    return {"abierto": repo_reservas.hay_turno_en_franja(laboratorio_id, franja)}

@app.get("/api/reservas/estudiante/{estudiante_id}/semana")
def reservas_semana_estudiante(estudiante_id: str, fecha: str):
    """Se retornan las reservas activas del estudiante en la semana de la fecha dada."""
    from datetime import datetime as _dt
    ref = _dt.fromisoformat(fecha).replace(tzinfo=HORA_CR_RESERVA)
    lunes = ref.date() - timedelta(days=ref.weekday())
    inicio = _dt.combine(lunes, time.min, tzinfo=HORA_CR_RESERVA)
    fin = inicio + timedelta(days=7)
    reservas = list(repo_reservas.del_estudiante_semana(estudiante_id, inicio, fin))
    minutos = sum(r.franja.minutos for r in reservas)
    return {
        "activas": [
            {
                "id": str(r.id),
                "maquina_id": r.maquina_id,
                "inicio": r.franja.inicio.strftime("%Y-%m-%dT%H:%M"),
                "fin": r.franja.fin.strftime("%Y-%m-%dT%H:%M"),
            }
            for r in repo_reservas.activas_del_estudiante(estudiante_id)
        ],
        "minutos_usados": minutos,
        "horas_usadas": minutos / 60,
    }

@app.post("/api/reservar")
def reservar(req: ReservaRequest):
    try:
        inicio = datetime.fromisoformat(req.inicio).replace(tzinfo=HORA_CR_RESERVA)
        fin = datetime.fromisoformat(req.fin).replace(tzinfo=HORA_CR_RESERVA)
        franja = FranjaReserva(inicio, fin)
        resultado = facade_reservas.reservar(req.estudiante_id, req.laboratorio_id, req.maquina_id, franja)
        return {"status": "ok", "data": resultado}
    except ErrorReserva as e:
        return {"status": "error", "mensaje": str(e)}
    except Exception as e:
        return {"status": "error", "mensaje": f"Error inesperado: {e}"}


# Endpoints del CU de Asignar un turno a un asistente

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
    rol: str = "soporte"
    laboratorio_id: str
    asistente_id: str
    fecha: str
    hora_inicio: str
    hora_fin: str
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


# Endpoints del CU de Cerrar el mes

@app.get("/api/cierre/periodo")
def obtener_periodo():
    """Se devuelve el mes que se cerraría si se ejecuta ahora mismo."""
    desde, hasta = cierre_facade.periodoACerrar()
    mes = desde.strftime("%Y-%m")
    ya_cerrado = repo_cierres.mesCerrado(mes)
    return {
        "mes": mes,
        "ya_cerrado": ya_cerrado,
        "desde": desde.strftime("%Y-%m-%d"),
        "hasta": hasta.strftime("%Y-%m-%d"),
    }


@app.get("/api/cierre/preview")
def preview_cierre():
    """Se calcula el cierre sin guardarlo, para poder mostrar la tabla antes de confirmar)."""
    try:
        desde, hasta = cierre_facade.periodoACerrar()
        mes = desde.strftime("%Y-%m")
        if repo_cierres.mesCerrado(mes):
            return {"status": "error", "mensaje": f"El mes {mes} ya fue cerrado."}
        pagos, incidencias = cierre_facade.consolidarPagos(desde, hasta)
        resultado = cierre_facade.generarResultado(mes, pagos, incidencias)
        return {
            "status": "ok",
            "data": {
                "mes": resultado["mes"],
                "pagos": [
                    {
                        "asistente_id": p["asistente_id"],
                        "horasPagadas": str(p["horasPagadas"]),
                        "horasSinPaga": str(p["horasSinPaga"]),
                        "monto": str(p["monto"]),
                    }
                    for p in resultado["pagos"]
                ],
                "total": str(resultado["total"]),
                "horasSinPaga": [p["asistente_id"] for p in resultado["horasSinPaga"]],
                "incidencias": resultado["incidencias"],
            },
        }
    except ErrorCierre as e:
        return {"status": "error", "mensaje": str(e)}
    except Exception as e:
        return {"status": "error", "mensaje": f"Error inesperado: {e}"}


@app.post("/api/cierre/ejecutar")
def ejecutar_cierre():
    """Se ejecuta el cierre definitivo. Guardando el resultado y retornando el CSV."""
    try:
        resultado = cierre_facade.cerrar()
        return {
            "status": "ok",
            "data": {
                "mes": resultado["mes"],
                "total": str(resultado["total"]),
                "archivo": resultado["archivo"],
                "advertencias": resultado["advertencias"],
            },
        }
    except ErrorCierre as e:
        return {"status": "error", "mensaje": str(e)}
    except Exception as e:
        return {"status": "error", "mensaje": f"Error inesperado: {e}"}


@app.get("/api/cierre/descargar/{mes}")
def descargar_csv(mes: str):
    """Se retorna el CSV del cierre de un mes ya cerrado."""
    if not repo_cierres.mesCerrado(mes):
        return {"status": "error", "mensaje": f"El mes {mes} no ha sido cerrado."}
    resultado = repo_cierres._cerrados[mes]
    contenido = resultado["archivo"]["contenido"]
    buffer = io.BytesIO(contenido.encode("utf-8"))
    buffer.seek(0)
    return StreamingResponse(
        buffer,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{resultado["archivo"]["nombre"]}"'},
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)