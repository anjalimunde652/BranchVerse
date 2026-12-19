import React, { useState } from "react";
import { simulate } from "./model";
export function Compare({ rows, c }) {
  const [ids, setIds] = useState([rows[0]._id, rows[2]._id]);
  const choices = ids.map((id) => rows.find((x) => x._id === id));
  return (
    <section className="race">
      <div className="line">
        <h2>Parallel scenarios</h2>
        <b>
          {c.traffic} req/s ·{" "}
          {c.failure === "None" ? "Normal" : c.failure + " failure"}
        </b>
      </div>
      <div className="three">
        {[null, ...choices].map((row, i) => {
          const config = {
            ...(row?.config ?? c),
            traffic: c.traffic,
            failure: c.failure,
          };
          const r = simulate(config);
          return (
            <div key={i}>
              {row ? (
                <select
                  aria-label={"Comparison " + i}
                  value={row._id}
                  onChange={(e) =>
                    setIds(
                      ids.map((id, j) => (j === i - 1 ? e.target.value : id)),
                    )
                  }
                >
                  {rows.map((x) => (
                    <option key={x._id} value={x._id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              ) : (
                <b>Current settings</b>
              )}
              <strong>
                {r.latency === null ? "Unstable" : r.latency.toFixed(1) + " ms"}
              </strong>
              ₹{r.cost.toLocaleString("en-IN")} / mo
              {["API", "Database"].map((name, k) => {
                const load = k ? r.dbLoad : r.apiLoad;
                const down = k ? config.failure === "Database" : !r.active;
                return (
                  <div key={name}>
                    <div className="line">
                      {name}
                      <b>{down ? "Offline" : Math.round(load * 100) + "%"}</b>
                    </div>
                    <div className="meter">
                      <div
                        style={{
                          width: (down ? 100 : Math.min(100, load * 100)) + "%",
                          background:
                            down || load >= 1
                              ? "#d34d50"
                              : load >= 0.85
                                ? "#c18711"
                                : "#6355db",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
export function Advice({ r, c }) {
  const hints = [];
  if (!r.active) hints.push("Restore an API replica.");
  else if (r.apiLoad >= 1)
    hints.push("Increase API capacity above " + c.traffic + " req/s.");
  if (c.failure === "Database")
    hints.push(
      r.reads
        ? "Restore the database to serve cache misses."
        : "All modeled reads hit cache. Writes are excluded.",
    );
  else if (r.dbLoad >= 1)
    hints.push(
      c.failure === "Cache"
        ? "Restore caching or increase database capacity."
        : "Reduce database demand or increase read capacity above " +
            r.reads +
            " reads/s.",
    );
  if (!hints.length)
    hints.push(
      "The " +
        (r.apiLoad >= r.dbLoad ? "API tier" : "database") +
        " has the least spare capacity by percentage. Increase traffic to test its limit.",
    );
  return <p className="tip">{hints.join(" ")}</p>;
}
