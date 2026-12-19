import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { createApp } from "./app.js";
let local, client;
async function close() {
  await client?.close();
  await local?.stop({ doCleanup: false });
}
try {
  let uri = process.env.MONGODB_URI;
  if (!uri) {
    console.log(
      "Starting local MongoDB. First launch downloads the database binary.",
    );
    const dbPath = join(homedir(), ".branchverse", "data");
    await mkdir(dbPath, { recursive: true });
    local = await MongoMemoryServer.create({
      binary: { version: "7.0.14" },
      instance: {
        dbPath,
        storageEngine: "wiredTiger",
        args: process.platform === "win32" ? [] : ["--nounixsocket"],
      },
    });
    uri = local.getUri("branchverse");
  }
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 6000 });
  await client.connect();
  const app = await createApp(client.db().collection("branches"));
  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, "127.0.0.1", () =>
    console.log("Open http://127.0.0.1:" + port),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => server.close(close));
  server.on("error", async () => {
    console.error("Port unavailable. Set PORT in .env.");
    await close();
    process.exitCode = 1;
  });
} catch (error) {
  console.error(
    error.name,
    "MongoDB startup failed. Check internet access or set MONGODB_URI in .env.",
  );
  await close();
  process.exitCode = 1;
}
