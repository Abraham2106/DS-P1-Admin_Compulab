"""Pruebas de integración de los adaptadores en memoria de la demostración."""
from datetime import datetime, timedelta
from decimal import Decimal
from unittest.mock import patch
from uuid import uuid4

import pytest

import api
from src.cierre import ErrorCierre
from src.horario import Franja as FranjaTurno, Turno, HORA_COSTA_RICA
from src.reservas import Franja, Reserva, ReservaActiva


def hora(h, dia=3):
    return datetime(2026, 11, dia, h, tzinfo=HORA_COSTA_RICA)


def test_adaptador_consulta_turnos_asignados():
    repo = api.RepositorioReservasMock()
    turnos = api.RepositorioTurnosMock(api.RelojMock())
    turnos._turnos = [Turno(uuid4(), "lab-01", FranjaTurno(hora(8), hora(11)), "asist-01")]
    with patch.object(api, "repo_turnos", turnos):
        assert repo.hay_turno_en_franja("lab-01", Franja(hora(9), hora(10)))
        assert not repo.hay_turno_en_franja("lab-02", Franja(hora(9), hora(10)))
        assert not repo.hay_turno_en_franja("lab-01", Franja(hora(10), hora(12)))
        turnos._turnos = [turnos._turnos[0].dejar_pendiente()]
        assert not repo.hay_turno_en_franja("lab-01", Franja(hora(9), hora(10)))


def test_adaptador_filtra_estudiante_semana_y_traslape():
    repo = api.RepositorioReservasMock()
    primera = Reserva(uuid4(), "est-1", "m-01", Franja(hora(8), hora(10)), ReservaActiva())
    otra = Reserva(uuid4(), "est-2", "m-01", Franja(hora(10), hora(11)), ReservaActiva())
    otra_semana = Reserva(uuid4(), "est-1", "m-02", Franja(hora(8, 10), hora(10, 10)), ReservaActiva())
    for r in (primera, otra, otra_semana):
        repo.guardar(r)
    assert repo.del_estudiante_semana("est-1", hora(0, 2), hora(0, 9)) == [primera]
    assert repo.activas_del_estudiante("est-1") == [primera, otra_semana]
    assert repo.de_maquina_franja("m-01", Franja(hora(9), hora(10))) == [primera]
    assert repo.de_maquina_franja("m-01", Franja(hora(10), hora(11))) == [otra]
    with patch.object(api, "repo_reservas", repo):
        ocupadas = api.obtener_maquinas(hora(8).isoformat(), hora(10).isoformat())
        libres = api.obtener_maquinas(hora(11).isoformat(), hora(12).isoformat())
        assert next(m for m in ocupadas if m["id"] == "m-01")["status"] == "Ocupada"
        assert next(m for m in libres if m["id"] == "m-01")["status"] == "Disponible"


def test_adaptador_cierre_conserva_snapshot_y_rechaza_duplicado():
    repo = api.RepositorioCierresMock()
    resultado = {"mes": "2026-11", "total": Decimal("1000"), "pagos": []}
    repo.guardar("2026-11", resultado)
    resultado["pagos"].append({"asistente_id": "otro"})
    with pytest.raises(ErrorCierre):
        repo.guardar("2026-11", resultado)
    assert repo.mesCerrado("2026-11")
    assert repo._cerrados["2026-11"]["pagos"] == []
