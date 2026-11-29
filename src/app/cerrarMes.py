from collections.abc import Iterable
from datetime import datetime, time, timedelta
from typing import Protocol
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from ..horario import HORA_COSTA_RICA, Asistente

class ErrorCierre(ValueError):
    pass

@dataclass (frozen=True)
class Marca:
## Marca lo que el asistente realemente trabajo
    asistente_id: str
    inicioTurno: datetime
    entrada: datetime
    salida: datetime

    def __post_init__(self):
        if not self.asistente_id:
            raise ErrorCierre("La marca debe tener el id de un asistente.")
        for valor in(self.inicioTurno, self.entrada, self.salida):
            if valor.utcoffset() is None:
                raise ErrorCierre("Se debe inicar el horario de la marca")
        if self.salida<=self.entrada:
            raise ErrorCierre("La hora de salida debe ser despues de la entrada.")

        object.__setattr__(self,"inicioTurno",self.inicioTurno.astimezone(HORA_COSTA_RICA))
        object.__setattr__(self,"entrada",self.entrada.astimezone(HORA_COSTA_RICA))
        object.__setattr__(self,"salida",self.salida.astimezone(HORA_COSTA_RICA))

    @property
    def minutos(self) -> int:
        return int((self.salida -self.entrada).total_seconds()//60)

class RepositorioMarcas(Protocol):
    def periodo(self, desde:datetime, hasta:datetime) -> Iterable[Marca]: ...

class RepositorioAsistentes(Protocol):
    def obtener(self, asistente_id: str, fecha: datetime) -> Asistente | None: ...

class RepositorioTarifas(Protocol):
    def tarifaPorHora(self, asistente_id: str, fecha: datetime) -> Decimal: ...
    def extras(self, fecha:datetime) -> Decimal: ...

class RepositorioCierres(Protocol):
    def mesCerrado(self, mes:str)-> bool: ...
    def guardar(self, mes:str, resultado:dict) ->None: ...

class Reloj(Protocol):
    def ahora(self) -> datetime: ...

class CierreFacade:
    def __init__(
        self,
        marcas: RepositorioMarcas,
        asistentes: RepositorioAsistentes,
        tarifas: RepositorioTarifas,
        cierres: RepositorioCierres,
        reloj: Reloj
    ) -> None:
        self._marcas = marcas
        self._asistentes = asistentes
        self._tarifas = tarifas
        self._cierres = cierres
        self._reloj = reloj

    def periodoACerrar(self)-> tuple[datetime,datetime]:
        ahora=self._reloj.ahora().astimezone(HORA_COSTA_RICA)
        hasta=datetime.combine(ahora.date().replace(day=1),time.min,tzinfo=HORA_COSTA_RICA)
        desde=(hasta-timedelta(days=1)).replace(day=1)
        return desde,hasta
    
    def tieneExtras(self, marca:Marca) -> bool:
        return marca.inicioTurno.hour>=18 or marca.inicioTurno.weekday()>=5
    
    def generarResultado(self, mes:str, pagos: list[dict]) -> dict:
        lineas=["asistente_id,mes,horasPagadas,monto"]
        for pago in pagos:
            lineas.append(f"{pago['asistente_id']},{mes},{pago['horasPagadas']},{pago['monto']}")
        return{
            "mes":mes,
            "pagos":pagos,
            "total":sum((pago["monto"] for pago in pagos),Decimal(0)),
            "horasSinPaga":[pago for pago in pagos if pago["horasSinPaga"]>0],
            "archivo":{"nombre":f"{mes}Bescas.csv","contenido":"\n".join(lineas)+"\n"}
        }
    def _horas(self,minutos:int)->Decimal:
        return (Decimal(minutos)/60).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)
    
    def calcularPago(self, asistente_id:str, marcas:list[Marca],desde:datetime) -> dict | None:
        asistente=self._asistentes.obtener(asistente_id,desde)
        if asistente is None:
            raise ErrorCierre(f"Asistente {asistente_id} no encontrado")
        tarifa=self._tarifas.tarifaPorHora(asistente_id,desde)
        extra=self._tarifas.extras(desde)

        usadosPorSemana: dict={}
        minutosPagados=0
        minutosSinPaga=0
        monto= Decimal(0)

        for marca in marcas:
            semana=marca.entrada.date()-timedelta(days=marca.entrada.weekday())
            usados=usadosPorSemana.get(semana,0)
            usadosPorSemana[semana]=usados+marca.minutos

            if marca.entrada<desde:
                continue
            libres=max(0,asistente.tope_semanal_minutos-usados)
            pagados=min(marca.minutos,libres)
            minutosPagados+=pagados
            minutosSinPaga+=marca.minutos-pagados
            factor=1+extra if self.tieneExtras(marca) else Decimal(1)
            monto+=Decimal(pagados)/60*tarifa*factor
        if minutosPagados==0 and minutosSinPaga==0:
            return None
        return{
            "asistente_id":asistente_id,
            "horasPagadas":self._horas(minutosPagados),
            "horasSinPaga":self._horas(minutosSinPaga),
            "monto":monto.quantize(Decimal("0.01"),rounding=ROUND_HALF_UP),
        }

    def consolidarPagos(self,desde:datetime,hasta:datetime)-> list[dict]:
        lunes=desde.date()-timedelta(days=desde.weekday())
        inicioSemana=datetime.combine(lunes,time.min,tzinfo=HORA_COSTA_RICA)
        porAsistente: dict[str,list[Marca]]={}
        for marca in sorted(self._marcas.periodo(inicioSemana,hasta),key=lambda m:m.entrada):
            porAsistente.setdefault(marca.asistente_id,[]).append(marca)
        pagos=[]
        for asistente_id in sorted(porAsistente):
            pago=self.calcularPago(asistente_id,porAsistente[asistente_id],desde)
            if pago is not None:
                pagos.append(pago)
        return pagos
    
    def cerrar(self)-> dict:
            desde,hasta=self.periodoACerrar()
            mes=desde.strftime("%Y-%m")
            if self._cierres.mesCerrado(mes):
                raise ErrorCierre(f"El mes {mes} ya fue cerrado.")
            pagos=self.consolidarPagos(desde,hasta)
            resultado=self.generarResultado(mes,pagos)
            self._cierres.guardar(mes,resultado)
            return resultado
    