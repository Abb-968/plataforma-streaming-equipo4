from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import (
    Contenido,
    CuentaSuscriptor,
    HistorialReproduccion,
    Perfil,
    Publicacion,
    Suscripcion,
)
from app.redis_client import (
    HEARTBEAT_TTL_SEG,
    liberar_pantalla,
    obtener_pantallas_activas,
    registrar_o_renovar_pantalla,
)
from app.schemas import (
    AutorizarReproduccionRequest,
    AutorizarReproduccionResponse,
    DetenerReproduccionRequest,
    HeartbeatRequest,
    HeartbeatResponse,
)
from app.security import get_current_user, verify_password

router = APIRouter(
    prefix="/playback",
    tags=["SS-05 Motor de Reglas y Reproducción (CUN-02 / Redis)"],
)

ORDEN_CLASIFICACION = {
    "TODOS": 0,
    "MAS_12": 1,
    "MAS_15": 2,
    "MAS_18": 3,
}


def _obtener_suscripcion_valida(cuenta: CuentaSuscriptor, db: Session) -> Suscripcion:
    ahora = datetime.now(timezone.utc)
    sus = (
        db.query(Suscripcion)
        .filter(
            Suscripcion.cuenta_id == cuenta.id,
            Suscripcion.estado.in_(["ACTIVA", "CANCELADA_CON_VIGENCIA"]),
        )
        .order_by(Suscripcion.inicio_ciclo.desc())
        .first()
    )
    if sus and sus.fin_ciclo and sus.fin_ciclo <= ahora:
        sus.estado = "FINALIZADA"
        sus.renovacion_automatica = False
        db.commit()
        sus = None

    if not sus:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="[RN-01] Acceso denegado: no tienes una suscripción vigente",
        )
    return sus


@router.post(
    "/authorize",
    response_model=AutorizarReproduccionResponse,
    summary="Evaluar reglas RN-01 -> RN-03 -> RN-05 -> RN-02 y autorizar stream",
)
def autorizar_reproduccion(
    datos: AutorizarReproduccionRequest,
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ahora = datetime.now(timezone.utc)

    # 0. Verificar pertenencia del perfil
    perfil = (
        db.query(Perfil)
        .filter(Perfil.id == datos.perfil_id, Perfil.cuenta_id == cuenta.id)
        .first()
    )
    if not perfil:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="El perfil seleccionado no pertenece a esta cuenta",
        )

    # 1. RN-01: Suscripción vigente (ACTIVA o CANCELADA_CON_VIGENCIA dentro del ciclo)
    suscripcion = _obtener_suscripcion_valida(cuenta, db)

    # 2. RN-03: Contenido activo y licencia territorial vigente en el país de la cuenta
    contenido = (
        db.query(Contenido)
        .filter(Contenido.id == datos.contenido_id, Contenido.activo.is_(True))
        .first()
    )
    if not contenido:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Título no encontrado o inactivo",
        )

    pais = cuenta.pais_iso.upper()
    publicacion = (
        db.query(Publicacion)
        .filter(
            Publicacion.contenido_id == contenido.id,
            Publicacion.codigo_pais == pais,
            Publicacion.visible_desde <= ahora,
            or_(Publicacion.visible_hasta.is_(None), Publicacion.visible_hasta >= ahora),
        )
        .first()
    )
    if not publicacion:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"[RN-03] Título no licenciado para reproducción en {pais}",
        )

    # 3. RN-05: Control parental por clasificación de edad y NIP de 4 dígitos
    nivel_contenido = ORDEN_CLASIFICACION.get(contenido.clasificacion, 3)
    nivel_perfil = ORDEN_CLASIFICACION.get(perfil.clasificacion_maxima, 0)

    if nivel_contenido > nivel_perfil:
        if perfil.nip_bloqueado_hasta and perfil.nip_bloqueado_hasta > ahora:
            raise HTTPException(
                status_code=status.HTTP_423_LOCKED,
                detail="[RN-05] Perfil bloqueado temporalmente por 3 intentos fallidos de NIP",
            )
        if not perfil.hash_nip:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"[RN-05] Título clasificación {contenido.clasificacion} restringido "
                    f"para perfil {perfil.clasificacion_maxima} (sin NIP configurado)"
                ),
            )
        if not datos.nip:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"[RN-05] Se requiere NIP parental para reproducir contenido "
                    f"{contenido.clasificacion} en este perfil"
                ),
            )
        if not verify_password(datos.nip, perfil.hash_nip):
            perfil.intentos_nip_fallidos += 1
            if perfil.intentos_nip_fallidos >= 3:
                perfil.nip_bloqueado_hasta = ahora + timedelta(minutes=15)
                db.commit()
                raise HTTPException(
                    status_code=status.HTTP_423_LOCKED,
                    detail="[RN-05] NIP incorrecto. Perfil bloqueado por 15 minutos",
                )
            restantes = 3 - perfil.intentos_nip_fallidos
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"[RN-05] NIP parental incorrecto. Intentos restantes: {restantes}",
            )

        perfil.intentos_nip_fallidos = 0
        perfil.nip_bloqueado_hasta = None

    # 4. RN-02: Concurrencia máxima de pantallas en Redis
    cuenta_str = str(cuenta.id)
    activas = obtener_pantallas_activas(cuenta_str)
    limite = suscripcion.plan.limite_pantallas

    if datos.dispositivo_id not in activas and len(activas) >= limite:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"[RN-02] Límite de pantallas simultáneas alcanzado "
                f"({len(activas)}/{limite}) para el plan {suscripcion.plan.nombre}"
            ),
        )

    # Buscar progreso previo sin completar para reanudar reproducción
    previo = (
        db.query(HistorialReproduccion)
        .filter(
            HistorialReproduccion.perfil_id == perfil.id,
            HistorialReproduccion.contenido_id == contenido.id,
            HistorialReproduccion.completado.is_(False),
        )
        .order_by(HistorialReproduccion.inicio.desc())
        .first()
    )
    posicion_inicio = previo.posicion_final_seg if previo else 0

    sesion = HistorialReproduccion(
        perfil_id=perfil.id,
        contenido_id=contenido.id,
        dispositivo_id=datos.dispositivo_id,
        inicio=ahora,
        posicion_final_seg=posicion_inicio,
        completado=False,
    )
    db.add(sesion)
    db.commit()
    db.refresh(sesion)

    pantallas_en_uso = registrar_o_renovar_pantalla(
        cuenta_id=cuenta_str,
        dispositivo_id=datos.dispositivo_id,
        sesion_id=str(sesion.id),
        perfil_id=str(perfil.id),
        contenido_id=str(contenido.id),
    )

    return AutorizarReproduccionResponse(
        autorizado=True,
        sesion_id=sesion.id,
        url_stream=contenido.url_stream,
        titulo=contenido.titulo,
        posicion_inicio_seg=posicion_inicio,
        pantallas_en_uso=pantallas_en_uso,
        limite_pantallas=limite,
        ttl_heartbeat_seg=HEARTBEAT_TTL_SEG,
        mensaje="Reproducción autorizada (RN-01, RN-03, RN-05 y RN-02 aprobadas)",
    )


@router.post(
    "/heartbeat",
    response_model=HeartbeatResponse,
    summary="Renovar TTL de sesión activa en Redis (cada 30-45s) y guardar progreso",
)
def heartbeat_reproduccion(
    datos: HeartbeatRequest,
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    suscripcion = _obtener_suscripcion_valida(cuenta, db)
    sesion = (
        db.query(HistorialReproduccion)
        .join(Perfil, Perfil.id == HistorialReproduccion.perfil_id)
        .filter(
            HistorialReproduccion.id == datos.sesion_id,
            Perfil.cuenta_id == cuenta.id,
        )
        .first()
    )
    if not sesion or sesion.fin is not None:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="La sesión de reproducción ya finalizó o no existe",
        )

    cuenta_str = str(cuenta.id)
    activas = obtener_pantallas_activas(cuenta_str)
    limite = suscripcion.plan.limite_pantallas

    if datos.dispositivo_id not in activas and len(activas) >= limite:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"[RN-02] Sesión expirada y límite de pantallas ocupado ({len(activas)}/{limite})",
        )

    sesion.posicion_final_seg = datos.posicion_seg
    db.commit()

    pantallas_en_uso = registrar_o_renovar_pantalla(
        cuenta_id=cuenta_str,
        dispositivo_id=datos.dispositivo_id,
        sesion_id=str(sesion.id),
        perfil_id=str(sesion.perfil_id),
        contenido_id=str(sesion.contenido_id),
    )

    return HeartbeatResponse(
        activa=True,
        pantallas_en_uso=pantallas_en_uso,
        limite_pantallas=limite,
        ttl_restante_seg=HEARTBEAT_TTL_SEG,
    )


@router.post(
    "/stop",
    summary="Detener reproducción, liberar pantalla en Redis y cerrar historial",
)
def detener_reproduccion(
    datos: DetenerReproduccionRequest,
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sesion = (
        db.query(HistorialReproduccion)
        .join(Perfil, Perfil.id == HistorialReproduccion.perfil_id)
        .filter(
            HistorialReproduccion.id == datos.sesion_id,
            Perfil.cuenta_id == cuenta.id,
        )
        .first()
    )
    if sesion and sesion.fin is None:
        sesion.fin = datetime.now(timezone.utc)
        sesion.posicion_final_seg = datos.posicion_final_seg
        sesion.completado = datos.completado
        db.commit()

    restantes = liberar_pantalla(str(cuenta.id), datos.dispositivo_id)
    return {
        "detenido": True,
        "pantallas_en_uso": restantes,
        "mensaje": "Sesión cerrada y espacio de pantalla liberado en Redis",
    }


@router.get(
    "/active-screens",
    summary="Consultar dispositivos reproduciendo actualmente en Redis (RN-02)",
)
def consultar_pantallas_activas(
    cuenta: CuentaSuscriptor = Depends(get_current_user),
):
    activas = obtener_pantallas_activas(str(cuenta.id))
    return {
        "cuenta_id": str(cuenta.id),
        "pantallas_en_uso": len(activas),
        "dispositivos": activas,
    }