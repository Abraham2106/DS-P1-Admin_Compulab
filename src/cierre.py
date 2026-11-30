# Se realizaron cambios con respecto al commit f40af5a ya que su comportamiento
# debia ser el del enunciado (B.3) y las extensiones 3a y 3b: Marca es una clase de
# dominio con atributos privados, y una marca incompleta se informa en vez de fallar.

from datetime import datetime

from .horario import HORA_COSTA_RICA, solo_lectura


class ErrorCierre(ValueError):
    pass


@solo_lectura("asistente_id", "inicioTurno", "entrada", "salida")
class Marca:
    """Lo que el asistente realmente trabajo: sus marcas de entrada y salida de un turno."""

    def __init__(self, asistente_id: str, inicioTurno: datetime, entrada: datetime | None,
                 salida: datetime | None) -> None:
        if not asistente_id:
            raise ErrorCierre("La marca debe tener el id de un asistente.")
        for valor in (inicioTurno, entrada, salida):
            if valor is not None and valor.utcoffset() is None:
                raise ErrorCierre("Se debe inicar el horario de la marca")
        self._asistente_id = asistente_id
        self._inicioTurno, self._entrada, self._salida = (
            v.astimezone(HORA_COSTA_RICA) if v else None for v in (inicioTurno, entrada, salida))

    @property
    def incidencia(self) -> str | None:
        """3a / 3b: motivo por el que la marca no se puede pagar, o None si esta completa."""
        if self._entrada is None and self._salida is None:
            return None  # S7: turno no cubierto, sin incidencia de pago
        if self._salida is None:
            return "Entrada sin salida"
        if self._entrada is None:
            return "Salida sin entrada"
        if self._salida <= self._entrada:
            return "Salida anterior a la entrada"
        return None

    @property
    def minutos(self) -> int:
        return 0 if self.incidencia or self._entrada is None or self._salida is None else int((self._salida - self._entrada).total_seconds() // 60)
