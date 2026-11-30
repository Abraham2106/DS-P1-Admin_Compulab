# Se realizaron cambios con respecto al commit c822ad5 ya que su comportamiento
# debia ser el del ADR-006, y la descripcion del documento: se agrega la funcion
# de aptitud FA-3 (sin atributos publicos en el dominio) con su prueba que planta una violacion.

"""Funciones de aptitud del diseño.

Cada función verifica una propiedad de la arquitectura leyendo el código fuente
con ast, y hace fallar el build si alguien la rompe. Cada una tiene una prueba
que le planta una violación a propósito y exige que la encuentre.

Nota de transparencia: Para estructurar estas pruebas se utilizó asistencia de IA.
El código se revisó y se comprendió.
"""

import ast
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SRC = RAIZ / "src"

DOMINIO = [SRC / "horario.py", SRC / "reservas.py", SRC / "cierre.py"]
APP = sorted((SRC / "app").glob("*.py"))

# Lo que cada capa no puede importar
PROHIBIDO_DOMINIO = {"app", "api", "fastapi", "pydantic", "uvicorn"}
PROHIBIDO_APP = {"api", "fastapi", "pydantic", "uvicorn"}

# Reloj, red y archivos solo existen detrás de interfaces inyectadas
MODULOS_DE_IO = {
    "socket", "requests", "urllib", "http", "httpx", "os", "pathlib",
    "shutil", "subprocess", "sqlite3", "psycopg", "psycopg2",
}
LLAMADAS_DE_RELOJ = {"now", "utcnow", "today"}


def _importados(codigo: str) -> set[str]:
    """Primer segmento de cada módulo importado, sin puntos ni el prefijo src."""
    nombres = set()
    for nodo in ast.walk(ast.parse(codigo)):
        if isinstance(nodo, ast.Import):
            rutas = [alias.name for alias in nodo.names]
        elif isinstance(nodo, ast.ImportFrom):
            rutas = [nodo.module] if nodo.module else [alias.name for alias in nodo.names]
        else:
            continue
        for ruta in rutas:
            partes = [p for p in ruta.split(".") if p]
            if partes and partes[0] == "src":
                partes = partes[1:]
            if partes:
                nombres.add(partes[0])
    return nombres


# Función de aptitud 1: regla de dependencia entre capas
def violaciones_de_dependencia(codigo: str, prohibido: set[str]) -> list[str]:
    return sorted(_importados(codigo) & prohibido)


# Función de aptitud 2: sin reloj, red ni archivos dentro del dominio y los casos de uso
def violaciones_de_io(codigo: str) -> list[str]:
    encontradas = [f"import {m}" for m in sorted(_importados(codigo) & MODULOS_DE_IO)]
    for nodo in ast.walk(ast.parse(codigo)):
        if not isinstance(nodo, ast.Call):
            continue
        if isinstance(nodo.func, ast.Name) and nodo.func.id == "open":
            encontradas.append("open()")
        if isinstance(nodo.func, ast.Attribute) and nodo.func.attr in LLAMADAS_DE_RELOJ:
            encontradas.append(f".{nodo.func.attr}()")
    return encontradas


# Función de aptitud 3: sin atributos públicos en el dominio
def violaciones_de_atributos_publicos(codigo: str) -> list[str]:
    encontradas = []
    for clase in (n for n in ast.walk(ast.parse(codigo)) if isinstance(n, ast.ClassDef)):
        decoradores = [d.func if isinstance(d, ast.Call) else d for d in clase.decorator_list]
        if any(getattr(d, "id", getattr(d, "attr", "")) == "dataclass" for d in decoradores):
            encontradas.append(f"{clase.name}: @dataclass")
        for nodo in ast.walk(clase):
            objetivos = nodo.targets if isinstance(nodo, ast.Assign) else [getattr(nodo, "target", None)]
            for o in objetivos:
                if isinstance(o, ast.Attribute) and getattr(o.value, "id", "") == "self" and not o.attr.startswith("_"):
                    encontradas.append(f"{clase.name}.{o.attr}")
            if isinstance(nodo, ast.AnnAssign) and nodo in clase.body and not nodo.target.id.startswith("_"):
                encontradas.append(f"{clase.name}.{nodo.target.id}")
    return encontradas


def leer(ruta: Path) -> str:
    return ruta.read_text(encoding="utf-8")


class TestFuncionesDeAptitud(unittest.TestCase):
    """Verifican el código real: si alguien rompe la regla, falla el build."""

    def test_hay_codigo_que_revisar(self):
        self.assertTrue(all(ruta.exists() for ruta in DOMINIO))
        self.assertIn(SRC / "app" / "cerrarMes.py", APP)

    def test_el_dominio_no_depende_de_la_capa_de_aplicacion_ni_de_frameworks(self):
        for ruta in DOMINIO:
            with self.subTest(archivo=ruta.name):
                self.assertEqual(violaciones_de_dependencia(leer(ruta), PROHIBIDO_DOMINIO), [])

    def test_la_aplicacion_no_depende_de_la_api_ni_de_frameworks(self):
        for ruta in APP:
            with self.subTest(archivo=ruta.name):
                self.assertEqual(violaciones_de_dependencia(leer(ruta), PROHIBIDO_APP), [])

    def test_dominio_y_aplicacion_no_acceden_a_reloj_red_ni_archivos(self):
        for ruta in DOMINIO + APP:
            with self.subTest(archivo=ruta.name):
                self.assertEqual(violaciones_de_io(leer(ruta)), [])


    def test_el_dominio_no_tiene_atributos_publicos(self):
        for ruta in DOMINIO:
            with self.subTest(archivo=ruta.name):
                self.assertEqual(violaciones_de_atributos_publicos(leer(ruta)), [])


class TestAptitudEncuentraViolacionesPlantadas(unittest.TestCase):
    """Le plantan una violación a propósito a cada función y exigen que la encuentre."""

    def test_dependencia_detecta_dominio_que_importa_la_aplicacion(self):
        for codigo in (
            "from .app.cerrarMes import CierreFacade",
            "from src.app import ports",
            "from . import app",
            "import api",
        ):
            with self.subTest(codigo=codigo):
                self.assertNotEqual(violaciones_de_dependencia(codigo, PROHIBIDO_DOMINIO), [])

    def test_dependencia_detecta_aplicacion_que_importa_framework(self):
        for codigo in ("import fastapi", "from pydantic import BaseModel", "from ..api import app"):
            with self.subTest(codigo=codigo):
                self.assertNotEqual(violaciones_de_dependencia(codigo, PROHIBIDO_APP), [])

    def test_dependencia_no_da_falsos_positivos(self):
        codigo = "from ..horario import Asistente\nfrom decimal import Decimal"
        self.assertEqual(violaciones_de_dependencia(codigo, PROHIBIDO_APP), [])
        self.assertEqual(violaciones_de_dependencia("import datetime", PROHIBIDO_DOMINIO), [])

    def test_io_detecta_reloj_real(self):
        for codigo in (
            "from datetime import datetime\nx = datetime.now()",
            "import datetime\nx = datetime.datetime.utcnow()",
            "from datetime import date\nx = date.today()",
        ):
            with self.subTest(codigo=codigo):
                self.assertNotEqual(violaciones_de_io(codigo), [])

    def test_io_detecta_archivos_y_red(self):
        for codigo in (
            "datos = open('becas.csv').read()",
            "import requests",
            "import socket",
            "from pathlib import Path",
            "import psycopg2",
        ):
            with self.subTest(codigo=codigo):
                self.assertNotEqual(violaciones_de_io(codigo), [])

    def test_atributos_detecta_campos_publicos_y_dataclass(self):
        for codigo in (
            "class Turno:\n    def __init__(self, id):\n        self.id = id",
            "@dataclass(frozen=True)\nclass Franja:\n    inicio: int",
            "class Asistente:\n    nombre: str",
        ):
            with self.subTest(codigo=codigo):
                self.assertNotEqual(violaciones_de_atributos_publicos(codigo), [])

    def test_atributos_no_da_falsos_positivos(self):
        codigo = "class Turno:\n    LIMITE = 2\n    def __init__(self, id):\n        self._id = id"
        self.assertEqual(violaciones_de_atributos_publicos(codigo), [])

    def test_io_no_da_falsos_positivos(self):
        codigo = "from datetime import datetime\nahora = self._reloj.ahora()\nx = datetime(2026, 1, 1)"
        self.assertEqual(violaciones_de_io(codigo), [])


if __name__ == "__main__":
    unittest.main()