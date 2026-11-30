""" Pruebas del caso de uso de Reservar una máquina.

Nota de transparencia: Para estructurar estas pruebas se utilizó asistencia de IA
a partir del contrato y la trazabilidad del caso de uso.
El código se revisó y se comprendió, donde cada prueba verifica una postcondición
o extensión documentada.

Se usan dobles de prueba por medio de DatosEnMemoria para poder simular los repositorios y el reloj,
sin tener que utilizar una base de datos real.
"""

import unittest
from datetime import datetime
from uuid import uuid4

from src.reservas import (
    HORA_COSTA_RICA,
    ErrorReserva,
    Franja,
    Maquina,
    Reserva,
    EstadoMaquina,
    ReservaActiva,
    ReservaCancelada,
)

from src.app.reservarMaquina import ReservaFacade

def hora(valor, dia = 30):
    """Para crear datetimes en hora de Costa Rica."""
    return datetime(2026, 11, dia, valor, tzinfo = HORA_COSTA_RICA)

class DatosEnMemoria:
    """Los dobles de prueba que simulan los repositorios y el reloj."""

    def __init__(self):
        self.maquinas = {
            "maq-1": Maquina("maq-1", "lab-a", EstadoMaquina.DISPONIBLE),
            "maq-2": Maquina("maq-2", "lab-a", EstadoMaquina.DISPONIBLE),
        }
        self.reservas = []
        self.turno_abierto = True
    
    def ahora(self):
        return hora(7)
    
    def obtener(self, maquina_id):
        return self.maquinas.get(maquina_id)
    
    def hay_turno_en_franja(self, laboratorio_id, franja):
        return self.turno_abierto and laboratorio_id == "lab-a"
    
    def del_estudiante_semana(self, estudiante_id, desde, hasta):
        return [
            r for r in self.reservas
            if r.estudiante_id == estudiante_id and desde <= r.franja.inicio < hasta
        ]
    
    def activas_del_estudiante(self, estudiante_id):
        return [r for r in self.reservas if r.estudiante_id == estudiante_id and r.estado.esta_activa()]

    def de_maquina_franja(self, maquina_id, franja):
        return [
            r for r in self.reservas
            if r.maquina_id == maquina_id and r.franja.inicio < franja.fin and franja.inicio < r.franja.fin
        ]
    
    def guardar(self, reserva):
        self.reservas.append(reserva)
    
class TestReservarMaquina(unittest.TestCase):

    def setUp(self):
        self.datos = DatosEnMemoria()
        self.caso = ReservaFacade(self.datos, self.datos, self.datos, self.datos)
    
    def reservar(self, inicio = 8, fin = 10, estudiante = "est-1", maquina = "maq-1"):
        return self.caso.reservar(
            estudiante, "lab-a", maquina, Franja(hora(inicio), hora(fin))
        )
    
    def existente(self, estudiante, inicio, fin, maquina = "maq-1"):
        r = Reserva(uuid4(), estudiante, maquina, Franja(hora(inicio), hora(fin)), ReservaActiva())
        self.datos.guardar(r)
        return r
    
    def test_2a_sin_turno(self):
        self.datos.turno_abierto = False
        with self.assertRaisesRegex(ErrorReserva, "Laboratorio cerrado"):
            self.reservar()
        self.assertEqual(self.datos.reservas, [])
    
    def test_5a_mas_de_dos_horas(self):
        with self.assertRaisesRegex(ErrorReserva, "2 horas"):
            self.reservar(8, 11)
        self.assertEqual(self.datos.reservas, [])
    
    def test_6a_reserva_activa(self):
        self.existente("est-1", 13, 14)
        with self.assertRaisesRegex(ErrorReserva, "reserva activa"):
            self.reservar()
        self.assertEqual(len(self.datos.reservas), 1)
    
    def test_6a_reserva_activa_en_otra_semana(self):
        from datetime import timedelta
        anterior = hora(8) - timedelta(days=7)
        self.datos.guardar(Reserva(uuid4(), "est-1", "maq-2", Franja(anterior, anterior + timedelta(hours=1)), ReservaActiva()))
        with self.assertRaisesRegex(ErrorReserva, "reserva activa"):
            self.reservar()

    def test_maquina_fuera_de_servicio(self):
        self.datos.maquinas["maq-1"] = Maquina("maq-1", "lab-a", EstadoMaquina.FUERA_DE_SERVICIO)
        with self.assertRaisesRegex(ErrorReserva, "no está disponible"):
            self.reservar()
        self.assertEqual(self.datos.reservas, [])

    def test_maquina_en_otra_franja(self):
        self.reservar()
        self.reservar(10, 12, estudiante="est-2")
        self.assertEqual(len(self.datos.reservas), 2)

    def test_7a_supera_seis_horas(self):
        # Tres reservas de horas, pero canceladas
        for inicio, fin in [(8, 10), (10, 12), (12, 14)]:
            r = Reserva(
                uuid4(), "est-1", "maq-1",
                Franja(hora(inicio), hora(fin)),
                ReservaCancelada(),
            )
            self.datos.guardar(r)
        
        # Nueva reserva de 2 horas más
        with self.assertRaisesRegex(ErrorReserva, "6 horas"):
            self.reservar(14, 16)
        
        self.assertEqual(len(self.datos.reservas), 3)
    
    def test_p1_reserva_creada(self):
        comprobante = self.reservar()
        self.assertEqual(len(self.datos.reservas), 1)
        self.assertIn("idReserva", comprobante)
        self.assertEqual(comprobante["maquina"], "maq-1")
    
    def test_p2_maquina_reservada(self):
        # El est-1 reserva la maq-1 de 8 a 10
        self.reservar()
        with self.assertRaisesRegex(ErrorReserva, "no está disponible"):
            self.reservar(estudiante = "est-2")
        self.assertEqual(len(self.datos.reservas), 1)
    
    def test_p3_horas_actualizadas(self):
        r_cancelada = Reserva(
            uuid4(), "est-1", "maq-1",
            Franja(hora(8), hora(10)),
            ReservaCancelada()
        )
        self.datos.guardar(r_cancelada)

        # Una nueva reserva activa de 2 horas en maq-1
        self.reservar(inicio = 10, fin = 12, maquina = "maq-2")

        # Verificación de que se acumularon 4 horas
        reservas_est = [r for r in self.datos.reservas if r.estudiante_id == "est-1"]
        self.assertEqual(len(reservas_est), 2)
        total_minutos = sum(r.franja.minutos for r in reservas_est)
        self.assertEqual(total_minutos, 240)

if __name__ == "__main__":
    unittest.main()