from datetime import datetime, timedelta, timezone
from typing import List
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import (
    ComprobantePago,
    CuentaSuscriptor,
    PlanPago,
    Suscripcion,
)
from app.schemas import (
    ComprobanteResponse,
    ContratarPlanRequest,
    EstadoSuscripcionResponse,
    PlanResponse,
    SuscripcionResponse,
)
from app.security import get_current_user

router = APIRouter(
    prefix="/subscriptions",
    tags=["SS-02 Planes, Pago Simulado y Suscripciones (CUN-01)"],
)


def _serializar_suscripcion(sus: Suscripcion, db: Session) -> SuscripcionResponse:
    comprobante = (
        db.query(ComprobantePago)
        .filter(ComprobantePago.suscripcion_id == sus.id)
        .order_by(ComprobantePago.fecha.desc())
        .first()
    )
    return SuscripcionResponse(
        id=sus.id,
        plan=PlanResponse.model_validate(sus.plan),
        estado=sus.estado,
        inicio_ciclo=sus.inicio_ciclo,
        fin_ciclo=sus.fin_ciclo,
        renovacion_automatica=sus.renovacion_automatica,
        version=sus.version,
        ultimo_comprobante=(
            ComprobanteResponse.model_validate(comprobante) if comprobante else None
        ),
    )


@router.get(
    "/plans",
    response_model=List[PlanResponse],
    summary="Consultar catálogo de planes de pago activos",
)
def listar_planes(db: Session = Depends(get_db)):
    return (
        db.query(PlanPago)
        .filter(PlanPago.activo.is_(True))
        .order_by(PlanPago.precio.asc())
        .all()
    )


@router.get(
    "/current",
    response_model=EstadoSuscripcionResponse,
    summary="Consultar suscripción vigente de la cuenta autenticada",
)
def obtener_suscripcion_actual(
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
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
        return EstadoSuscripcionResponse(tiene_suscripcion=False, suscripcion=None)

    return EstadoSuscripcionResponse(
        tiene_suscripcion=True,
        suscripcion=_serializar_suscripcion(sus, db),
    )


@router.post(
    "/checkout",
    response_model=SuscripcionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Contratar o cambiar plan con pasarela de pago simulada (SCRUM-17)",
)
def contratar_suscripcion(
    datos: ContratarPlanRequest,
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    plan = (
        db.query(PlanPago)
        .filter(PlanPago.id == datos.plan_id, PlanPago.activo.is_(True))
        .first()
    )
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Plan de pago no encontrado o inactivo",
        )

    ahora = datetime.now(timezone.utc)

    # Caso de prueba: pago rechazado
    if datos.simular_rechazo:
        sus_fallida = Suscripcion(
            cuenta_id=cuenta.id,
            plan_id=plan.id,
            estado="PENDIENTE_PAGO",
            renovacion_automatica=False,
        )
        db.add(sus_fallida)
        db.flush()
        db.add(
            ComprobantePago(
                suscripcion_id=sus_fallida.id,
                monto=plan.precio,
                estado="RECHAZADO",
                referencia_pasarela=f"REJ-{uuid4().hex[:10].upper()}",
                codigo_rechazo="FONDOS_INSUFICIENTES",
            )
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Pago rechazado por la pasarela simulada (FONDOS_INSUFICIENTES)",
        )

    # Finalizar suscripciones vigentes anteriores (cambio de plan)
    vigentes = (
        db.query(Suscripcion)
        .filter(
            Suscripcion.cuenta_id == cuenta.id,
            Suscripcion.estado.in_(["ACTIVA", "CANCELADA_CON_VIGENCIA"]),
        )
        .all()
    )
    nueva_version = 1
    for anterior in vigentes:
        anterior.estado = "FINALIZADA"
        anterior.renovacion_automatica = False
        nueva_version = max(nueva_version, anterior.version + 1)

    nueva_sus = Suscripcion(
        cuenta_id=cuenta.id,
        plan_id=plan.id,
        estado="ACTIVA",
        inicio_ciclo=ahora,
        fin_ciclo=ahora + timedelta(days=30),
        renovacion_automatica=True,
        version=nueva_version,
    )
    db.add(nueva_sus)
    db.flush()

    db.add(
        ComprobantePago(
            suscripcion_id=nueva_sus.id,
            monto=plan.precio,
            estado="CONFIRMADO",
            referencia_pasarela=f"PAY-{uuid4().hex[:10].upper()}",
        )
    )
    db.commit()
    db.refresh(nueva_sus)
    return _serializar_suscripcion(nueva_sus, db)


@router.post(
    "/cancel",
    response_model=SuscripcionResponse,
    summary="Cancelar suscripción manteniendo acceso hasta fin de ciclo (SCRUM-18 / RN-01)",
)
def cancelar_suscripcion(
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sus = (
        db.query(Suscripcion)
        .filter(
            Suscripcion.cuenta_id == cuenta.id,
            Suscripcion.estado == "ACTIVA",
        )
        .first()
    )
    if not sus:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No cuentas con una suscripción activa para cancelar",
        )

    sus.estado = "CANCELADA_CON_VIGENCIA"
    sus.renovacion_automatica = False
    sus.version += 1
    db.commit()
    db.refresh(sus)
    return _serializar_suscripcion(sus, db)