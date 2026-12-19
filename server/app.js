import express from "express";
import { z } from "zod";
import { fields, failures, baseline, simulate } from "../src/model.js";
const settings = z.strictObject({
  ...Object.fromEntries(
    Object.entries(fields).map(([key, [, min, max, step]]) => [
      key,
      z.int().min(min).max(max).multipleOf(step),
    ]),
  ),
  failure: z.enum(failures),
});
const input = z.strictObject({
  name: z.string().trim().min(1).max(40),
  parent: z.uuid(),
  config: settings,
});
export async function createApp(collection) {
  await collection.createIndex({ name: 1 }, { unique: true });
  for (const [id, name, patch] of [
    [1, "Baseline", {}],
    [2, "Edge cache", { hit: 75 }],
    [3, "Scale out", { replicas: 5, db: 600, dbRate: 12 }],
  ]) {
    const _id = "00000000-0000-4000-8000-00000000000" + id;
    await collection.updateOne(
      { _id },
      {
        $setOnInsert: {
          name,
          config: { ...baseline, ...patch },
          parent: id === 1 ? null : _id.slice(0, -1) + "1",
        },
      },
      { upsert: true },
    );
  }
  const app = express();
  app.use(express.json({ limit: "12kb" }), express.static("dist"));
  const present = (row) => ({ ...row, result: simulate(row.config) });
  app.get("/api/branches", async (_, res) =>
    res.json(
      (await collection.find().sort({ created: 1, _id: 1 }).toArray()).map(
        present,
      ),
    ),
  );
  app.post("/api/branches", async (req, res) => {
    const parsed = input.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ error: "Check the branch name and settings." });
    const item = {
      ...parsed.data,
      _id: crypto.randomUUID(),
      created: new Date(),
    };
    if (!(await collection.findOne({ _id: item.parent })))
      return res.status(404).json({ error: "Parent branch missing." });
    await collection.insertOne(item);
    res.status(201).json(present(item));
  });
  app.use((err, req, res, next) => {
    if (err.code === 11000)
      return res.status(409).json({ error: "That name is already taken." });
    res.status(err.status || 500).json({
      error: err.status ? "Invalid request body" : "Storage unavailable",
    });
  });
  return app;
}
