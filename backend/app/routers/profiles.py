from datetime import date, datetime, timedelta, timezone
from typing import List
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import CuentaSuscriptor, Perfil
from app.schemas import (
    ConfigurarNipRequest,
    PerfilCreateRequest,
    PerfilResumen,
    PerfilUpdateRequest,
    VerificarNipRequest,
    VerificarNipResponse,
)
from app.security import get_current_user, get_password_hash, verify_password

router = APIRouter(prefix="/profiles", tags=["SS-01 Perfiles y Control Parental (RN-05)"])

ORDEN_CLASIFICACION = {
    "TODOS": 0,
    "MAS_12": 1,
    "MAS_15": 2,
    "MAS_18": 3,
}


def _clasificacion_por_edad(fecha_nac: date) -> str:
    hoy = date.today()
    edad = hoy.year - fecha_nac.year - (
        (hoy.month, hoy.day) < (fecha_nac.month, fecha_nac.day)
    )
    if edad < 12:
        return "TODOS"
    if edad < 15:
        return "MAS_12"
    if edad < 18:
        return "MAS_15"
    return "MAS_18"


def _serializar_perfil(perfil: Perfil) -> PerfilResumen:
    ahora = datetime.now(timezone.utc)
    bloqueado = (
        perfil.nip_bloqueado_hasta
        if perfil.nip_bloqueado_hasta and perfil.nip_bloqueado_hasta > ahora
        else None
    )
    return PerfilResumen(
        id=perfil.id,
        nombre=perfil.nombre,
        fecha_nacimiento=perfil.fecha_nacimiento,
        clasificacion_maxima=perfil.clasificacion_maxima,
        es_titular=perfil.es_titular,
        tiene_nip=bool(perfil.hash_nip),
        bloqueado_hasta=bloqueado,
    )


def _obtener_perfil_propio(
    perfil_id: UUID, cuenta: CuentaSuscriptor, db: Session
) -> Perfil:
    perfil = (
        db.query(Perfil)
        .filter(Perfil.id == perfil_id, Perfil.cuenta_id == cuenta.id)
        .first()
    )
    if not perfil:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Perfil no encontrado en esta cuenta",
        )
    return perfil


@router.get(
    "",
    response_model=List[PerfilResumen],
    summary="Listar perfiles de la cuenta autenticada",
)
def listar_perfiles(
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perfiles = db.query(Perfil).filter(Perfil.cuenta_id == cuenta.id).all()
    return [_serializar_perfil(p) for p in perfiles]


@router.post(
    "",
    response_model=PerfilResumen,
    status_code=status.HTTP_201_CREATED,
    summary="Crear perfil adicional (máximo 5 por cuenta)",
)
def crear_perfil(
    datos: PerfilCreateRequest,
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    total = db.query(Perfil).filter(Perfil.cuenta_id == cuenta.id).count()
    if total >= 5:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Se alcanzó el máximo de 5 perfiles por cuenta",
        )

    clasificacion_edad = _clasificacion_por_edad(datos.fecha_nacimiento)
    if datos.clasificacion_maxima:
        if ORDEN_CLASIFICACION[datos.clasificacion_maxima] > ORDEN_CLASIFICACION[clasificacion_edad]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Por fecha de nacimiento, la clasificación máxima permitida es {clasificacion_edad}",
            )
        clasificacion_final = datos.clasificacion_maxima
    else:
        clasificacion_final = clasificacion_edad

    nuevo = Perfil(
        cuenta_id=cuenta.id,
        nombre=datos.nombre.strip(),
        fecha_nacimiento=datos.fecha_nacimiento,
        clasificacion_maxima=clasificacion_final,
        hash_nip=get_password_hash(datos.nip) if datos.nip else None,
        es_titular=False,
    )
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return _serializar_perfil(nuevo)


@router.put(
    "/{perfil_id}",
    response_model=PerfilResumen,
    summary="Actualizar nombre o clasificación de un perfil",
)
def actualizar_perfil(
    perfil_id: UUID,
    datos: PerfilUpdateRequest,
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perfil = _obtener_perfil_propio(perfil_id, cuenta, db)

    if datos.nombre is not None:
        perfil.nombre = datos.nombre.strip()
    if datos.fecha_nacimiento is not None:
        perfil.fecha_nacimiento = datos.fecha_nacimiento
        perfil.clasificacion_maxima = _clasificacion_por_edad(datos.fecha_nacimiento)
    if datos.clasificacion_maxima is not None:
        max_permitida = _clasificacion_por_edad(perfil.fecha_nacimiento)
        if ORDEN_CLASIFICACION[datos.clasificacion_maxima] > ORDEN_CLASIFICACION[max_permitida]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"La edad del perfil solo permite hasta {max_permitida}",
            )
        perfil.clasificacion_maxima = datos.clasificacion_maxima

    db.commit()
    db.refresh(perfil)
    return _serializar_perfil(perfil)


@router.delete(
    "/{perfil_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Eliminar perfil secundario",
)
def eliminar_perfil(
    perfil_id: UUID,
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perfil = _obtener_perfil_propio(perfil_id, cuenta, db)
    if perfil.es_titular:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No se puede eliminar el perfil titular de la cuenta",
        )
    db.delete(perfil)
    db.commit()


@router.put(
    "/{perfil_id}/nip",
    response_model=PerfilResumen,
    summary="Configurar o cambiar NIP parental de 4 dígitos",
)
def configurar_nip(
    perfil_id: UUID,
    datos: ConfigurarNipRequest,
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perfil = _obtener_perfil_propio(perfil_id, cuenta, db)
    perfil.hash_nip = get_password_hash(datos.nip)
    perfil.intentos_nip_fallidos = 0
    perfil.nip_bloqueado_hasta = None
    db.commit()
    db.refresh(perfil)
    return _serializar_perfil(perfil)


@router.post(
    "/{perfil_id}/verify-nip",
    response_model=VerificarNipResponse,
    summary="Validar NIP parental (bloquea 15 min al 3er fallo - RN-05)",
)
def verificar_nip_perfil(
    perfil_id: UUID,
    datos: VerificarNipRequest,
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perfil = _obtener_perfil_propio(perfil_id, cuenta, db)
    ahora = datetime.now(timezone.utc)

    if perfil.nip_bloqueado_hasta and perfil.nip_bloqueado_hasta > ahora:
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail="NIP bloqueado temporalmente por 3 intentos fallidos",
        )

    if not perfil.hash_nip:
        return VerificarNipResponse(
            valido=True,
            intentos_restantes=3,
            mensaje="Este perfil no tiene NIP configurado",
        )

    if verify_password(datos.nip, perfil.hash_nip):
        perfil.intentos_nip_fallidos = 0
        perfil.nip_bloqueado_hasta = None
        db.commit()
        return VerificarNipResponse(
            valido=True,
            intentos_restantes=3,
            mensaje="NIP verificado correctamente",
        )

    perfil.intentos_nip_fallidos += 1
    if perfil.intentos_nip_fallidos >= 3:
        perfil.nip_bloqueado_hasta = ahora + timedelta(minutes=15)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail="NIP incorrecto. Perfil bloqueado por 15 minutos tras 3 intentos fallidos",
        )

    restantes = 3 - perfil.intentos_nip_fallidos
    db.commit()
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=f"NIP incorrecto. Te quedan {restantes} intento(s)",
    )