import json
import os
import time
from typing import Dict
import redis

REDIS_URL = os.getenv("REDIS_URL", "redis://streaming_redis:6379/0")
HEARTBEAT_TTL_SEG = 60

redis_conn = redis.Redis.from_url(REDIS_URL, decode_responses=True)


def _key_pantallas(cuenta_id: str) -> str:
    return f"pantallas_activas:{cuenta_id}"


def obtener_pantallas_activas(cuenta_id: str) -> Dict[str, dict]:
    """Devuelve dispositivos con sesión vigente y limpia automáticamente los expirados."""
    key = _key_pantallas(cuenta_id)
    raw = redis_conn.hgetall(key)
    ahora = time.time()
    activas: Dict[str, dict] = {}
    expiradas = []

    for dispositivo_id, payload_str in raw.items():
        try:
            data = json.loads(payload_str)
            if data.get("expires_at", 0) > ahora:
                activas[dispositivo_id] = data
            else:
                expiradas.append(dispositivo_id)
        except Exception:
            expiradas.append(dispositivo_id)

    if expiradas:
        redis_conn.hdel(key, *expiradas)

    return activas


def registrar_o_renovar_pantalla(
    cuenta_id: str,
    dispositivo_id: str,
    sesion_id: str,
    perfil_id: str,
    contenido_id: str,
) -> int:
    """Registra o renueva el heartbeat (TTL 60s) de un dispositivo y devuelve el total activo."""
    key = _key_pantallas(cuenta_id)
    payload = {
        "sesion_id": sesion_id,
        "perfil_id": perfil_id,
        "contenido_id": contenido_id,
        "expires_at": time.time() + HEARTBEAT_TTL_SEG,
    }
    redis_conn.hset(key, dispositivo_id, json.dumps(payload))
    redis_conn.expire(key, HEARTBEAT_TTL_SEG * 2)
    return len(obtener_pantallas_activas(cuenta_id))


def liberar_pantalla(cuenta_id: str, dispositivo_id: str) -> int:
    """Elimina un dispositivo activo al detener reproducción y devuelve pantallas restantes."""
    key = _key_pantallas(cuenta_id)
    redis_conn.hdel(key, dispositivo_id)
    return len(obtener_pantallas_activas(cuenta_id))