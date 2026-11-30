# Se realizaron cambios con respecto al commit 515f3f1 ya que su comportamiento
# debia ser el del enunciado (B.3) y el catalogo de clases: atributos privados
# e invariantes verificadas en el constructor.

from datetime import datetime, timedelta, timezone
from enum import Enum
from uuid import UUID

from .horario import solo_lectura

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


@solo_lectura("inicio", "fin")
class Franja:
    def __init__(self, inicio: datetime, fin: datetime) -> None:
        if inicio.utcoffset() is None or fin.utcoffset() is None:
            raise ErrorReserva("Debes de indicar la zona horaria de la franja.")
        inicio = inicio.astimezone(HORA_COSTA_RICA)
        fin = fin.astimezone(HORA_COSTA_RICA)
        if fin <= inicio:
            raise ErrorReserva("El fin debe de ser posterior al inicio.")
        if fin.date() != inicio.date():
            raise ErrorReserva("La reserva no puede pasar la medianoche")
        if (fin - inicio) > timedelta(hours = 2):
            raise ErrorReserva("La reserva no puede superar las 2 horas.")
        self._inicio, self._fin = inicio, fin

    @property
    def minutos(self) -> int:
        return int((self._fin - self._inicio).total_seconds() // 60)


@solo_lectura("id", "laboratorio_id", "estado")
class Maquina:
    def __init__(self, id: str, laboratorio_id: str, estado: EstadoMaquina = EstadoMaquina.DISPONIBLE) -> None:
        if not isinstance(estado, EstadoMaquina):
            raise ErrorReserva("Estado de máquina inválido.")
        if not id or not laboratorio_id:
            raise ErrorReserva("El id de la máquina y el del laboratorio no pueden estar vacíos.")
        self._id, self._laboratorio_id, self._estado = id, laboratorio_id, estado


@solo_lectura("id", "estudiante_id", "maquina_id", "franja", "estado")
class Reserva:
    def __init__(self, id: UUID, estudiante_id: str, maquina_id: str, franja: Franja, estado: EstadoReserva) -> None:
        if not isinstance(id, UUID) or not isinstance(franja, Franja) or not isinstance(estado, EstadoReserva):
            raise ErrorReserva("Id, franja o estado de reserva inválidos.")
        if not estudiante_id or not maquina_id:
            raise ErrorReserva("El estudiante y la máquina son datos obligatorios.")
        self._id, self._estudiante_id, self._maquina_id = id, estudiante_id, maquina_id
        self._franja, self._estado = franja, estado
