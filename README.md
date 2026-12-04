# Plataforma de Streaming de Video — Equipo 4 (SCRUM)

MVP desarrollado bajo metodología SCRUM para la asignatura **Métodos de Desarrollo de Software** (Universidad del Caribe), trazado a la arquitectura modular definida en el RUP.

## Equipo y Roles SCRUM

| Integrante | Rol SCRUM | Rol Técnico | Subsistemas RUP |
| :--- | :--- | :--- | :--- |
| **Abigail Hernández Contreras** | Scrum Master | Backend (Identidad) & DevOps | Infraestructura + `SS-01` |
| **Braiam Augusto Hernandez Cen** | Product Owner | Backend (Motor de Reglas y Redis) | `SS-05` (`RN-01` a `RN-05`) |
| **Jorge Enrique Soberanes Espinosa** | Development Team | Backend (Suscripciones) & QA | `SS-02` (`CUN-01`) |
| **Diego Ángel Vázquez Contreras** | Development Team | Backend (Catálogo) & Base de Datos | `SS-03` (`RN-03`) |
| **Alondra Lissette García García** | Development Team | Frontend Angular (Cuentas y Planes) | `SS-01` (`RN-05`) + `SS-02` |
| **Emily Ashanty May Alemán** | Development Team | Frontend Angular & Shaka Player | `SS-04` (`CUN-02`) |
| **Melina Alejandra Yáñez Rodríguez** | Development Team | UX/UI Figma & Frontend Admin | `SS-06` (`CUN-03`) + `SS-07` |

---

## Acceso a la Plataforma y Despliegue (MVP)

### Entorno en Producción (Despliegue en la Nube)
La aplicación web y la API REST se encuentran desplegadas en la nube (Vercel, Render, Neon PostgreSQL y Upstash Redis) para evaluación y pruebas continuas:

- **Aplicación Web (Frontend Angular):** [https://plataforma-streaming-equipo4.vercel.app](https://plataforma-streaming-equipo4.vercel.app)
- **API REST (Backend FastAPI):** [https://streame4-api.onrender.com](https://streame4-api.onrender.com)
- **Documentación interactiva (Swagger UI):** [https://streame4-api.onrender.com/docs](https://streame4-api.onrender.com/docs)
- **Verificación de estado (Healthcheck):** [https://streame4-api.onrender.com/health](https://streame4-api.onrender.com/health)

*(Nota: El backend utiliza una instancia gratuita en Render que entra en suspensión tras 15 minutos sin tráfico; el primer inicio de sesión o consulta puede tardar entre **40 y 50 segundos** en responder mientras se reactiva el servicio).*

### Ejecución Local con Docker Compose
Para levantar la base de datos PostgreSQL, Redis y el backend FastAPI en cualquier equipo local, ejecuta desde la raíz del repositorio:

    docker compose up --build -d

Una vez iniciados los contenedores, accede de forma local en:
- **Swagger UI:** `http://localhost:8000/docs`
- **Healthcheck:** `http://localhost:8000/health`

### Cuentas Semilla y Datos de Prueba
Al inicializar PostgreSQL se cargan automáticamente los 3 planes comerciales (`Básico`, `Estándar`, `Premium`), el catálogo multi-región (`MX` y `US`) y las siguientes cuentas de prueba (contraseña universal: **`Demo1234!`**):

| Correo | Contraseña | País | Rol | Configuración inicial |
| :--- | :--- | :---: | :--- | :--- |
| `suscriptor@equipo4.mx` | `Demo1234!` | `MX` | `SUSCRIPTOR` | Plan Estándar (2 pantallas), perfil titular sin NIP (`Abigail`) y perfil `Infantil` (NIP: `1234`) |
| `usuario.us@equipo4.com` | `Demo1234!` | `US` | `SUSCRIPTOR` | Plan Básico (1 pantalla), catálogo licenciado en EE. UU. (`RN-03`) |
| `admin@equipo4.mx` | `Demo1234!` | `MX` | `ADMIN` | Cuenta editorial para gestión de catálogo (`SS-06` / `SS-07`) |

---

## Diagramas de Arquitectura y Diseño (MVP)

Los archivos híbridos (imagen y fuente editable para draw.io) se encuentran en [`docs/diagramas/`](docs/diagramas/).

### 1. Arquitectura y Despliegue (Docker Compose)
![Arquitectura y Despliegue MVP](docs/diagramas/01_arquitectura_despliegue_mvp.drawio.png)

### 2. Modelo Entidad-Relación (PostgreSQL)
![Modelo Entidad-Relación MVP](docs/diagramas/02_modelo_entidad_relacion_mvp.drawio.png)

### 3. Secuencia de Reproducción y Reglas de Acceso (`CUN-02`)
![Secuencia Reproducción CUN-02](docs/diagramas/03_secuencia_reproduccion_cun02.drawio.png)

### 4. Secuencia de Contratación y Cancelación (`CUN-01`)
![Secuencia Contratación CUN-01](docs/diagramas/04_secuencia_contratacion_cun01.drawio.png)

### 5. Máquina de Estados de Suscripción
![Estados de Suscripción](docs/diagramas/05_estados_suscripcion.drawio.png)

### 6. Máquina de Estados de Sesión de Reproducción
![Estados de Sesión de Reproducción](docs/diagramas/06_estados_sesion_reproduccion.drawio.png)