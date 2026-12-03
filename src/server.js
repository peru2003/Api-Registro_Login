require("dotenv").config();

const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { ObjectId } = require("mongodb");
const {
  connectDatabase,
  getUsersCollection,
  closeDatabase,
} = require("./db");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MIN_USERNAME_LENGTH = 3;
const MAX_USERNAME_LENGTH = 30;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_BYTES = 72;

app.use(cors());
app.use(express.json({ limit: "10kb" }));

function esObjetoJson(valor) {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor);
}

function normalizarUsuario(usuario) {
  return usuario.trim().toLocaleLowerCase("es");
}

function contraseñaValida(contraseña) {
  return (
    typeof contraseña === "string" &&
    contraseña.length >= MIN_PASSWORD_LENGTH &&
    Buffer.byteLength(contraseña, "utf8") <= MAX_PASSWORD_BYTES
  );
}

function crearToken(usuario) {
  return jwt.sign(
    { id: usuario._id.toString(), version: usuario.authVersion ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: "1h" },
  );
}

function usuarioPublico(usuario) {
  return {
    id: usuario._id.toString(),
    usuario: usuario.usuario,
    createdAt: usuario.createdAt,
    updatedAt: usuario.updatedAt,
  };
}

function errorDeDuplicado(error) {
  return error && error.code === 11000;
}

function responderDuplicado(res) {
  return res.status(409).json({ error: "El usuario ya está registrado." });
}

async function autenticar(req, res, next) {
  const coincidencia = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!coincidencia) {
    return res.status(401).json({ error: "Token de autenticación requerido." });
  }

  try {
    const datos = jwt.verify(coincidencia[1], process.env.JWT_SECRET);
    if (
      typeof datos.id !== "string" ||
      !ObjectId.isValid(datos.id) ||
      !Number.isInteger(datos.version)
    ) {
      return res.status(401).json({ error: "Token inválido o expirado." });
    }

    const usuario = await getUsersCollection().findOne({
      _id: new ObjectId(datos.id),
    });

    if (!usuario || (usuario.authVersion ?? 0) !== datos.version) {
      return res.status(401).json({ error: "Token inválido o expirado." });
    }

    req.usuarioAutenticado = usuario;
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(401).json({ error: "Token inválido o expirado." });
    }

    return next(error);
  }
}

app.get("/", (req, res) => {
  res.json({
    mensaje: "API de Registro e Inicio de Sesión funcionando correctamente",
    evidencia: "GA7-220501096-AA5-EV01",
    baseDatos: "MongoDB",
  });
});

app.post("/api/auth/register", async (req, res, next) => {
  if (!esObjetoJson(req.body)) {
    return res.status(400).json({
      error: "El cuerpo de la solicitud debe ser un objeto JSON.",
    });
  }

  const { usuario, contraseña } = req.body;
  if (
    typeof usuario !== "string" ||
    typeof contraseña !== "string" ||
    !usuario.trim() ||
    !contraseña
  ) {
    return res.status(400).json({
      error: "El usuario y la contraseña son obligatorios y deben ser texto.",
    });
  }

  const nombreUsuario = usuario.trim();
  if (
    nombreUsuario.length < MIN_USERNAME_LENGTH ||
    nombreUsuario.length > MAX_USERNAME_LENGTH
  ) {
    return res.status(400).json({
      error: "El usuario debe tener entre 3 y 30 caracteres.",
    });
  }

  if (!contraseñaValida(contraseña)) {
    return res.status(400).json({
      error: "La contraseña debe tener mínimo 6 caracteres y máximo 72 bytes.",
    });
  }

  try {
    const ahora = new Date();
    const nuevoUsuario = {
      usuario: nombreUsuario,
      usuarioNormalizado: normalizarUsuario(nombreUsuario),
      contraseñaHash: await bcrypt.hash(contraseña, 10),
      authVersion: 0,
      createdAt: ahora,
      updatedAt: ahora,
    };

    await getUsersCollection().insertOne(nuevoUsuario);
    return res.status(201).json({
      mensaje: "Usuario registrado correctamente.",
      usuario: nuevoUsuario.usuario,
    });
  } catch (error) {
    if (errorDeDuplicado(error)) return responderDuplicado(res);
    return next(error);
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  if (!esObjetoJson(req.body)) {
    return res.status(400).json({
      error: "El cuerpo de la solicitud debe ser un objeto JSON.",
    });
  }

  const { usuario, contraseña } = req.body;
  if (
    typeof usuario !== "string" ||
    typeof contraseña !== "string" ||
    !usuario.trim() ||
    !contraseña
  ) {
    return res.status(400).json({
      error: "El usuario y la contraseña son obligatorios y deben ser texto.",
    });
  }

  if (Buffer.byteLength(contraseña, "utf8") > MAX_PASSWORD_BYTES) {
    return res.status(400).json({
      error: "La contraseña no puede superar 72 bytes.",
    });
  }

  try {
    const usuarioEncontrado = await getUsersCollection().findOne({
      usuarioNormalizado: normalizarUsuario(usuario),
    });

    if (
      !usuarioEncontrado ||
      !(await bcrypt.compare(contraseña, usuarioEncontrado.contraseñaHash))
    ) {
      return res.status(401).json({ error: "Error en la autenticación." });
    }

    return res.status(200).json({
      mensaje: "Autenticación satisfactoria.",
      usuario: usuarioEncontrado.usuario,
      token: crearToken(usuarioEncontrado),
    });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/auth/perfil", autenticar, (req, res) => {
  res.status(200).json({
    mensaje: "Acceso autorizado.",
    usuario: req.usuarioAutenticado.usuario,
  });
});

// Las operaciones de cuenta solo afectan al usuario identificado por el JWT.
app.get("/api/users/me", autenticar, (req, res) => {
  return res.status(200).json(usuarioPublico(req.usuarioAutenticado));
});

app.put("/api/users/me", autenticar, async (req, res, next) => {
  if (!esObjetoJson(req.body)) {
    return res.status(400).json({
      error: "El cuerpo de la solicitud debe ser un objeto JSON.",
    });
  }

  const camposPermitidos = new Set([
    "usuario",
    "contraseñaActual",
    "nuevaContraseña",
  ]);
  if (Object.keys(req.body).some((campo) => !camposPermitidos.has(campo))) {
    return res.status(400).json({ error: "La solicitud contiene campos no permitidos." });
  }

  const cambiaUsuario = Object.prototype.hasOwnProperty.call(req.body, "usuario");
  const tieneContraseñaActual = Object.prototype.hasOwnProperty.call(
    req.body,
    "contraseñaActual",
  );
  const tieneNuevaContraseña = Object.prototype.hasOwnProperty.call(
    req.body,
    "nuevaContraseña",
  );

  if (!cambiaUsuario && !tieneContraseñaActual && !tieneNuevaContraseña) {
    return res.status(400).json({ error: "Indica los datos que deseas actualizar." });
  }

  if (tieneContraseñaActual !== tieneNuevaContraseña) {
    return res.status(400).json({
      error: "Para cambiar la contraseña debes enviar la actual y la nueva.",
    });
  }

  const actualizacion = { updatedAt: new Date() };
  if (cambiaUsuario) {
    if (typeof req.body.usuario !== "string") {
      return res.status(400).json({ error: "El usuario debe ser texto." });
    }
    const nombreUsuario = req.body.usuario.trim();
    if (
      nombreUsuario.length < MIN_USERNAME_LENGTH ||
      nombreUsuario.length > MAX_USERNAME_LENGTH
    ) {
      return res.status(400).json({
        error: "El usuario debe tener entre 3 y 30 caracteres.",
      });
    }
    actualizacion.usuario = nombreUsuario;
    actualizacion.usuarioNormalizado = normalizarUsuario(nombreUsuario);
  }

  let cambiaContraseña = false;
  if (tieneContraseñaActual && tieneNuevaContraseña) {
    if (
      typeof req.body.contraseñaActual !== "string" ||
      typeof req.body.nuevaContraseña !== "string" ||
      Buffer.byteLength(req.body.contraseñaActual, "utf8") > MAX_PASSWORD_BYTES ||
      !contraseñaValida(req.body.nuevaContraseña)
    ) {
      return res.status(400).json({
        error: "La contraseña nueva debe tener mínimo 6 caracteres y máximo 72 bytes.",
      });
    }

    const esLaContraseñaActual = await bcrypt.compare(
      req.body.contraseñaActual,
      req.usuarioAutenticado.contraseñaHash,
    );
    if (!esLaContraseñaActual) {
      return res.status(401).json({ error: "La contraseña actual no es correcta." });
    }

    actualizacion.contraseñaHash = await bcrypt.hash(req.body.nuevaContraseña, 10);
    cambiaContraseña = true;
  }

  const nombreNoCambio =
    !cambiaUsuario ||
    actualizacion.usuarioNormalizado === req.usuarioAutenticado.usuarioNormalizado;
  if (nombreNoCambio && !cambiaContraseña) {
    return res.status(400).json({ error: "Los datos indicados no presentan cambios." });
  }

  if (cambiaContraseña) actualizacion.authVersion = req.usuarioAutenticado.authVersion + 1;

  try {
    const resultadoActualizacion = await getUsersCollection().updateOne(
      { _id: req.usuarioAutenticado._id },
      { $set: actualizacion },
    );
    if (resultadoActualizacion.matchedCount !== 1) {
      return res.status(404).json({ error: "La cuenta ya no existe." });
    }

    const usuarioActualizado = await getUsersCollection().findOne({
      _id: req.usuarioAutenticado._id,
    });
    if (!usuarioActualizado) {
      return res.status(404).json({ error: "La cuenta ya no existe." });
    }

    const respuesta = {
      mensaje: "Datos actualizados correctamente.",
      usuario: usuarioPublico(usuarioActualizado),
    };
    if (cambiaContraseña) respuesta.token = crearToken(usuarioActualizado);
    return res.status(200).json(respuesta);
  } catch (error) {
    if (errorDeDuplicado(error)) return responderDuplicado(res);
    return next(error);
  }
});

app.delete("/api/users/me", autenticar, async (req, res, next) => {
  if (
    !esObjetoJson(req.body) ||
    typeof req.body.contraseñaActual !== "string" ||
    Buffer.byteLength(req.body.contraseñaActual, "utf8") > MAX_PASSWORD_BYTES
  ) {
    return res.status(400).json({
      error: "Envía la contraseña actual para confirmar la eliminación de la cuenta.",
    });
  }

  try {
    const contraseñaCorrecta = await bcrypt.compare(
      req.body.contraseñaActual,
      req.usuarioAutenticado.contraseñaHash,
    );
    if (!contraseñaCorrecta) {
      return res.status(401).json({ error: "La contraseña actual no es correcta." });
    }

    const resultadoEliminacion = await getUsersCollection().deleteOne({
      _id: req.usuarioAutenticado._id,
    });
    if (resultadoEliminacion.deletedCount !== 1) {
      return res.status(404).json({ error: "La cuenta ya no existe." });
    }
    return res.status(200).json({ mensaje: "La cuenta se eliminó correctamente." });
  } catch (error) {
    return next(error);
  }
});

app.use((req, res) => {
  res.status(404).json({ error: "Ruta no encontrada." });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof SyntaxError && error.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "El cuerpo de la solicitud contiene JSON inválido.",
    });
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({
      error: "El cuerpo de la solicitud excede el tamaño permitido.",
    });
  }

  console.error(error);
  return res.status(500).json({ error: "Error interno del servidor." });
});

async function startServer() {
  if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32) {
    throw new Error("Configura JWT_SECRET con al menos 32 bytes en el archivo .env.");
  }

  await connectDatabase();
  const server = app.listen(PORT, () => {
    console.log(`API conectada a MongoDB en http://localhost:${PORT}`);
  });

  async function detenerServidor() {
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  }

  process.once("SIGINT", detenerServidor);
  process.once("SIGTERM", detenerServidor);
  return server;
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error("No fue posible iniciar la API:", error.message);
    process.exit(1);
  });
}

module.exports = { app, startServer };
