"""Pruebas de Asignar turno

Aclaracion: use IA (OpenAI Codex) para armar estas pruebas a partir del
contrato del caso de uso. Cubren permisos, traslapes, el tope semanal y la
disponibilidad. Revise el codigo, entiendo que verifica cada prueba y
puedo explicar por que se acepta o se rechaza un turno.
"""

import unittest
from datetime import datetime, time
from uuid import uuid4

from src.app.asignar_turno import AsignarTurno
from src.horario import (
    HORA_COSTA_RICA,
    Asistente,
    BloqueDisponible,
    Coordinador,
    ErrorAsignacion,
    Franja,
    Rol,
    Turno,
)


def hora(valor, dia=30):
    return datetime(2026, 11, dia, valor, tzinfo=HORA_COSTA_RICA)


class DatosEnMemoria:
    def __init__(self):
        self.asistente = Asistente(
            "ana", True, 240, frozenset({"lab-a", "lab-b"}),
            (BloqueDisponible(0, time(8), time(12)),),
        )
        self.turnos = []

    def ahora(self):
        return hora(7)

    def obtener(self, asistente_id, fecha):
        return self.asistente if asistente_id == self.asistente.id else None

    def del_asistente(self, asistente_id, desde, hasta):
        return [
            turno for turno in self.turnos
            if turno.asistente_id == asistente_id and desde <= turno.franja.inicio < hasta
        ]

    def del_laboratorio(self, laboratorio_id, franja):
        return [
            turno for turno in self.turnos
            if turno.laboratorio_id == laboratorio_id and turno.franja.se_traslapa(franja)
        ]

    def guardar(self, turno):
        self.turnos.append(turno)


class TestAsignarTurno(unittest.TestCase):
    def setUp(self):
        self.datos = DatosEnMemoria()
        self.caso = AsignarTurno(self.datos, self.datos, self.datos)
        self.coordinador = Coordinador("coord", Rol.LABORATORIO, "lab-a")

    def asignar(self, inicio=8, fin=10, acepto=False):
        return self.caso.ejecutar(
            self.coordinador, "lab-a", "ana", Franja(hora(inicio), hora(fin)),
            asistente_acepto=acepto,
        )

    def existente(self, laboratorio, asistente, inicio, fin, dia=30):
        turno = Turno(uuid4(), laboratorio, Franja(hora(inicio, dia), hora(fin, dia)), asistente)
        self.datos.guardar(turno)
        return turno

    def test_guarda_el_turno_y_habilita_reservas(self):
        turno = self.asignar()
        self.assertEqual(self.datos.turnos, [turno])
        self.assertEqual(turno.laboratorio_id, "lab-a")
        self.assertEqual(turno.asistente_id, "ana")
        self.assertEqual(turno.franja, Franja(hora(8), hora(10)))
        self.assertTrue(turno.habilita_reservas)
        self.assertFalse(turno.dejar_pendiente().habilita_reservas)

    def test_acepta_turnos_contiguos_hasta_el_tope_de_la_semana(self):
        self.existente("lab-b", "ana", 8, 12, dia=29)
        contiguo = self.existente("lab-a", "ana", 10, 12)
        nuevo = self.asignar()
        self.assertEqual(contiguo.franja.minutos + nuevo.franja.minutos, 240)

    def test_rechaza_traslape_del_asistente_en_otro_laboratorio(self):
        turno = self.existente("lab-b", "ana", 9, 11)
        with self.assertRaisesRegex(ErrorAsignacion, str(turno.id)):
            self.asignar()
        self.assertEqual(self.datos.turnos, [turno])

    def test_rechaza_laboratorio_ocupado_por_otro_asistente(self):
        turno = self.existente("lab-a", "luis", 9, 11)
        with self.assertRaisesRegex(ErrorAsignacion, str(turno.id)):
            self.asignar()
        self.assertEqual(self.datos.turnos, [turno])

    def test_rechaza_si_supera_el_tope_semanal(self):
        turno = self.existente("lab-b", "ana", 10, 13)
        with self.assertRaisesRegex(ErrorAsignacion, r"240 min.*180 min"):
            self.asignar()
        self.assertEqual(self.datos.turnos, [turno])

    def test_requiere_y_registra_aceptacion_fuera_de_disponibilidad(self):
        with self.assertRaisesRegex(ErrorAsignacion, "aceptacion"):
            self.asignar(13, 14)
        self.assertEqual(self.datos.turnos, [])
        turno = self.asignar(13, 14, acepto=True)
        self.assertEqual(turno.aceptacion.coordinador_id, "coord")
        self.assertEqual(turno.aceptacion.registrada_en, self.datos.ahora())
        self.assertEqual(self.datos.turnos, [turno])

    def test_rechaza_franja_con_fin_anterior_o_igual_al_inicio(self):
        for inicio, fin in [(9, 8), (8, 8)]:
            with self.subTest(inicio=inicio, fin=fin):
                with self.assertRaisesRegex(ErrorAsignacion, "posterior"):
                    self.asignar(inicio, fin)
        self.assertEqual(self.datos.turnos, [])

    def test_rechaza_turno_con_inicio_en_el_pasado(self):
        with self.assertRaisesRegex(ErrorAsignacion, "inicio ya paso"):
            self.asignar(5, 6)
        self.assertEqual(self.datos.turnos, [])

    def test_rechaza_coordinador_de_otro_laboratorio(self):
        self.coordinador = Coordinador("coord", Rol.LABORATORIO, "lab-b")
        with self.assertRaisesRegex(ErrorAsignacion, "permiso"):
            self.asignar()
        self.assertEqual(self.datos.turnos, [])

    def test_soporte_puede_asignar_en_otro_laboratorio(self):
        self.coordinador = Coordinador("soporte", Rol.SOPORTE)
        self.assertEqual(self.asignar().laboratorio_id, "lab-a")

    def test_rechaza_asistente_inactivo(self):
        self.datos.asistente = Asistente("ana", False, 240, frozenset({"lab-a", "lab-b"}), self.datos.asistente.disponibilidad)
        with self.assertRaisesRegex(ErrorAsignacion, "inactivo"):
            self.asignar()
        self.assertEqual(self.datos.turnos, [])

    def test_rechaza_laboratorio_no_declarado(self):
        self.datos.asistente = Asistente("ana", True, 240, frozenset({"lab-b"}), self.datos.asistente.disponibilidad)
        with self.assertRaisesRegex(ErrorAsignacion, "ese laboratorio"):
            self.asignar()
        self.assertEqual(self.datos.turnos, [])
