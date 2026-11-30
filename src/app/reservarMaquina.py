from collections.abc import Iterable
from datetime import datetime, timedelta
from typing import Protocol
from uuid import uuid4

from ..reservas import ErrorReserva, Franja, Maquina, Reserva, EstadoMaquina, EstadoReserva, ReservaActiva

class RepositorioReservas(Protocol):
    
    def del_estudiante_semana(
        self, 
        estudiante_id: str,
        desde: datetime,
        hasta: datetime
    ) -> Iterable[Reserva]: ...

    def activas_del_estudiante(self, estudiante_id: str) -> Iterable[Reserva]: ...

    def de_maquina_franja(
        self,
        maquina_id: str,
        franja: Franja,
    ) -> Iterable[Reserva]: ...

    def guardar(self, reserva: Reserva) -> None: 
        ...


class RepositorioTurnos(Protocol):

    def hay_turno_en_franja(
        self,
        laboratorio_id: str,
        franja: Franja,
    ) -> bool: ...


class RepositorioMaquinas(Protocol):
    def obtener(self, maquina_id: str) -> Maquina | None:
        ...
    

class Reloj(Protocol):
    def ahora(self) -> datetime:
        ...


class ReservaFacade:
    """Punto de entrada único para este caso de uso de Reservar una máquina."""

    def __init__(
        self,
        reservas: RepositorioReservas,
        turnos: RepositorioTurnos,
        maquinas: RepositorioMaquinas,
        reloj: Reloj,
    ) -> None:
        self._reservas = reservas
        self._turnos = turnos
        self._maquinas = maquinas
        self._reloj = reloj
    
    def reservar(
        self,
        estudiante_id: str,
        laboratorio_id: str,
        maquina_id: str,
        franja: Franja,
    ) -> dict:
        
        # Se verifica el turno del asistente
        if not self.verificarTurnoAsistente(laboratorio_id, franja):
            raise ErrorReserva("Laboratorio cerrado o sin máquinas")
        
        # Se verifica que la máquina esté disponible en esa franja
        if not self.seleccionarMaquina(maquina_id, laboratorio_id, franja):
            raise ErrorReserva("La máquina seleccionada no está disponible")

        # Se realizan las validaciones de las reglas de negocio
        if self.verificarReservaActiva(estudiante_id, franja):
            raise ErrorReserva("Ya tienes una reserva activa")
        
        # Se verifica que no un estudiante no tenga más de 6 horas reservadas en una semana
        if self.verificarHorasSemanales(estudiante_id, franja):
            raise ErrorReserva("Superaste las 6 horas semanales")

        # Se crea la reserva si todo está bien
        reserva = self.crearReserva(estudiante_id, maquina_id, franja) 

        return self.generarComprobante(reserva, maquina_id)
    

    def verificarTurnoAsistente(self, laboratorio_id: str, franja) -> bool:
        """Función para asegurarse que el laboratorio esté abierto en la franja solicitada."""
        return self._turnos.hay_turno_en_franja(laboratorio_id, franja)
    
    def seleccionarMaquina(
        self, 
        maquina_id: str,
        laboratorio_id: str,
        franja: Franja 
    ) -> bool:
        """Función para asegurarse que la máquina exista, esté disponible y se encuentre reservada."""
        maquina = self._maquinas.obtener(maquina_id)

        if maquina is None or maquina.estado is not EstadoMaquina.DISPONIBLE:
            return False
        
        if maquina.laboratorio_id != laboratorio_id:
            return False
        
        # Se valida que la máquina no tenga otra reserva en esa franja
        reservas = self._reservas.de_maquina_franja(maquina_id, franja)
        for r in reservas:
            if r.estado.esta_activa():
                return False
        return True

    def verificarReservaActiva(self, estudiante_id: str, franja: Franja) -> bool:
        """Función para comprobar si el estudiante ya cuenta con una reserva activa."""
        reservas_activas = self._reservas.activas_del_estudiante(estudiante_id)
        
        for reserva in reservas_activas:
            if reserva.estado.esta_activa():
                return True
        return False
    
    def verificarHorasSemanales(self, estudiante_id: str, franja: Franja) -> bool:
        """Función para comprobar si el estudiante supera las 6 horas semanales."""
        reservas_semana = self._reservas_del_estudiante(estudiante_id, franja)

        minutos_usados = 0
        for reserva in reservas_semana:
            minutos_usados += reserva.franja.minutos
        
        minutos_totales = minutos_usados + franja.minutos
        supera_el_limite = minutos_totales > 360

        return supera_el_limite
    
    def crearReserva(
        self, estudiante_id: str, maquina_id: str, franja: Franja
    ) -> Reserva:
        """Se crea y guarda la reserva"""
        reserva = Reserva(
            uuid4(),
            estudiante_id,
            maquina_id,
            franja,
            ReservaActiva(),
        )
        self._reservas.guardar(reserva)
        return reserva
    
    def generarComprobante(self, reserva: Reserva, maquina_id: str) -> dict:
        """Se genera el comprobante que se le muestra al estudiante."""
        return {
            "idReserva": str(reserva.id),
            "maquina": maquina_id,
            "inicio": reserva.franja.inicio.strftime("%Y-%m-%d %H:%M"),
            "fin": reserva.franja.fin.strftime("%Y-%m-%d %H:%M"),
            "mensaje": "Reserva creada de forma exitosa"
        }
    
    def _reservas_del_estudiante(
        self, estudiante_id: str, franja: Franja
    ) -> Iterable[Reserva]:
        """Se obtienen las reservas del estudiante en la semana de la franja."""
        lunes = franja.inicio.date() - timedelta(days = franja.inicio.weekday())
        
        inicio_semana = datetime.combine(
            lunes, franja.inicio.time().min, tzinfo = franja.inicio.tzinfo
        )
        fin_semana = inicio_semana + timedelta(days = 7)

        return self._reservas.del_estudiante_semana(
            estudiante_id, inicio_semana, fin_semana
        )