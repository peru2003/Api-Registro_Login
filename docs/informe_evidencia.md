# Evidencia GA7-220501096-AA5-EV02
## Diseño y desarrollo de servicios web - caso

### Introducción

Este proyecto implementa una API REST para registrar usuarios, autenticar credenciales y administrar la cuenta autenticada. Los datos de usuario se persisten en MongoDB y las contraseñas se almacenan como hashes bcrypt. El inicio de sesión entrega un JWT que protege las operaciones privadas.

### Objetivo general

Diseñar y codificar un servicio web para registro, autenticación y gestión persistente de usuarios, aplicando validación de datos, almacenamiento seguro de contraseñas, tokens JWT y control de versiones.

### Objetivos específicos

- Crear endpoints para registro e inicio de sesión.
- Persistir usuarios en una base de datos MongoDB.
- Validar entradas y evitar nombres de usuario duplicados.
- Proteger contraseñas con bcrypt y emitir JWT para las sesiones.
- Consultar, actualizar y eliminar la cuenta del usuario autenticado.
- Documentar el contrato mediante OpenAPI.

### Diseño de la solución

La API está construida con Node.js y Express y usa el controlador oficial de MongoDB para Node.js. Al iniciar, carga la configuración desde `.env`, conecta con la base definida por `MONGODB_URI` y `MONGODB_DB`, y crea un índice único sobre el nombre de usuario normalizado. El servidor solo empieza a escuchar cuando MongoDB está disponible.

El registro valida los datos, calcula el hash bcrypt y crea un documento en la colección `usuarios`. El inicio de sesión consulta MongoDB, compara el hash y emite un JWT. El middleware valida el token y confirma que la cuenta todavía existe y que la versión del token sigue vigente.

Las rutas de cuenta operan únicamente sobre el ID del token. La consulta devuelve los datos públicos, la actualización permite cambiar el nombre o la contraseña (validando la contraseña actual) y la eliminación exige confirmar la contraseña. Los hashes nunca se devuelven en las respuestas.

### Endpoints

| Método | Ruta | Función | Respuestas principales |
|---|---|---|---|
| GET | `/` | Verificar el servicio y mostrar MongoDB como almacenamiento | `200` |
| POST | `/api/auth/register` | Crear un usuario persistente | `201`, `400`, `409`, `500` |
| POST | `/api/auth/login` | Autenticar y emitir JWT | `200`, `400`, `401`, `500` |
| GET | `/api/auth/perfil` | Consultar perfil autenticado | `200`, `401` |
| GET | `/api/users/me` | Leer la cuenta propia | `200`, `401` |
| PUT | `/api/users/me` | Actualizar nombre y/o contraseña propios | `200`, `400`, `401`, `409` |
| DELETE | `/api/users/me` | Eliminar cuenta propia confirmando contraseña | `200`, `400`, `401` |

Todas las solicitudes con cuerpo usan `Content-Type: application/json`. Las rutas privadas requieren `Authorization: Bearer <jwt>`. La especificación completa se encuentra en [`openapi.yaml`](./openapi.yaml).

### Configuración y persistencia

Se copia `.env.example` a `.env`, se configura una URI de MongoDB local o de Atlas y se define un `JWT_SECRET` aleatorio de al menos 32 bytes. El archivo `.env` se excluye de Git para evitar publicar credenciales. Los datos se guardan en la colección `usuarios`; la API no lee ni escribe `data/users.json`. Para conservar datos previos, `npm run migrate:json-users` importa explícitamente un `data/users.json` local, valida los hashes bcrypt y omite las cuentas ya existentes. El archivo JSON se mantiene excluido de Git.

### Verificación CRUD y Postman

La colección portable [`postman/collections/api-registro-login-crud.postman_collection.json`](../postman/collections/api-registro-login-crud.postman_collection.json) incluye un usuario temporal generado por ejecución y pruebas de registro, duplicado, inicio de sesión, perfil, lectura, actualización de nombre, cambio de contraseña, revocación de token y eliminación. Se importa desde Postman con **Import** y se ejecuta con la API en `http://127.0.0.1:3000`. Al completar el flujo, la cuenta temporal se elimina y las variables generadas se limpian.

En la validación local de esta entrega, MongoDB respondió como base activa. Se comprobaron registro (`201`), duplicado (`409`), inicio de sesión y consultas (`200`), cambio de nombre y contraseña (`200`), rechazo de la contraseña anterior y revocación de tokens (`401`), eliminación (`200`) y rechazo del token después de eliminar la cuenta (`401`).

### Verificación manual sugerida

1. Iniciar MongoDB y ejecutar `npm start`.
2. Consultar `GET /` y confirmar que la API informa `MongoDB`.
3. Registrar un usuario y verificar que MongoDB conserve el documento.
4. Intentar registrar el mismo nombre con otra combinación de mayúsculas y validar `409`.
5. Iniciar sesión y usar el JWT para consultar `GET /api/users/me`.
6. Actualizar el nombre; volver a consultar y confirmar el cambio persistente.
7. Cambiar la contraseña y comprobar que se entrega un JWT nuevo y el anterior se invalida.
8. Eliminar la cuenta con `DELETE /api/users/me` y verificar que la cuenta ya no existe.
9. Reiniciar la API y comprobar que otros usuarios continúan almacenados en MongoDB.

### Conclusión

La API pasa de una persistencia local simulada a operaciones CRUD persistentes en MongoDB. Las consultas, el registro, la actualización y la eliminación usan la base de datos; la autenticación conserva bcrypt y JWT, con controles para restringir las operaciones a la cuenta autenticada.
