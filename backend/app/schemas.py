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