from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from enum import Enum
from uuid import UUID

HORA_COSTA_RICA = timezone(timedelta(hours = -6))

class ErrorReserva(ValueError):
    """Una solicitud de reserva imcumple una regla del negocio."""

class EstadoMaquina(Enum):
    DISPONIBLE = "disponible"
    FUERA_DE_SERVICIO = "fuera_de_servicio"


# Implementación del Patrón de diseño State
class EstadoReserva:
    """Interfaz base para los estados de una reserva."""
    def esta_activa(self) -> bool:
        return False


class ReservaActiva(EstadoReserva):
    def esta_activa(self) -> bool:
        return True


class ReservaCancelada(EstadoReserva):
    pass


class ReservaExpirada(EstadoReserva):
    pass


@dataclass(frozen = True)
class Franja:
    inicio: datetime
    fin: datetime

    def __post_init__(self) -> None:
        if self.inicio.utcoffset() is None or self.fin.utcoffset() is None:
            raise ErrorReserva("Debes de indicar la zona horaria de la franja.")
        
        inicio = self.inicio.astimezone(HORA_COSTA_RICA)
        fin = self.fin.astimezone(HORA_COSTA_RICA)

        if fin <= inicio:
            raise ErrorReserva("El fin debe de ser posterior al inicio.")
        
        if fin.date() != inicio.date():
            raise ErrorReserva("La reserva no puede pasar la medianoche")

        if (fin - inicio) > timedelta(hours = 2):
            raise ErrorReserva("La reserva no puede superar las 2 horas.")

        object.__setattr__(self, "inicio", inicio)
        object.__setattr__(self, "fin", fin)

    @property
    def minutos(self) -> int:
        return int((self.fin - self.inicio).total_seconds() // 60)


@dataclass(frozen = True)
class Maquina:
    id: str
    laboratorio_id: str
    estado: EstadoMaquina  = EstadoMaquina.DISPONIBLE

    def __post_init__(self) -> None:
        if not self.id or not self.laboratorio_id:
            raise ErrorReserva("El id de la máquina y el del laboratorio no pueden estar vacíos.")


@dataclass(frozen = True)
class Reserva:
    id: UUID
    estudiante_id: str
    maquina_id: str
    franja: Franja
    estado: EstadoReserva

    def __post_init__(self) -> None:
        if not self.estudiante_id or not self.maquina_id:
            raise ErrorReserva("El estudiante y la máquina son datos obligatorios.")