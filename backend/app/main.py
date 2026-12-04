from datetime import date, datetime, timedelta, timezone
from uuid import UUID
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.database import SessionLocal
from app.models import (
    ComprobantePago,
    Contenido,
    CuentaSuscriptor,
    Perfil,
    PlanPago,
    Publicacion,
    Suscripcion,
)
from app.routers import admin, auth, catalog, playback, profiles, subscriptions
from app.security import get_password_hash

app = FastAPI(
    title="API Plataforma de Streaming - Equipo 4",
    description="MVP SCRUM trazado a los subsistemas SS-01 a SS-08 del diseño RUP.",
    version="1.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

STREAM_MUX_BBB = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
STREAM_SHAKA_ANGEL = "https://storage.googleapis.com/shaka-demo-assets/angel-one-hls/hls.m3u8"
STREAM_SHAKA_BBB_DARK = "https://storage.googleapis.com/shaka-demo-assets/bbb-dark-truths-hls/hls.m3u8"
STREAM_SINTEL = "https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8"
STREAM_TEARS_OF_STEEL = "https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8"


def inicializar_datos_y_catalogo():
    db = SessionLocal()
    try:
        # 1. Asegurar columna categoria sin borrar datos existentes
        db.execute(
            text(
                "ALTER TABLE contenido ADD COLUMN IF NOT EXISTS "
                "categoria VARCHAR(40) NOT NULL DEFAULT 'General';"
            )
        )
        db.commit()

        ahora = datetime.now(timezone.utc)
        pw_demo = get_password_hash("Demo1234!")
        nip_demo = get_password_hash("1234")

        # 2. Cuentas demo base (si no existen)
        if not db.query(CuentaSuscriptor).first():
            cuenta_mx = CuentaSuscriptor(
                id=UUID("33333333-3333-3333-3333-333333333301"),
                correo="suscriptor@equipo4.mx",
                password_hash=pw_demo,
                pais_iso="MX",
                rol="SUSCRIPTOR",
                estado="ACTIVA",
            )
            db.add(cuenta_mx)
            db.flush()
            db.add_all(
                [
                    Perfil(
                        cuenta_id=cuenta_mx.id,
                        nombre="Abigail",
                        fecha_nacimiento=date(2004, 5, 9),
                        clasificacion_maxima="MAS_18",
                        es_titular=True,
                    ),
                    Perfil(
                        cuenta_id=cuenta_mx.id,
                        nombre="Infantil",
                        fecha_nacimiento=date(2017, 3, 15),
                        clasificacion_maxima="TODOS",
                        hash_nip=nip_demo,
                        es_titular=False,
                    ),
                ]
            )
            plan_estandar = db.query(PlanPago).filter(PlanPago.nombre == "Estándar").first()
            if plan_estandar:
                sus_mx = Suscripcion(
                    cuenta_id=cuenta_mx.id,
                    plan_id=plan_estandar.id,
                    estado="ACTIVA",
                    inicio_ciclo=ahora,
                    fin_ciclo=ahora + timedelta(days=30),
                    renovacion_automatica=True,
                )
                db.add(sus_mx)
                db.flush()
                db.add(
                    ComprobantePago(
                        suscripcion_id=sus_mx.id,
                        monto=plan_estandar.precio,
                        estado="CONFIRMADO",
                        referencia_pasarela="SEED-MX-0001",
                    )
                )

            cuenta_us = CuentaSuscriptor(
                id=UUID("33333333-3333-3333-3333-333333333302"),
                correo="usuario.us@equipo4.com",
                password_hash=pw_demo,
                pais_iso="US",
                rol="SUSCRIPTOR",
                estado="ACTIVA",
            )
            db.add(cuenta_us)
            db.flush()
            db.add(
                Perfil(
                    cuenta_id=cuenta_us.id,
                    nombre="John US",
                    fecha_nacimiento=date(1998, 8, 20),
                    clasificacion_maxima="MAS_18",
                    es_titular=True,
                )
            )
            plan_basico = db.query(PlanPago).filter(PlanPago.nombre == "Básico").first()
            if plan_basico:
                db.add(
                    Suscripcion(
                        cuenta_id=cuenta_us.id,
                        plan_id=plan_basico.id,
                        estado="ACTIVA",
                        inicio_ciclo=ahora,
                        fin_ciclo=ahora + timedelta(days=30),
                        renovacion_automatica=True,
                    )
                )

            cuenta_admin = CuentaSuscriptor(
                id=UUID("33333333-3333-3333-3333-333333333303"),
                correo="admin@equipo4.mx",
                password_hash=pw_demo,
                pais_iso="MX",
                rol="ADMIN",
                estado="ACTIVA",
            )
            db.add(cuenta_admin)
            db.flush()
            db.add(
                Perfil(
                    cuenta_id=cuenta_admin.id,
                    nombre="Admin Equipo 4",
                    fecha_nacimiento=date(2000, 1, 1),
                    clasificacion_maxima="MAS_18",
                    es_titular=True,
                )
            )
            db.commit()

        # 3. Limpiar "(Titular)", quitar NIP por defecto del perfil titular demo y categorizar títulos base
        for p in db.query(Perfil).filter(Perfil.nombre.like("%(Titular)%")).all():
            p.nombre = p.nombre.replace(" (Titular)", "").replace("(Titular)", "").strip()

        perfil_abigail = (
            db.query(Perfil)
            .filter(
                Perfil.cuenta_id == UUID("33333333-3333-3333-3333-333333333301"),
                Perfil.es_titular.is_(True),
            )
            .first()
        )
        if perfil_abigail:
            perfil_abigail.hash_nip = None

        for item in db.query(Contenido).all():
            if "Elephants Dream" in item.titulo or "Norteamérica" in item.titulo:
                item.url_stream = STREAM_SHAKA_ANGEL
                item.categoria = "Ciencia Ficción"
            elif "Big Buck Bunny" in item.titulo:
                item.url_stream = STREAM_MUX_BBB
                item.categoria = "Animación"
            elif "Sintel" in item.titulo:
                item.url_stream = STREAM_SINTEL
                item.categoria = "Aventura"
            elif "Lágrimas" in item.titulo or "Tears" in item.titulo:
                item.url_stream = STREAM_TEARS_OF_STEEL
                item.categoria = "Ciencia Ficción"

        # 4. Agregar 12 películas adicionales por categorías (idempotente)
        catalogo_extra = [
            {
                "id": UUID("44444444-4444-4444-4444-444444444401"),
                "titulo": "Horizonte Orbital",
                "sinopsis": "Una tripulación internacional lucha por reparar una estación espacial tras una tormenta solar.",
                "categoria": "Ciencia Ficción",
                "duracion_seg": 7200,
                "clasificacion": "MAS_12",
                "url_stream": STREAM_SHAKA_ANGEL,
                "paises": ["MX", "US"],
            },
            {
                "id": UUID("44444444-4444-4444-4444-444444444402"),
                "titulo": "Código Fantasma",
                "sinopsis": "Un analista de ciberseguridad descubre una red clandestina que controla satélites financieros.",
                "categoria": "Acción",
                "duracion_seg": 6540,
                "clasificacion": "MAS_15",
                "url_stream": STREAM_SHAKA_BBB_DARK,
                "paises": ["MX", "US"],
            },
            {
                "id": UUID("44444444-4444-4444-4444-444444444403"),
                "titulo": "Guardianes del Arrecife",
                "sinopsis": "Dos jóvenes biólogos exploran los cenotes y arrecifes del Caribe mexicano para salvar una especie única.",
                "categoria": "Documental",
                "duracion_seg": 5100,
                "clasificacion": "TODOS",
                "url_stream": STREAM_MUX_BBB,
                "paises": ["MX"],
            },
            {
                "id": UUID("44444444-4444-4444-4444-444444444404"),
                "titulo": "La Última Frontera Norte",
                "sinopsis": "Expedición extrema por los glaciares de Alaska enfrentando temperaturas bajo cero.",
                "categoria": "Aventura",
                "duracion_seg": 5880,
                "clasificacion": "MAS_12",
                "url_stream": STREAM_SINTEL,
                "paises": ["US"],
            },
            {
                "id": UUID("44444444-4444-4444-4444-444444444405"),
                "titulo": "Noche en Neón",
                "sinopsis": "En una metrópoli lluviosa, un detective veterano sigue la pista de un caso sin resolver.",
                "categoria": "Suspenso",
                "duracion_seg": 6900,
                "clasificacion": "MAS_18",
                "url_stream": STREAM_SHAKA_BBB_DARK,
                "paises": ["MX"],
            },
            {
                "id": UUID("44444444-4444-4444-4444-444444444406"),
                "titulo": "Pequeños Inventores",
                "sinopsis": "Un grupo de amigos construye un robot reciclado para ganar la feria nacional de ciencias.",
                "categoria": "Animación",
                "duracion_seg": 4800,
                "clasificacion": "TODOS",
                "url_stream": STREAM_MUX_BBB,
                "paises": ["MX", "US"],
            },
            {
                "id": UUID("44444444-4444-4444-4444-444444444407"),
                "titulo": "Protocolo Titanio",
                "sinopsis": "Escuadrón de rescate táctico intercepta un convoy blindado en medio del desierto.",
                "categoria": "Acción",
                "duracion_seg": 7020,
                "clasificacion": "MAS_18",
                "url_stream": STREAM_SINTEL,
                "paises": ["MX", "US"],
            },
            {
                "id": UUID("44444444-4444-4444-4444-444444444408"),
                "titulo": "Planeta Vivo: Océanos",
                "sinopsis": "Imágenes inéditas en alta definición de las criaturas abisales más misteriosas del planeta.",
                "categoria": "Documental",
                "duracion_seg": 4500,
                "clasificacion": "TODOS",
                "url_stream": STREAM_SHAKA_ANGEL,
                "paises": ["MX", "US"],
            },
            {
                "id": UUID("44444444-4444-4444-4444-444444444409"),
                "titulo": "Ecos del Abismo",
                "sinopsis": "Un equipo de espeleólogos queda atrapado tras un derrumbe en una caverna inexplorada.",
                "categoria": "Suspenso",
                "duracion_seg": 6120,
                "clasificacion": "MAS_15",
                "url_stream": STREAM_SHAKA_BBB_DARK,
                "paises": ["MX", "US"],
            },
            {
                "id": UUID("44444444-4444-4444-4444-444444444410"),
                "titulo": "Crónicas de Andrómeda",
                "sinopsis": "La primera colonia humana fuera del sistema solar recibe una señal imposible de descifrar.",
                "categoria": "Ciencia Ficción",
                "duracion_seg": 7680,
                "clasificacion": "MAS_15",
                "url_stream": STREAM_TEARS_OF_STEEL,
                "paises": ["US"],
            },
            {
                "id": UUID("44444444-4444-4444-4444-444444444411"),
                "titulo": "El Mapa de los Volcanes",
                "sinopsis": "Travesía por la cordillera volcánica siguiendo antiguas rutas comerciales.",
                "categoria": "Aventura",
                "duracion_seg": 5400,
                "clasificacion": "MAS_12",
                "url_stream": STREAM_SINTEL,
                "paises": ["MX"],
            },
            {
                "id": UUID("44444444-4444-4444-4444-444444444412"),
                "titulo": "Aventuras en la Nube",
                "sinopsis": "Un pequeño dirigible viaja por islas flotantes llevando mensajes entre pueblos mágicos.",
                "categoria": "Animación",
                "duracion_seg": 4620,
                "clasificacion": "TODOS",
                "url_stream": STREAM_MUX_BBB,
                "paises": ["MX", "US"],
            },
        ]

        for peli in catalogo_extra:
            existe = db.query(Contenido).filter(Contenido.id == peli["id"]).first()
            if not existe:
                nuevo = Contenido(
                    id=peli["id"],
                    titulo=peli["titulo"],
                    sinopsis=peli["sinopsis"],
                    categoria=peli["categoria"],
                    duracion_seg=peli["duracion_seg"],
                    clasificacion=peli["clasificacion"],
                    url_stream=peli["url_stream"],
                    activo=True,
                )
                db.add(nuevo)
                db.flush()
                for pais in peli["paises"]:
                    db.add(
                        Publicacion(
                            contenido_id=nuevo.id,
                            codigo_pais=pais,
                            visible_desde=ahora - timedelta(days=1),
                        )
                    )

        db.commit()
    finally:
        db.close()


@app.on_event("startup")
def on_startup():
    inicializar_datos_y_catalogo()


# Secuencia trazada al diseño RUP: SS-01 -> SS-02 -> SS-03 -> SS-04/SS-05 -> SS-06/SS-07
app.include_router(auth.router)
app.include_router(profiles.router)
app.include_router(subscriptions.router)
app.include_router(catalog.router)
app.include_router(playback.router)
app.include_router(admin.router)


@app.get("/", tags=["Salud"])
def root():
    return {"servicio": "STREAME4 API - Equipo 4", "docs": "/docs"}


@app.get("/health", tags=["Salud"])
def health_check():
    return {"status": "ok", "servicio": "streaming_api"}