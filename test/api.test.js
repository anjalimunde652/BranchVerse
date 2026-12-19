import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { createApp } from "../server/app.js";
test("validate forks and preserve parent in MongoDB", async (t) => {
  const db = await MongoMemoryServer.create({
    instance: { args: process.platform === "win32" ? [] : ["--nounixsocket"] },
    binary: { version: "7.0.14" },
  });
  const client = new MongoClient(db.getUri());
  t.after(async () => {
    await client.close();
    await db.stop();
  });
  const app = await createApp(client.db().collection("branches"));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/api/branches";
  const list = async () => (await fetch(url)).json();
  const [root] = await list();
  const post = (config) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Demo", parent: root._id, config }),
    });
  assert.equal((await post({ ...root.config, capacity: 0 })).status, 400);
  assert.equal((await post({ ...root.config, hit: 50 })).status, 201);
  assert.equal((await post(root.config)).status, 409);
  assert.deepEqual((await list())[0], root);
});
