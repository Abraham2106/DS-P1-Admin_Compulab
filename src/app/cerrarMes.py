# Se realizaron cambios con respecto al commit f40af5a ya que su comportamiento
# debia ser el del enunciado (RF-19 y RF-21) y las extensiones 3a, 3b, 5a, 5b, 9a y 9b:
# la tarifa es la de la categoria vigente en la fecha del turno, las marcas incompletas
# se informan, y el resultado se entrega a Planilla y se notifica a Soporte.

from collections.abc import Iterable
from datetime import datetime, time, timedelta
from typing import Protocol
from decimal import ROUND_HALF_UP, Decimal
import csv
from io import StringIO

from ..cierre import ErrorCierre, Marca
from ..horario import HORA_COSTA_RICA, Asistente

class RepositorioMarcas(Protocol):
    def periodo(self, desde:datetime, hasta:datetime) -> Iterable[Marca]: ...

class RepositorioAsistentes(Protocol):
    def obtener(self, asistente_id: str, fecha: datetime) -> Asistente | None: ...

class RepositorioTarifas(Protocol):
    def tarifaPorHora(self, categoria: str, fecha: datetime) -> Decimal | None: ...
    def extras(self, fecha:datetime) -> Decimal: ...

class RepositorioCierres(Protocol):
    def mesCerrado(self, mes:str)-> bool: ...
    def guardar(self, mes:str, resultado:dict) ->None: ...

class EntregaPlanilla(Protocol):
    def entregarPlanilla(self, resultado: dict) -> None: ...

class Notificador(Protocol):
    def notificarCierre(self, resultado: dict) -> None: ...

class Reloj(Protocol):
    def ahora(self) -> datetime: ...

class CierreFacade:
    def __init__(
        self,
        marcas: RepositorioMarcas,
        asistentes: RepositorioAsistentes,
        tarifas: RepositorioTarifas,
        cierres: RepositorioCierres,
        planilla: EntregaPlanilla,
        notificador: Notificador,
        reloj: Reloj
    ) -> None:
        self._marcas = marcas
        self._asistentes = asistentes
        self._tarifas = tarifas
        self._cierres = cierres
        self._planilla = planilla
        self._notificador = notificador
        self._reloj = reloj

    def periodoACerrar(self)-> tuple[datetime,datetime]:
        ahora=self._reloj.ahora().astimezone(HORA_COSTA_RICA)
        hasta=datetime.combine(ahora.date().replace(day=1),time.min,tzinfo=HORA_COSTA_RICA)
        desde=(hasta-timedelta(days=1)).replace(day=1)
        return desde,hasta
    
    def tieneExtras(self, marca:Marca) -> bool:
        return marca.inicioTurno.hour>=18 or marca.inicioTurno.weekday()>=5
    
    def generarResultado(self, mes:str, pagos: list[dict], incidencias: list[dict]=()) -> dict:
        buffer = StringIO()
        escritor = csv.writer(buffer, lineterminator="\n")
        escritor.writerow(["Periodo", "idAsistente", "Categoria", "horasTrabajadas", "horasPagadas", "horasSinPaga", "montoAPagar"])
        for pago in pagos:
            escritor.writerow([mes, pago["asistente_id"], pago["categoria"], pago["horasTrabajadas"], pago["horasPagadas"], pago["horasSinPaga"], pago["monto"]])
        return{
            "mes":mes,
            "pagos":pagos,
            "total":sum((pago["monto"] for pago in pagos),Decimal(0)),
            "horasSinPaga":[pago for pago in pagos if pago["horasSinPaga"]>0],
            "incidencias":list(incidencias),
            "archivo":{"nombre":f"{mes}Becas.csv","contenido":buffer.getvalue()}
        }
    def _horas(self,minutos:int)->Decimal:
        return (Decimal(minutos)/60).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)
    
    def calcularPago(self, asistente_id:str, marcas:list[Marca],desde:datetime) -> dict | None:
        asistente=self._asistentes.obtener(asistente_id,desde)
        if asistente is None:
            raise ErrorCierre(f"Asistente {asistente_id} no encontrado")
        if not asistente.categoria:  # 5b
            raise ErrorCierre(f"El asistente {asistente_id} no tiene categoría registrada.")

        usadosPorSemana: dict={}
        minutosPagados=0
        minutosSinPaga=0
        monto= Decimal(0)

        for marca in marcas:
            semana=marca.entrada.date()-timedelta(days=marca.entrada.weekday())
            usados=usadosPorSemana.get(semana,0)
            usadosPorSemana[semana]=usados+marca.minutos

            if marca.inicioTurno<desde:
                continue
            libres=max(0,asistente.tope_semanal_minutos-usados)
            pagados=min(marca.minutos,libres)
            minutosPagados+=pagados
            minutosSinPaga+=marca.minutos-pagados
            tarifa=self._tarifas.tarifaPorHora(asistente.categoria,marca.inicioTurno)  # tarifa vigente en el turno
            if tarifa is None:  # 5a
                raise ErrorCierre(f"La categoría {asistente.categoria} no tiene tarifa.")
            factor=1+self._tarifas.extras(marca.inicioTurno) if self.tieneExtras(marca) else Decimal(1)
            monto+=Decimal(pagados)/60*tarifa*factor
        if minutosPagados==0 and minutosSinPaga==0:
            return None
        return{
            "asistente_id":asistente_id,
            "categoria":asistente.categoria,
            "horasTrabajadas":self._horas(minutosPagados+minutosSinPaga),
            "horasPagadas":self._horas(minutosPagados),
            "horasSinPaga":self._horas(minutosSinPaga),
            "monto":monto.quantize(Decimal("0.01"),rounding=ROUND_HALF_UP),
        }

    def consolidarPagos(self,desde:datetime,hasta:datetime)-> tuple[list[dict],list[dict]]:
        lunes=desde.date()-timedelta(days=desde.weekday())
        inicioSemana=datetime.combine(lunes,time.min,tzinfo=HORA_COSTA_RICA)
        porAsistente: dict[str,list[Marca]]={}
        incidencias=[]
        for marca in sorted(self._marcas.periodo(inicioSemana,hasta),key=lambda m:m.entrada or m.inicioTurno):
            if marca.incidencia:  # 3a / 3b: no se paga y se informa a Soporte
                if marca.inicioTurno>=desde:
                    incidencias.append({"asistente_id":marca.asistente_id,"motivo":marca.incidencia})
                continue
            if marca.entrada is None and marca.salida is None:
                continue
            porAsistente.setdefault(marca.asistente_id,[]).append(marca)
        pagos=[]
        for asistente_id in sorted(porAsistente):
            pago=self.calcularPago(asistente_id,porAsistente[asistente_id],desde)
            if pago is not None:
                pagos.append(pago)
        return pagos,incidencias
    
    def cerrar(self)-> dict:
            desde,hasta=self.periodoACerrar()
            mes=desde.strftime("%Y-%m")
            if self._cierres.mesCerrado(mes):
                raise ErrorCierre(f"El mes {mes} ya fue cerrado.")
            pagos,incidencias=self.consolidarPagos(desde,hasta)
            resultado=self.generarResultado(mes,pagos,incidencias)
            self._cierres.guardar(mes,resultado)
            advertencias=[]
            for entregar,destino in ((self._planilla.entregarPlanilla,"Planilla"),(self._notificador.notificarCierre,"Soporte")):
                try:  # 9a / 9b: el mes ya quedó cerrado; la falla queda como advertencia
                    entregar(resultado)
                except Exception as e:
                    advertencias.append(f"No se pudo entregar a {destino}: {e}")
            return {**resultado,"advertencias":advertencias}
    