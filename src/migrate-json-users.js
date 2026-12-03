require("dotenv").config();

const fs = require("fs");
const path = require("path");
const {
  connectDatabase,
  getUsersCollection,
  closeDatabase,
} = require("./db");

const sourceFile = path.join(__dirname, "..", "data", "users.json");

function normalizarUsuario(usuario) {
  return usuario.trim().toLocaleLowerCase("es");
}

function validarRegistros(registros) {
  if (!Array.isArray(registros)) {
    throw new Error("El archivo JSON debe contener una lista de usuarios.");
  }

  return registros.map((registro, indice) => {
    const usuario = typeof registro.usuario === "string" ? registro.usuario.trim() : "";
    const contraseñaHash = registro.contraseñaHash;

    if (
      usuario.length < 3 ||
      usuario.length > 30 ||
      typeof contraseñaHash !== "string" ||
      !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(contraseñaHash)
    ) {
      throw new Error(`El registro ${indice + 1} no tiene el formato esperado.`);
    }

    return {
      usuario,
      usuarioNormalizado: normalizarUsuario(usuario),
      contraseñaHash,
      authVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  });
}

async function migrarUsuarios() {
  if (!fs.existsSync(sourceFile)) {
    throw new Error("No se encontró data/users.json; no se migró ningún usuario.");
  }

  const registros = validarRegistros(
    JSON.parse(fs.readFileSync(sourceFile, "utf8")),
  );

  await connectDatabase();
  const collection = getUsersCollection();
  let importados = 0;
  let omitidos = 0;

  for (const registro of registros) {
    const resultado = await collection.updateOne(
      { usuarioNormalizado: registro.usuarioNormalizado },
      { $setOnInsert: registro },
      { upsert: true },
    );
    if (resultado.upsertedCount === 1) importados += 1;
    else omitidos += 1;
  }

  console.log(`Migración completada. Importados: ${importados}; existentes: ${omitidos}.`);
}

migrarUsuarios()
  .catch(() => {
    console.error("No se completó la migración. Revisa el archivo y la conexión a MongoDB.");
    process.exitCode = 1;
  })
  .finally(closeDatabase);
