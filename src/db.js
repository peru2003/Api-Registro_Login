const { MongoClient } = require("mongodb");

let client;
let usuarios;

async function connectDatabase() {
  const uri = process.env.MONGODB_URI;
  const databaseName = process.env.MONGODB_DB || "api_registro_login";

  if (!uri) {
    throw new Error("Falta configurar MONGODB_URI en el archivo .env.");
  }

  client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();

  usuarios = client.db(databaseName).collection("usuarios");
  await usuarios.createIndex(
    { usuarioNormalizado: 1 },
    { unique: true, name: "usuario_normalizado_unico" },
  );

  return usuarios;
}

function getUsersCollection() {
  if (!usuarios) {
    throw new Error("La conexión a MongoDB todavía no está disponible.");
  }

  return usuarios;
}

async function closeDatabase() {
  if (client) {
    await client.close();
    client = undefined;
    usuarios = undefined;
  }
}

module.exports = { connectDatabase, getUsersCollection, closeDatabase };
