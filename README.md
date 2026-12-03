# API de Registro e Inicio de Sesión

Servicio REST con Node.js, Express y MongoDB para registrar usuarios, autenticar credenciales y administrar la cuenta del usuario autenticado mediante JWT. MongoDB conserva los datos entre reinicios; las contraseñas se almacenan con hash bcrypt.

Repositorio: [peru2003/Api-Registro_Login](https://github.com/peru2003/Api-Registro_Login).

## Requisitos

- Node.js 20.19 o posterior y npm.
- Una instancia de MongoDB local o una base de datos MongoDB Atlas.

## Configuración

Instala las dependencias y crea tu archivo de configuración local:

```powershell
npm install
Copy-Item .env.example .env
```

Edita `.env` y configura `MONGODB_URI`, `MONGODB_DB` y `JWT_SECRET`. Para MongoDB local, la URI predeterminada es `mongodb://127.0.0.1:27017`. Para Atlas, usa la URI de conexión de tu clúster y sigue sus [instrucciones de conexión para Node.js](https://www.mongodb.com/docs/drivers/node/current/connect/connection-targets/).

Genera una clave JWT aleatoria de al menos 32 bytes y pégala en `JWT_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

No publiques `.env` ni incluyas credenciales de MongoDB en el repositorio. La aplicación no inicia si falta `JWT_SECRET` o si tiene menos de 32 bytes; también espera a que MongoDB responda antes de abrir el puerto.

## Iniciar el servicio

```bash
npm start
```

Para desarrollo con reinicio automático:

```bash
npm run dev
```

La API queda disponible en `http://localhost:3000` (o en el puerto indicado por `PORT`). En el primer inicio se crea un índice único para que los nombres de usuario no se repitan, incluso si solo cambian mayúsculas o minúsculas.

## Rutas

Todas las solicitudes con cuerpo usan `Content-Type: application/json`. El detalle de esquemas y respuestas está en [`docs/openapi.yaml`](./docs/openapi.yaml).

| Método | Ruta | Acceso | Función |
|---|---|---|---|
| `GET` | `/` | Público | Estado del servicio y base de datos |
| `POST` | `/api/auth/register` | Público | Crear cuenta |
| `POST` | `/api/auth/login` | Público | Autenticar y recibir JWT |
| `GET` | `/api/auth/perfil` | JWT | Consultar el perfil autenticado |
| `GET` | `/api/users/me` | JWT | Leer los datos de la cuenta propia |
| `PUT` | `/api/users/me` | JWT | Cambiar el nombre y/o contraseña |
| `DELETE` | `/api/users/me` | JWT + contraseña actual | Eliminar la cuenta propia |

El JWT se envía en el encabezado `Authorization: Bearer <token>`. Las rutas de cuenta solo operan sobre el identificador del usuario dentro del token; no permiten leer ni modificar cuentas ajenas.

### Registro

```json
{
  "usuario": "abraham",
  "contraseña": "123456"
}
```

El usuario debe tener entre 3 y 30 caracteres. La contraseña requiere al menos 6 caracteres y no puede superar 72 bytes UTF-8.

### Actualización de cuenta

Se puede cambiar el usuario:

```json
{
  "usuario": "abraham_nuevo"
}
```

O cambiar la contraseña enviando la actual y la nueva:

```json
{
  "contraseñaActual": "123456",
  "nuevaContraseña": "nuevaClave789"
}
```

Cuando se cambia la contraseña, la API devuelve un JWT nuevo e invalida los tokens anteriores.

### Eliminación de cuenta

`DELETE /api/users/me` requiere el JWT y un cuerpo con la contraseña actual:

```json
{
  "contraseñaActual": "nuevaClave789"
}
```

## Persistencia

Los usuarios se guardan en la colección `usuarios` de la base indicada por `MONGODB_DB`. El registro inserta documentos, el inicio de sesión y la consulta leen desde MongoDB, la actualización modifica el documento y la eliminación lo borra. El índice único de `usuarioNormalizado` evita duplicados y protege también frente a solicitudes concurrentes.

El antiguo `data/users.example.json` queda como archivo ilustrativo; la API ya no lee ni escribe usuarios en archivos JSON. Si tienes registros previos en `data/users.json`, cópialo a esa ruta local (está excluida de Git) y ejecuta `npm run migrate:json-users`. El script conserva el nombre y el hash bcrypt, omite los usuarios que ya existan y no copia el archivo al repositorio.

## Pruebas CRUD con Postman

La colección portable está en [`postman/collections/api-registro-login-crud.postman_collection.json`](./postman/collections/api-registro-login-crud.postman_collection.json). Usa un usuario temporal generado al iniciar la colección y cubre registro, duplicado, inicio de sesión, consulta de perfil, actualización de nombre y contraseña y eliminación. La última solicitud confirma que el token queda invalidado y limpia las variables de prueba.

Mantén la API ejecutándose con `npm start` y elige `Import` en Postman para cargar la colección. No importa datos del ZIP ni contiene usuarios o contraseñas reales.

## Estructura

```text
├── data/
│   └── users.example.json
├── docs/
│   ├── informe_evidencia.md
│   └── openapi.yaml
├── src/
│   ├── db.js
│   └── server.js
├── .env.example
├── .gitignore
├── package.json
└── README.md
```
