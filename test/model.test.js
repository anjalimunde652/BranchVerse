import test from "node:test";
import assert from "node:assert/strict";
import { simulate, baseline } from "../src/model.js";
const run = (patch) => simulate({ ...baseline, ...patch });
test("capacity boundary has no finite mean", () =>
  assert.equal(run({ traffic: 450 }).latency, null));
test("one API loss overloads baseline", () =>
  assert.equal(run({ failure: "One API" }).status, "API saturated"));
test("cache bypass restores original demand", () =>
  assert.equal(run({ hit: 75, failure: "Cache" }).reads, 320));
test("full cache shields reads during database loss", () =>
  assert.ok(run({ hit: 100, failure: "Database" }).latency > 0));
test("cost persists during failures", () =>
  assert.equal(run({ failure: "Database" }).cost, 10950));
test("two 100/s queues at 50/s take 40ms", () =>
  assert.equal(
    run({ traffic: 50, replicas: 1, capacity: 100, db: 100 }).latency,
    40,
  ));

test("losing the only API replica is explicitly unstable", () => {
  const result = run({ replicas: 1, failure: "One API" });
  assert.equal(result.active, 0);
  assert.equal(result.apiLoad, 1);
  assert.equal(result.latency, null);
  assert.deepEqual(result.bottlenecks, ["API"]);
  assert.equal(result.status, "API saturated");
});

test("database outage saturates offered database reads", () => {
  const result = run({ failure: "Database" });
  assert.equal(result.dbLoad, 1);
  assert.equal(result.latency, null);
  assert.deepEqual(result.bottlenecks, ["Database"]);
  assert.equal(result.status, "DB saturated");
});

test("database outage remains stable when a full cache shields all reads", () => {
  const result = run({ hit: 100, failure: "Database" });
  assert.equal(result.reads, 0);
  assert.equal(result.dbLoad, 0);
  assert.ok(result.latency > 0);
  assert.deepEqual(result.bottlenecks, []);
  assert.equal(result.status, "Stable");
});

test("simultaneous API and database saturation is reported", () => {
  const result = run({
    traffic: 400,
    replicas: 1,
    capacity: 50,
    db: 100,
    hit: 0,
    failure: "One API",
  });
  assert.equal(result.active, 0);
  assert.equal(result.dbLoad, 4);
  assert.deepEqual(result.bottlenecks, ["API", "Database"]);
  assert.equal(result.status, "API and DB saturated");
});

test("multiple low-headroom resources remain reported as stable", () => {
  const result = run({
    traffic: 85,
    replicas: 1,
    capacity: 100,
    db: 100,
  });
  assert.equal(result.status, "Low headroom");
  assert.deepEqual(result.bottlenecks, []);
});

test("negative and non-finite simulation inputs are rejected", () => {
  for (const patch of [
    { traffic: -1 },
    { replicas: -1 },
    { capacity: -1 },
    { db: -1 },
    { hit: -1 },
    { apiRate: -1 },
    { dbRate: -1 },
    { cacheRate: -1 },
    { traffic: NaN },
    { traffic: Infinity },
  ]) {
    assert.throws(() => run(patch));
  }
});

test("invalid replica, capacity, cache, and failure inputs are rejected", () => {
  assert.throws(() => run({ replicas: 1.5 }));
  assert.throws(() => run({ replicas: 0 }));
  assert.throws(() => run({ replicas: 9 }));
  assert.throws(() => run({ capacity: 49 }));
  assert.throws(() => run({ db: 49 }));
  assert.throws(() => run({ hit: 101 }));
  assert.throws(() => run({ failure: "Unknown" }));
});

test("serialized results contain no Infinity or NaN values", () => {
  for (const patch of [
    {},
    { failure: "One API" },
    { failure: "Database" },
    { hit: 100, failure: "Database" },
  ]) {
    const result = run(patch);
    const serialized = JSON.stringify(result);
    assert.doesNotMatch(serialized, /NaN|Infinity|-Infinity/);

    for (const key of ["apiLoad", "dbLoad", "latency", "cost", "reads"]) {
      if (result[key] !== null) {
        assert.ok(
          Number.isFinite(result[key]),
          `${key} should remain finite for ${JSON.stringify(patch)}`,
        );
      }
    }
  }
});
