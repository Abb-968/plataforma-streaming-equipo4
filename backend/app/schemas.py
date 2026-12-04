from datetime import date, datetime
from decimal import Decimal
from typing import List, Literal, Optional
from uuid import UUID
from pydantic import BaseModel, EmailStr, Field

ClasificacionType = Literal["TODOS", "MAS_12", "MAS_15", "MAS_18"]


# ==========================================
# SS-01: AUTENTICACIÓN Y CUENTA
# ==========================================

class RegistroRequest(BaseModel):
    correo: EmailStr
    password: str = Field(..., min_length=6, max_length=72)
    pais_iso: str = Field(default="MX", min_length=2, max_length=2)
    nombre_perfil_titular: str = Field(..., min_length=2, max_length=50)
    fecha_nacimiento: date = Field(default=date(2000, 1, 1))


class LoginRequest(BaseModel):
    correo: EmailStr
    password: str = Field(..., min_length=1, max_length=72)


class PerfilResumen(BaseModel):
    id: UUID
    nombre: str
    fecha_nacimiento: Optional[date] = None
    clasificacion_maxima: str
    es_titular: bool
    tiene_nip: bool
    bloqueado_hasta: Optional[datetime] = None

    class Config:
        from_attributes = True


class CuentaMeResponse(BaseModel):
    id: UUID
    correo: str
    pais_iso: str
    rol: str
    estado: str
    fecha_alta: datetime
    suscripcion_activa: Optional[str] = None
    perfiles: List[PerfilResumen]


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    cuenta: CuentaMeResponse


# ==========================================
# SS-01 / RN-05: PERFILES Y NIP PARENTAL
# ==========================================

class PerfilCreateRequest(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=50)
    fecha_nacimiento: date
    clasificacion_maxima: Optional[ClasificacionType] = None
    nip: Optional[str] = Field(default=None, pattern=r"^\d{4}$")


class PerfilUpdateRequest(BaseModel):
    nombre: Optional[str] = Field(default=None, min_length=2, max_length=50)
    fecha_nacimiento: Optional[date] = None
    clasificacion_maxima: Optional[ClasificacionType] = None


class ConfigurarNipRequest(BaseModel):
    nip: str = Field(..., pattern=r"^\d{4}$", description="NIP numérico de 4 dígitos")


class VerificarNipRequest(BaseModel):
    nip: str = Field(..., pattern=r"^\d{4}$")


class VerificarNipResponse(BaseModel):
    valido: bool
    intentos_restantes: int
    mensaje: str


# ==========================================
# SS-02 / CUN-01: PLANES Y SUSCRIPCIONES
# ==========================================

class PlanResponse(BaseModel):
    id: UUID
    nombre: str
    precio: Decimal
    moneda: str
    limite_pantallas: int
    activo: bool

    class Config:
        from_attributes = True


class ComprobanteResponse(BaseModel):
    id: UUID
    monto: Decimal
    estado: str
    referencia_pasarela: Optional[str] = None
    codigo_rechazo: Optional[str] = None
    fecha: datetime

    class Config:
        from_attributes = True


class SuscripcionResponse(BaseModel):
    id: UUID
    plan: PlanResponse
    estado: str
    inicio_ciclo: Optional[datetime] = None
    fin_ciclo: Optional[datetime] = None
    renovacion_automatica: bool
    version: int
    ultimo_comprobante: Optional[ComprobanteResponse] = None


class EstadoSuscripcionResponse(BaseModel):
    tiene_suscripcion: bool
    suscripcion: Optional[SuscripcionResponse] = None


class ContratarPlanRequest(BaseModel):
    plan_id: UUID
    simular_rechazo: bool = Field(
        default=False,
        description="Si es true, simula un rechazo bancario en comprobante_pago",
    )


# ==========================================
# SS-03: CATÁLOGO TERRITORIAL E HISTORIAL
# ==========================================

class PublicacionResumen(BaseModel):
    codigo_pais: str
    visible_desde: datetime
    visible_hasta: Optional[datetime] = None

    class Config:
        from_attributes = True


class ContenidoResponse(BaseModel):
    id: UUID
    titulo: str
    sinopsis: Optional[str] = None
    categoria: str = "General"
    duracion_seg: int
    clasificacion: str
    url_stream: str
    activo: bool
    publicaciones: List[PublicacionResumen] = []

    class Config:
        from_attributes = True


# ==========================================
# SS-05: MOTOR DE REGLAS Y REPRODUCCIÓN (CUN-02)
# ==========================================

class AutorizarReproduccionRequest(BaseModel):
    perfil_id: UUID
    contenido_id: UUID
    dispositivo_id: str = Field(..., min_length=2, max_length=64)
    nip: Optional[str] = Field(
        default=None,
        pattern=r"^\d{4}$",
        description="NIP parental requerido si la clasificación supera la del perfil (RN-05)",
    )


class AutorizarReproduccionResponse(BaseModel):
    autorizado: bool
    sesion_id: UUID
    url_stream: str
    titulo: str
    posicion_inicio_seg: int
    pantallas_en_uso: int
    limite_pantallas: int
    ttl_heartbeat_seg: int
    mensaje: str


class HeartbeatRequest(BaseModel):
    sesion_id: UUID
    dispositivo_id: str = Field(..., min_length=2, max_length=64)
    posicion_seg: int = Field(..., ge=0)


class HeartbeatResponse(BaseModel):
    activa: bool
    pantallas_en_uso: int
    limite_pantallas: int
    ttl_restante_seg: int


class DetenerReproduccionRequest(BaseModel):
    sesion_id: UUID
    dispositivo_id: str = Field(..., min_length=2, max_length=64)
    posicion_final_seg: int = Field(..., ge=0)
    completado: bool = False


class HistorialItemResponse(BaseModel):
    id: UUID
    perfil_id: UUID
    contenido_id: UUID
    titulo: str
    dispositivo_id: str
    inicio: datetime
    fin: Optional[datetime] = None
    posicion_final_seg: int
    completado: bool


# ==========================================
# SS-06 / SS-07: ADMINISTRACIÓN EDITORIAL
# ==========================================

class ContenidoCreateRequest(BaseModel):
    titulo: str = Field(..., min_length=1, max_length=200)
    sinopsis: Optional[str] = None
    categoria: str = Field(default="General", min_length=2, max_length=40)
    duracion_seg: int = Field(..., gt=0)
    clasificacion: ClasificacionType
    url_stream: str = Field(..., min_length=5, max_length=500)
    activo: bool = True


class ContenidoUpdateRequest(BaseModel):
    titulo: Optional[str] = Field(default=None, min_length=1, max_length=200)
    sinopsis: Optional[str] = None
    categoria: Optional[str] = Field(default=None, min_length=2, max_length=40)
    duracion_seg: Optional[int] = Field(default=None, gt=0)
    clasificacion: Optional[ClasificacionType] = None
    url_stream: Optional[str] = Field(default=None, min_length=5, max_length=500)
    activo: Optional[bool] = None


class PublicacionUpsertRequest(BaseModel):
    codigo_pais: str = Field(..., min_length=2, max_length=2)
    visible_desde: Optional[datetime] = None
    visible_hasta: Optional[datetime] = None