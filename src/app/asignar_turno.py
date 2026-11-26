from collections.abc import Iterable
from datetime import datetime, time, timedelta
from typing import Protocol
from uuid import uuid4

from ..horario import Aceptacion, Asistente, Coordinador, ErrorAsignacion, Franja, Turno


class RepositorioAsistentes(Protocol):
    def obtener(self, asistente_id: str, fecha: datetime) -> Asistente | None: ...


class RepositorioTurnos(Protocol):
    def del_asistente(
        self, asistente_id: str, desde: datetime, hasta: datetime
    ) -> Iterable[Turno]: ...

    def del_laboratorio(self, laboratorio_id: str, franja: Franja) -> Iterable[Turno]: ...

    def guardar(self, turno: Turno) -> None: ...


class Reloj(Protocol):
    def ahora(self) -> datetime: ...


class AsignarTurno:
    def __init__(
        self, asistentes: RepositorioAsistentes, turnos: RepositorioTurnos, reloj: Reloj
    ) -> None:
        self._asistentes = asistentes
        self._turnos = turnos
        self._reloj = reloj

    def ejecutar(
        self,
        coordinador: Coordinador,
        laboratorio_id: str,
        asistente_id: str,
        franja: Franja,
        *,
        asistente_acepto: bool = False,
    ) -> Turno:
        if not coordinador.puede_asignar(laboratorio_id):
            raise ErrorAsignacion("Sin permiso para este laboratorio.")

        ahora = self._reloj.ahora()
        if franja.inicio < ahora:
            raise ErrorAsignacion("La hora de inicio ya paso.")

        asistente = self._asistentes.obtener(asistente_id, franja.inicio)
        if asistente is None or not asistente.activo:
            raise ErrorAsignacion("Asistente inactivo o no encontrado.")
        if laboratorio_id not in asistente.laboratorios:
            raise ErrorAsignacion("El asistente no declaró ese laboratorio.")

        lunes = franja.inicio.date() - timedelta(days=franja.inicio.weekday())
        inicio_semana = datetime.combine(lunes, time.min, tzinfo=franja.inicio.tzinfo)
        fin_semana = inicio_semana + timedelta(days=7)
        asignados = 0
        for turno in self._turnos.del_asistente(asistente.id, inicio_semana, fin_semana):
            if turno.franja.se_traslapa(franja):
                raise ErrorAsignacion(f"Otro turno del asistente se traslapa ({turno.id}).")
            asignados += turno.franja.minutos

        if asignados + franja.minutos > asistente.tope_semanal_minutos:
            raise ErrorAsignacion(
                f"Supera el tope semanal de {asistente.tope_semanal_minutos} min "
                f"({asignados} min ya asignados)."
            )

        aceptacion = None
        if not asistente.esta_disponible(franja):
            if not asistente_acepto:
                raise ErrorAsignacion("Fuera de disponibilidad. Falta la aceptacion del asistente.")
            aceptacion = Aceptacion(coordinador.id, ahora)

        for turno in self._turnos.del_laboratorio(laboratorio_id, franja):
            if turno.franja.se_traslapa(franja):
                raise ErrorAsignacion(f"El laboratorio esta ocupado en esa franja ({turno.id}).")

        turno = Turno(uuid4(), laboratorio_id, franja, asistente.id, aceptacion)
        self._turnos.guardar(turno)
        return turno
