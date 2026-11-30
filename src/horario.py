# Se realizaron cambios con respecto al commit e957efa ya que su comportamiento
# debia ser el del enunciado (B.3) y el catalogo de clases: atributos privados
# e invariantes verificadas en el constructor.

from datetime import datetime, time, timedelta, timezone
from enum import Enum
from uuid import UUID


HORA_COSTA_RICA = timezone(timedelta(hours=-6))


def solo_lectura(*nombres):
    """Expone cada atributo privado _nombre como propiedad de solo lectura."""
    def decorar(clase):
        for nombre in nombres:
            setattr(clase, nombre, property(lambda self, privado="_" + nombre: getattr(self, privado)))
        return clase
    return decorar


class ErrorAsignacion(ValueError):
    """Una solicitud de turno incumple una regla del horario."""


class Rol(Enum):
    LABORATORIO = "coordinador de laboratorio"
    SOPORTE = "coordinador de soporte"


@solo_lectura("id", "rol", "laboratorio_id")
class Coordinador:
    def __init__(self, id: str, rol: Rol, laboratorio_id: str | None = None) -> None:
        if not id or (rol is Rol.LABORATORIO) != bool(laboratorio_id):
            raise ErrorAsignacion("El coordinador de laboratorio tiene un laboratorio; el de soporte, ninguno.")
        self._id, self._rol, self._laboratorio_id = id, rol, laboratorio_id

    def puede_asignar(self, laboratorio_id: str) -> bool:
        return self._rol is Rol.SOPORTE or (
            self._rol is Rol.LABORATORIO and self._laboratorio_id == laboratorio_id
        )


@solo_lectura("inicio", "fin")
class Franja:
    def __init__(self, inicio: datetime, fin: datetime) -> None:
        if inicio.utcoffset() is None or fin.utcoffset() is None:
            raise ErrorAsignacion("Indica la zona horaria de la franja.")
        inicio = inicio.astimezone(HORA_COSTA_RICA)
        fin = fin.astimezone(HORA_COSTA_RICA)
        if fin <= inicio or fin.date() != inicio.date():
            raise ErrorAsignacion("El fin debe ser posterior al inicio, el mismo dia.")
        if any(valor.second or valor.microsecond for valor in (inicio, fin)):
            raise ErrorAsignacion("Indica el inicio y el fin en minutos enteros.")
        self._inicio, self._fin = inicio, fin

    @property
    def minutos(self) -> int:
        return (self._fin - self._inicio) // timedelta(minutes=1)

    def se_traslapa(self, otra: "Franja") -> bool:
        return self._inicio < otra.fin and otra.inicio < self._fin

    def __eq__(self, otra: object) -> bool:
        return isinstance(otra, Franja) and (self._inicio, self._fin) == (otra.inicio, otra.fin)

    def __hash__(self) -> int:
        return hash((self._inicio, self._fin))


@solo_lectura("dia", "inicio", "fin")
class BloqueDisponible:
    def __init__(self, dia: int, inicio: time, fin: time) -> None:  # Lunes = 0, domingo = 6.
        if not 0 <= dia <= 6 or fin <= inicio:
            raise ValueError("El bloque de disponibilidad no es valido.")
        self._dia, self._inicio, self._fin = dia, inicio, fin


@solo_lectura("id", "activo", "tope_semanal_minutos", "laboratorios", "disponibilidad", "categoria")
class Asistente:
    def __init__(
        self, id: str, activo: bool, tope_semanal_minutos: int, laboratorios: frozenset[str],
        disponibilidad: tuple[BloqueDisponible, ...], categoria: str | None = None,
    ) -> None:
        if not id or tope_semanal_minutos <= 0 or not laboratorios:
            raise ValueError("El asistente necesita id, un tope mayor que cero y al menos un laboratorio.")
        self._id, self._activo, self._tope_semanal_minutos = id, activo, tope_semanal_minutos
        self._laboratorios, self._disponibilidad = frozenset(laboratorios), tuple(disponibilidad)
        self._categoria = categoria  # la asigna el coordinador de soporte; define la tarifa

    def esta_disponible(self, franja: Franja) -> bool:
        hasta = franja.inicio.time()
        bloques = sorted(self._disponibilidad, key=lambda bloque: bloque.inicio)
        for bloque in bloques:
            if bloque.dia == franja.inicio.weekday() and bloque.inicio <= hasta:
                hasta = max(hasta, bloque.fin)
        return hasta >= franja.fin.time()


@solo_lectura("coordinador_id", "registrada_en")
class Aceptacion:
    def __init__(self, coordinador_id: str, registrada_en: datetime) -> None:
        self._coordinador_id, self._registrada_en = coordinador_id, registrada_en


@solo_lectura("id", "laboratorio_id", "franja", "asistente_id", "aceptacion")
class Turno:
    def __init__(
        self, id: UUID, laboratorio_id: str, franja: Franja, asistente_id: str | None,
        aceptacion: Aceptacion | None = None,
    ) -> None:
        if not laboratorio_id or not isinstance(franja, Franja):
            raise ErrorAsignacion("El turno necesita un laboratorio y una franja valida.")
        self._id, self._laboratorio_id, self._franja = id, laboratorio_id, franja
        self._asistente_id, self._aceptacion = asistente_id, aceptacion

    @property
    def habilita_reservas(self) -> bool:
        return self._asistente_id is not None

    def dejar_pendiente(self) -> "Turno":
        return Turno(self._id, self._laboratorio_id, self._franja, None)
