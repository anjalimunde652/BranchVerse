export const fields = {
  traffic: ["Read requests / sec", 10, 1000, 10],
  replicas: ["API replicas", 1, 8, 1],
  capacity: ["Requests / sec per API", 50, 600, 10],
  db: ["Database reads / sec", 50, 1000, 10],
  hit: ["Cache hit rate (%)", 0, 100, 5],
  apiRate: ["API / hour (₹)", 1, 20, 1],
  dbRate: ["Database / hour (₹)", 1, 40, 1],
  cacheRate: ["Cache / hour (₹)", 1, 20, 1],
};
export const failures = ["None", "One API", "Cache", "Database"];
export const baseline = {
  traffic: 320,
  replicas: 3,
  capacity: 150,
  db: 350,
  hit: 0,
  apiRate: 3,
  dbRate: 6,
  cacheRate: 2,
  failure: "None",
};

function validateSimulationConfig(c) {
  if (!c || typeof c !== "object") {
    throw new TypeError("Simulation configuration must be an object.");
  }

  const numericFields = [
    "traffic",
    "replicas",
    "capacity",
    "db",
    "hit",
    "apiRate",
    "dbRate",
    "cacheRate",
  ];

  for (const key of numericFields) {
    if (typeof c[key] !== "number" || !Number.isFinite(c[key])) {
      throw new TypeError(`${key} must be a finite number.`);
    }
    if (c[key] < 0) {
      throw new RangeError(`${key} cannot be negative.`);
    }
  }

  if (!Number.isInteger(c.replicas)) {
    throw new RangeError("replicas must be a whole number.");
  }
  if (c.replicas < 1 || c.replicas > 8) {
    throw new RangeError("replicas must be between 1 and 8.");
  }
  if (c.traffic > 1000) {
    throw new RangeError("traffic must be between 0 and 1000.");
  }
  if (c.capacity < 50 || c.capacity > 600) {
    throw new RangeError("capacity must be between 50 and 600.");
  }
  if (c.db < 50 || c.db > 1000) {
    throw new RangeError("db capacity must be between 50 and 1000.");
  }
  if (c.apiRate < 1 || c.apiRate > 20) {
    throw new RangeError("apiRate must be between 1 and 20.");
  }
  if (c.dbRate < 1 || c.dbRate > 40) {
    throw new RangeError("dbRate must be between 1 and 40.");
  }
  if (c.cacheRate < 1 || c.cacheRate > 20) {
    throw new RangeError("cacheRate must be between 1 and 20.");
  }
  if (c.hit < 0 || c.hit > 100) {
    throw new RangeError("hit must be between 0 and 100.");
  }
  if (!failures.includes(c.failure)) {
    throw new RangeError("failure must be a known failure scenario.");
  }
}

export function simulate(c) {
  validateSimulationConfig(c);

  const active = c.replicas - Number(c.failure === "One API");
  const miss = c.failure === "Cache" ? 100 : 100 - c.hit;
  const reads = (c.traffic * miss) / 100;

  // A database outage sets effective database capacity to zero. The result is
  // reported explicitly instead of calculating reads / 0, and reads shielded
  // by a 100% cache hit remain valid because no database queue is offered.
  const dbOutage = c.failure === "Database";
  const limit = dbOutage ? 0 : c.db;
  const dbLoad = reads === 0 ? 0 : dbOutage ? 1 : reads / limit;

  // Losing every API replica makes the API unavailable. Represent its load as
  // 100% for a finite, serializable public response rather than returning Infinity.
  const apiLoad =
    active === 0 ? 1 : active > 0 ? c.traffic / (active * c.capacity) : 1;

  const apiBottleneck = apiLoad >= 1;
  const dbBottleneck = dbLoad >= 1;
  const bottlenecks = [
    ...(apiBottleneck ? ["API"] : []),
    ...(dbBottleneck ? ["Database"] : []),
  ];
  const blocked = apiLoad >= 1 || dbLoad >= 1;

  // Independent M/M/1 queues with uniform random routing. Cache lookup costs 1 ms.
  const latency = blocked
    ? null
    : 1000 / (c.capacity - c.traffic / active) +
      (reads ? (1000 * miss) / 100 / (limit - reads) : 0) +
      Number(c.hit > 0 && c.failure !== "Cache");

  // Failures do not remove provisioned resources from the illustrative bill.
  // API replicas, database capacity, and an enabled cache all remain billable.
  const cost =
    730 * (c.replicas * c.apiRate + c.dbRate + (c.hit ? c.cacheRate : 0));

  const status =
    bottlenecks.length === 2
      ? "API and DB saturated"
      : apiBottleneck
        ? "API saturated"
        : dbBottleneck
          ? "DB saturated"
          : Math.max(apiLoad, dbLoad) >= 0.85
            ? "Low headroom"
            : "Stable";

  return {
    active,
    reads,
    apiLoad,
    dbLoad,
    latency,
    cost,
    bottlenecks,
    status,
  };
}
