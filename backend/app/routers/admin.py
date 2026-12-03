from datetime import datetime, timezone
from typing import List
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Contenido, CuentaSuscriptor, Publicacion
from app.schemas import (
    ContenidoCreateRequest,
    ContenidoResponse,
    ContenidoUpdateRequest,
    PublicacionResumen,
    PublicacionUpsertRequest,
)
from app.security import get_current_user

router = APIRouter(
    prefix="/admin",
    tags=["SS-06 / SS-07 Gestión Editorial y Licencias por País"],
)


def require_admin(
    cuenta: CuentaSuscriptor = Depends(get_current_user),
) -> CuentaSuscriptor:
    if cuenta.rol != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso restringido: se requiere rol ADMIN",
        )
    return cuenta


def _serializar_contenido_admin(contenido: Contenido, db: Session) -> ContenidoResponse:
    pubs = (
        db.query(Publicacion)
        .filter(Publicacion.contenido_id == contenido.id)
        .order_by(Publicacion.codigo_pais.asc())
        .all()
    )
    return ContenidoResponse(
        id=contenido.id,
        titulo=contenido.titulo,
        sinopsis=contenido.sinopsis,
        categoria=contenido.categoria or "General",  # <--- NUEVO
        duracion_seg=contenido.duracion_seg,
        clasificacion=contenido.clasificacion,
        url_stream=contenido.url_stream,
        activo=contenido.activo,
        publicaciones=[PublicacionResumen.model_validate(p) for p in pubs],
    )


@router.get(
    "/contents",
    response_model=List[ContenidoResponse],
    summary="Listar todo el catálogo (activos e inactivos) con sus licencias",
)
def listar_todo_catalogo(
    _: CuentaSuscriptor = Depends(require_admin),
    db: Session = Depends(get_db),
):
    contenidos = db.query(Contenido).order_by(Contenido.titulo.asc()).all()
    return [_serializar_contenido_admin(c, db) for c in contenidos]


@router.post(
    "/contents",
    response_model=ContenidoResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Crear nuevo título en el catálogo (SS-06)",
)
def crear_contenido(
    datos: ContenidoCreateRequest,
    _: CuentaSuscriptor = Depends(require_admin),
    db: Session = Depends(get_db),
):
    nuevo = Contenido(
        titulo=datos.titulo.strip(),
        sinopsis=datos.sinopsis,
        categoria=datos.categoria.strip(),  # <--- NUEVO
        duracion_seg=datos.duracion_seg,
        clasificacion=datos.clasificacion,
        url_stream=datos.url_stream.strip(),
        activo=datos.activo,
    )
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return _serializar_contenido_admin(nuevo, db)


@router.put(
    "/contents/{contenido_id}",
    response_model=ContenidoResponse,
    summary="Editar metadatos, stream o estado activo de un título (SS-06)",
)
def actualizar_contenido(
    contenido_id: UUID,
    datos: ContenidoUpdateRequest,
    _: CuentaSuscriptor = Depends(require_admin),
    db: Session = Depends(get_db),
):
    contenido = db.query(Contenido).filter(Contenido.id == contenido_id).first()
    if not contenido:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Contenido no encontrado",
        )

    if datos.titulo is not None:
        contenido.titulo = datos.titulo.strip()
    if datos.sinopsis is not None:
        contenido.sinopsis = datos.sinopsis
    if datos.categoria is not None:  # <--- NUEVO
        contenido.categoria = datos.categoria.strip()  # <--- NUEVO
    if datos.duracion_seg is not None:
        contenido.duracion_seg = datos.duracion_seg
    if datos.clasificacion is not None:
        contenido.clasificacion = datos.clasificacion
    if datos.url_stream is not None:
        contenido.url_stream = datos.url_stream.strip()
    if datos.activo is not None:
        contenido.activo = datos.activo

    db.commit()
    db.refresh(contenido)
    return _serializar_contenido_admin(contenido, db)


@router.put(
    "/contents/{contenido_id}/publications",
    response_model=ContenidoResponse,
    summary="Asignar o actualizar licencia territorial por país (SS-07 / RN-03)",
)
def publicar_en_pais(
    contenido_id: UUID,
    datos: PublicacionUpsertRequest,
    _: CuentaSuscriptor = Depends(require_admin),
    db: Session = Depends(get_db),
):
    contenido = db.query(Contenido).filter(Contenido.id == contenido_id).first()
    if not contenido:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Contenido no encontrado",
        )

    pais = datos.codigo_pais.upper()
    desde = datos.visible_desde or datetime.now(timezone.utc)

    pub = (
        db.query(Publicacion)
        .filter(
            Publicacion.contenido_id == contenido.id,
            Publicacion.codigo_pais == pais,
        )
        .first()
    )
    if pub:
        pub.visible_desde = desde
        pub.visible_hasta = datos.visible_hasta
    else:
        db.add(
            Publicacion(
                contenido_id=contenido.id,
                codigo_pais=pais,
                visible_desde=desde,
                visible_hasta=datos.visible_hasta,
            )
        )

    db.commit()
    return _serializar_contenido_admin(contenido, db)


@router.delete(
    "/contents/{contenido_id}/publications/{codigo_pais}",
    response_model=ContenidoResponse,
    summary="Revocar licencia territorial de un país (SS-07 / RN-03)",
)
def revocar_publicacion_pais(
    contenido_id: UUID,
    codigo_pais: str,
    _: CuentaSuscriptor = Depends(require_admin),
    db: Session = Depends(get_db),
):
    contenido = db.query(Contenido).filter(Contenido.id == contenido_id).first()
    if not contenido:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Contenido no encontrado",
        )

    pub = (
        db.query(Publicacion)
        .filter(
            Publicacion.contenido_id == contenido.id,
            Publicacion.codigo_pais == codigo_pais.upper(),
        )
        .first()
    )
    if not pub:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"El título no tenía publicación registrada en {codigo_pais.upper()}",
        )

    db.delete(pub)
    db.commit()
    return _serializar_contenido_admin(contenido, db)