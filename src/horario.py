from dataclasses import dataclass, replace
from datetime import datetime, time, timedelta, timezone
from enum import Enum
from uuid import UUID


HORA_COSTA_RICA = timezone(timedelta(hours=-6))


class ErrorAsignacion(ValueError):
    """Una solicitud de turno incumple una regla del horario."""


class Rol(Enum):
    LABORATORIO = "coordinador de laboratorio"
    SOPORTE = "coordinador de soporte"


@dataclass(frozen=True)
class Coordinador:
    id: str
    rol: Rol
    laboratorio_id: str | None = None

    def puede_asignar(self, laboratorio_id: str) -> bool:
        return self.rol is Rol.SOPORTE or (
            self.rol is Rol.LABORATORIO and self.laboratorio_id == laboratorio_id
        )


@dataclass(frozen=True)
class Franja:
    inicio: datetime
    fin: datetime

    def __post_init__(self) -> None:
        if self.inicio.utcoffset() is None or self.fin.utcoffset() is None:
            raise ErrorAsignacion("Indica la zona horaria de la franja.")
        inicio = self.inicio.astimezone(HORA_COSTA_RICA)
        fin = self.fin.astimezone(HORA_COSTA_RICA)
        if fin <= inicio or fin.date() != inicio.date():
            raise ErrorAsignacion("El fin debe ser posterior al inicio, el mismo dia.")
        if any(valor.second or valor.microsecond for valor in (inicio, fin)):
            raise ErrorAsignacion("Indica el inicio y el fin en minutos enteros.")
        object.__setattr__(self, "inicio", inicio)
        object.__setattr__(self, "fin", fin)

    @property
    def minutos(self) -> int:
        return (self.fin - self.inicio) // timedelta(minutes=1)

    def se_traslapa(self, otra: "Franja") -> bool:
        return self.inicio < otra.fin and otra.inicio < self.fin


@dataclass(frozen=True)
class BloqueDisponible:
    dia: int  # Lunes = 0, domingo = 6.
    inicio: time
    fin: time

    def __post_init__(self) -> None:
        if not 0 <= self.dia <= 6 or self.fin <= self.inicio:
            raise ValueError("El bloque de disponibilidad no es valido.")


@dataclass(frozen=True)
class Asistente:
    id: str
    activo: bool
    tope_semanal_minutos: int
    laboratorios: frozenset[str]
    disponibilidad: tuple[BloqueDisponible, ...]

    def __post_init__(self) -> None:
        if self.tope_semanal_minutos < 0:
            raise ValueError("El tope semanal no puede ser negativo.")

    def esta_disponible(self, franja: Franja) -> bool:
        hasta = franja.inicio.time()
        bloques = sorted(self.disponibilidad, key=lambda bloque: bloque.inicio)
        for bloque in bloques:
            if bloque.dia == franja.inicio.weekday() and bloque.inicio <= hasta:
                hasta = max(hasta, bloque.fin)
        return hasta >= franja.fin.time()


@dataclass(frozen=True)
class Aceptacion:
    coordinador_id: str
    registrada_en: datetime


@dataclass(frozen=True)
class Turno:
    id: UUID
    laboratorio_id: str
    franja: Franja
    asistente_id: str | None
    aceptacion: Aceptacion | None = None

    @property
    def habilita_reservas(self) -> bool:
        return self.asistente_id is not None

    def dejar_pendiente(self) -> "Turno":
        return replace(self, asistente_id=None, aceptacion=None)
