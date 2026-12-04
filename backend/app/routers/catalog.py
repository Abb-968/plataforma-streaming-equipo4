from datetime import datetime, timezone
from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import (
    Contenido,
    CuentaSuscriptor,
    HistorialReproduccion,
    Perfil,
    Publicacion,
)
from app.schemas import (
    ClasificacionType,
    ContenidoResponse,
    HistorialItemResponse,
    PublicacionResumen,
)
from app.security import get_current_user

router = APIRouter(
    prefix="/catalog",
    tags=["SS-03 Catálogo Multi-Región e Historial (RN-03)"],
)


def _serializar_contenido(contenido: Contenido, db: Session) -> ContenidoResponse:
    pubs = (
        db.query(Publicacion)
        .filter(Publicacion.contenido_id == contenido.id)
        .all()
    )
    return ContenidoResponse(
        id=contenido.id,
        titulo=contenido.titulo,
        sinopsis=contenido.sinopsis,
        categoria=contenido.categoria or "General",
        duracion_seg=contenido.duracion_seg,
        clasificacion=contenido.clasificacion,
        url_stream=contenido.url_stream,
        activo=contenido.activo,
        publicaciones=[PublicacionResumen.model_validate(p) for p in pubs],
    )


@router.get(
    "",
    response_model=List[ContenidoResponse],
    summary="Listar y buscar catálogo licenciado para el país del suscriptor (RN-03)",
)
def listar_catalogo(
    q: Optional[str] = Query(default=None, description="Buscar por título o sinopsis"),
    clasificacion: Optional[ClasificacionType] = Query(default=None),
    categoria: Optional[str] = Query(default=None),
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ahora = datetime.now(timezone.utc)
    pais = cuenta.pais_iso.upper()

    query = (
        db.query(Contenido)
        .join(Publicacion, Publicacion.contenido_id == Contenido.id)
        .filter(
            Contenido.activo.is_(True),
            Publicacion.codigo_pais == pais,
            Publicacion.visible_desde <= ahora,
            or_(Publicacion.visible_hasta.is_(None), Publicacion.visible_hasta >= ahora),
        )
    )

    if q:
        patron = f"%{q.strip()}%"
        query = query.filter(
            or_(Contenido.titulo.ilike(patron), Contenido.sinopsis.ilike(patron))
        )

    if clasificacion:
        query = query.filter(Contenido.clasificacion == clasificacion)

    if categoria:
        query = query.filter(Contenido.categoria == categoria)

    contenidos = query.order_by(Contenido.titulo.asc()).all()
    return [_serializar_contenido(c, db) for c in contenidos]


@router.get(
    "/history/me",
    response_model=List[HistorialItemResponse],
    summary="Consultar historial de reproducción de los perfiles de la cuenta",
)
def listar_historial(
    perfil_id: Optional[UUID] = Query(default=None),
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(HistorialReproduccion, Contenido.titulo)
        .join(Perfil, Perfil.id == HistorialReproduccion.perfil_id)
        .join(Contenido, Contenido.id == HistorialReproduccion.contenido_id)
        .filter(Perfil.cuenta_id == cuenta.id)
    )

    if perfil_id:
        query = query.filter(HistorialReproduccion.perfil_id == perfil_id)

    registros = query.order_by(HistorialReproduccion.inicio.desc()).limit(30).all()
    return [
        HistorialItemResponse(
            id=hist.id,
            perfil_id=hist.perfil_id,
            contenido_id=hist.contenido_id,
            titulo=titulo,
            dispositivo_id=hist.dispositivo_id,
            inicio=hist.inicio,
            fin=hist.fin,
            posicion_final_seg=hist.posicion_final_seg,
            completado=hist.completado,
        )
        for hist, titulo in registros
    ]


@router.get(
    "/{contenido_id}",
    response_model=ContenidoResponse,
    summary="Obtener ficha de título verificando disponibilidad territorial (RN-03)",
)
def obtener_detalle_titulo(
    contenido_id: UUID,
    cuenta: CuentaSuscriptor = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    contenido = (
        db.query(Contenido)
        .filter(Contenido.id == contenido_id, Contenido.activo.is_(True))
        .first()
    )
    if not contenido:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Título no encontrado o inactivo",
        )

    ahora = datetime.now(timezone.utc)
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
            detail=f"[RN-03] Este título no cuenta con licencia vigente en {pais}",
        )

    return _serializar_contenido(contenido, db)