"""Pruebas del caso de uso de Cerrar el mes.

Nota de transparencia: Para estructurar estas pruebas se utilizó asistencia de IA
a partir del contrato del caso de uso. El código se revisó y se comprendió, donde
cada prueba verifica una poscondición o una extensión documentada.

Se usan dobles de prueba por medio de DatosEnMemoria para simular los repositorios
y el reloj, sin tener que utilizar una base de datos real.
"""

import unittest
from datetime import datetime
from decimal import Decimal

from src.app.cerrarMes import CierreFacade, ErrorCierre, Marca
from src.horario import HORA_COSTA_RICA, Asistente


def fecha(mes, dia, valor=0):
    """Para crear datetimes en hora de Costa Rica."""
    return datetime(2026, mes, dia, valor, tzinfo=HORA_COSTA_RICA)


class DatosEnMemoria:
    """Los dobles de prueba que simulan los repositorios y el reloj."""

    def __init__(self):
        self.asistentes = {
            "ana": Asistente("ana", True, 240, frozenset({"lab-a"}), ()),
            "luis": Asistente("luis", True, 600, frozenset({"lab-a"}), ()),
        }
        self.tarifas = {"ana": Decimal("1000"), "luis": Decimal("1500")}
        self.marcas = []
        self.cierres = {}

    def ahora(self):
        return fecha(12, 1, 6)

    def obtener(self, asistente_id, fecha):
        return self.asistentes.get(asistente_id)

    def tarifaPorHora(self, asistente_id, fecha):
        return self.tarifas[asistente_id]

    def extras(self, fecha):
        return Decimal("0.25")

    def periodo(self, desde, hasta):
        return [m for m in self.marcas if desde <= m.entrada < hasta]

    def mesCerrado(self, mes):
        return mes in self.cierres

    def guardar(self, mes, resultado):
        self.cierres[mes] = resultado


class TestCerrarMes(unittest.TestCase):

    def setUp(self):
        self.datos = DatosEnMemoria()
        self.caso = CierreFacade(self.datos, self.datos, self.datos, self.datos, self.datos)

    def marca(self, asistente, dia, inicio, fin, turno=None, mes=11):
        m = Marca(
            asistente, fecha(mes, dia, turno if turno is not None else inicio),
            fecha(mes, dia, inicio), fecha(mes, dia, fin),
        )
        self.datos.marcas.append(m)
        return m

    def pago(self, resultado, asistente):
        return next(p for p in resultado["pagos"] if p["asistente_id"] == asistente)

    def test_p1_paga_con_la_tarifa_de_la_categoria_de_cada_asistente(self):
        self.marca("ana", 3, 8, 10)
        self.marca("luis", 3, 8, 10)
        resultado = self.caso.cerrar()
        self.assertEqual(self.pago(resultado, "ana")["monto"], Decimal("2000.00"))
        self.assertEqual(self.pago(resultado, "luis")["monto"], Decimal("3000.00"))
        self.assertEqual(resultado["total"], Decimal("5000.00"))

    def test_p2_paga_lo_que_marco_no_lo_que_decia_el_horario(self):
        # El turno era de 8 a 12, pero solo estuvo de 8 a 9:30
        m = Marca("ana", fecha(11, 3, 8), fecha(11, 3, 8), datetime(2026, 11, 3, 9, 30, tzinfo=HORA_COSTA_RICA))
        self.datos.marcas.append(m)
        resultado = self.caso.cerrar()
        self.assertEqual(self.pago(resultado, "ana")["horasPagadas"], Decimal("1.50"))
        self.assertEqual(self.pago(resultado, "ana")["monto"], Decimal("1500.00"))

    def test_p3_recargo_si_el_turno_empieza_a_las_seis_de_la_tarde(self):
        self.marca("ana", 3, 18, 20)
        self.assertEqual(self.pago(self.caso.cerrar(), "ana")["monto"], Decimal("2500.00"))

    def test_p3_sin_recargo_si_el_turno_empieza_antes_de_las_seis(self):
        self.marca("ana", 3, 17, 19)
        self.assertEqual(self.pago(self.caso.cerrar(), "ana")["monto"], Decimal("2000.00"))

    def test_p3_recargo_en_sabado_y_domingo(self):
        self.marca("ana", 7, 8, 9)  # sábado
        self.marca("luis", 8, 8, 9)  # domingo
        resultado = self.caso.cerrar()
        self.assertEqual(self.pago(resultado, "ana")["monto"], Decimal("1250.00"))
        self.assertEqual(self.pago(resultado, "luis")["monto"], Decimal("1875.00"))

    def test_p4_las_horas_sobre_el_tope_no_se_pagan_y_se_reportan(self):
        # Ana tiene tope de 4 horas por semana
        self.marca("ana", 3, 8, 12)
        self.marca("ana", 4, 8, 10)
        resultado = self.caso.cerrar()
        pago = self.pago(resultado, "ana")
        self.assertEqual(pago["horasPagadas"], Decimal("4.00"))
        self.assertEqual(pago["horasSinPaga"], Decimal("2.00"))
        self.assertEqual(pago["monto"], Decimal("4000.00"))
        self.assertEqual([p["asistente_id"] for p in resultado["horasSinPaga"]], ["ana"])

    def test_p4_el_tope_se_reinicia_cada_semana(self):
        self.marca("ana", 3, 8, 12)
        self.marca("ana", 10, 8, 12)
        pago = self.pago(self.caso.cerrar(), "ana")
        self.assertEqual(pago["horasPagadas"], Decimal("8.00"))
        self.assertEqual(pago["horasSinPaga"], Decimal("0.00"))

    def test_p4_el_tope_cuenta_las_horas_de_la_misma_semana_del_mes_anterior(self):
        # El viernes 30 de octubre ya consumió el tope de la semana (ya se pagó)
        self.marca("ana", 30, 8, 12, mes=10)
        self.marca("ana", 1, 8, 10)  # domingo 1 de noviembre, misma semana
        pago = self.pago(self.caso.cerrar(), "ana")
        self.assertEqual(pago["horasPagadas"], Decimal("0.00"))
        self.assertEqual(pago["horasSinPaga"], Decimal("2.00"))
        self.assertEqual(pago["monto"], Decimal("0.00"))

    def test_p5_genera_el_archivo_para_becas(self):
        self.marca("ana", 3, 8, 10)
        self.marca("luis", 3, 8, 10)
        archivo = self.caso.cerrar()["archivo"]
        self.assertEqual(archivo["nombre"], "2026-11Becas.csv")
        self.assertEqual(
            archivo["contenido"].splitlines(),
            [
                "asistente_id,mes,horasPagadas,monto",
                "ana,2026-11,2.00,2000.00",
                "luis,2026-11,2.00,3000.00",
            ],
        )

    def test_p6_el_mes_queda_cerrado(self):
        self.marca("ana", 3, 8, 10)
        resultado = self.caso.cerrar()
        self.assertEqual(self.datos.cierres, {"2026-11": resultado})

    def test_p7_solo_se_pagan_las_marcas_del_mes_que_se_cierra(self):
        self.marca("ana", 12, 8, 10, mes=10)
        self.marca("luis", 1, 8, 10, mes=12)
        self.marca("ana", 3, 8, 10)
        resultado = self.caso.cerrar()
        self.assertEqual([p["asistente_id"] for p in resultado["pagos"]], ["ana"])
        self.assertEqual(self.pago(resultado, "ana")["horasPagadas"], Decimal("2.00"))

    def test_p8_mes_sin_marcas_cierra_con_el_archivo_vacio(self):
        resultado = self.caso.cerrar()
        self.assertEqual(resultado["pagos"], [])
        self.assertEqual(resultado["total"], Decimal("0"))
        self.assertEqual(resultado["archivo"]["contenido"], "asistente_id,mes,horasPagadas,monto\n")
        self.assertIn("2026-11", self.datos.cierres)

    def test_21a_un_mes_cerrado_no_se_vuelve_a_calcular(self):
        self.marca("ana", 3, 8, 10)
        primero = self.caso.cerrar()
        self.marca("ana", 4, 8, 9)  # una marca nueva no cambia el mes cerrado
        with self.assertRaisesRegex(ErrorCierre, "ya fue cerrado"):
            self.caso.cerrar()
        self.assertEqual(self.datos.cierres, {"2026-11": primero})

    def test_asistente_no_encontrado_no_cierra_el_mes(self):
        self.marca("ana", 3, 8, 10)
        del self.datos.asistentes["ana"]
        with self.assertRaisesRegex(ErrorCierre, "no encontrado"):
            self.caso.cerrar()
        self.assertEqual(self.datos.cierres, {})

    def test_marca_con_salida_anterior_a_la_entrada(self):
        with self.assertRaisesRegex(ErrorCierre, "despues"):
            Marca("ana", fecha(11, 3, 8), fecha(11, 3, 10), fecha(11, 3, 8))


if __name__ == "__main__":
    unittest.main()