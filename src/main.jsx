import { Compare, Advice } from "./Compare";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  GitFork,
  GitBranch,
  Database,
  Server,
  Globe,
  Layers,
  RotateCcw,
} from "lucide-react";
import { simulate, fields, failures } from "./model";
import "./style.css";
const money = (n) => "₹" + n.toLocaleString("en-IN");
const ms = (n) => (n === null ? "Unstable" : n.toFixed(1) + " ms");
const pct = (n) => (isFinite(n) ? Math.round(n * 100) + "%" : "Offline");
async function request(body) {
  const r = await fetch(
    "/api/branches",
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await r.json();
  if (!r.ok) throw Error(data.error);
  return data;
}
function Flow({ c, r, change }) {
  const nodes = [
    [Globe, "Traffic", c.traffic + " req/s", null],
    [
      Server,
      "API × " + r.active,
      r.active ? pct(r.apiLoad) + " load" : "Offline",
      "One API",
    ],
    [
      Layers,
      "Cache",
      c.failure === "Cache" ? "Bypassed" : c.hit + "% hits",
      "Cache",
    ],
    [Database, "Database", r.reads + " reads/s", "Database"],
  ];
  return (
    <div className="canvas">
      <div className="line">
        <b>Request path</b>
        <span className={r.latency === null ? "bad" : "tag"}>
          {r.bottlenecks.length > 1 ? "Both saturated" : r.status}
        </span>
      </div>
      <div className="flow">
        {nodes.map(([Icon, name, value, f]) => (
          <button
            key={name}
            disabled={!f || (f === "Cache" && !c.hit)}
            className={f === c.failure ? "failed" : ""}
            onClick={() => change("failure", c.failure === f ? "None" : f)}
          >
            <Icon size={25} />
            <b>{name}</b>
            {value}
          </button>
        ))}
      </div>
      <div className="line">
        Select a component to fail or restore it.
        <button onClick={() => change("failure", "None")}>Restore all</button>
      </div>
    </div>
  );
}
function Controls({ c, change }) {
  function slider(key) {
    const [label, min, max, step] = fields[key];
    return (
      <label key={key}>
        <div className="line">
          {label}
          <b>{c[key]}</b>
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={c[key]}
          onChange={(e) => change(key, +e.target.value)}
        />
      </label>
    );
  }
  return (
    <aside>
      <h2>Parameters</h2>
      {Object.keys(fields).slice(0, 5).map(slider)}
      <label>
        Failure scenario
        <select
          value={c.failure}
          onChange={(e) => change("failure", e.target.value)}
        >
          {failures.map((f) => (
            <option key={f} disabled={f === "Cache" && !c.hit}>
              {f}
            </option>
          ))}
        </select>
      </label>
      <details>
        <summary>Sample hourly rates</summary>
        {Object.keys(fields).slice(5).map(slider)}
      </details>
    </aside>
  );
}
function Lab({ initial }) {
  const [rows, setRows] = useState(initial),
    [base, setBase] = useState(initial[1]),
    [c, set] = useState(base.config),
    [name, rename] = useState(""),
    [error, report] = useState(""),
    [busy, lock] = useState(false);
  const r = simulate(c);
  function select(row, saved = false) {
    if (
      !row ||
      (!saved &&
        (busy || (c !== base.config && !confirm("Discard draft changes?"))))
    )
      return;
    setBase(row);
    set(row.config);
    rename("");
    report("");
  }
  function change(k, v) {
    set({
      ...c,
      [k]: v,
      ...(k === "hit" && !v && c.failure === "Cache"
        ? { failure: "None" }
        : {}),
    });
  }
  async function save(e) {
    e.preventDefault();
    lock(true);
    try {
      const row = await request({ name, parent: base._id, config: c });
      setRows((prev) => [...prev, row]);
      select(row, true);
    } catch (err) {
      report(err.message);
    } finally {
      lock(false);
    }
  }
  return (
    <main>
      <div className="line top">
        <h1>Scenario lab</h1>
        <form onSubmit={save}>
          <input
            aria-label="New branch name"
            placeholder="New branch name"
            required
            maxLength="40"
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
          <button disabled={busy} className="primary">
            <GitFork size={16} /> Save fork
          </button>
        </form>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="layout">
        <div className="left">
          <div className="line">
            <label>
              <GitBranch size={16} /> Based on{" "}
              <select
                value={base._id}
                onChange={(e) =>
                  select(rows.find((x) => x._id === e.target.value))
                }
              >
                {rows.map((x) => (
                  <option key={x._id} value={x._id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => select(base)}>
              <RotateCcw size={14} /> Reset
            </button>
          </div>
          <Flow c={c} r={r} change={change} />
          <Advice c={c} r={r} />
          <Compare rows={rows} c={c} />
          <div className="stats">
            {[
              ["Mean response", ms(r.latency)],
              [
                "Database load",
                c.failure === "Database" ? "Offline" : pct(r.dbLoad),
              ],
              ["Monthly estimate", money(r.cost)],
            ].map(([k, v]) => (
              <article key={k}>
                {k}
                <strong>{v}</strong>
              </article>
            ))}
          </div>
          <section>
            <h2>Saved settings and draft</h2>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {["Scenario", "Req/s", "Failure", "Mean", "Monthly"].map(
                      (k) => (
                        <th key={k}>{k}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {[
                    { name: "Current draft", config: c, result: r },
                    ...rows,
                  ].map((x) => (
                    <tr key={x._id || "draft"}>
                      <td>
                        {x._id ? (
                          <button
                            title="Load snapshot"
                            onClick={() => select(x)}
                          >
                            {x.name}
                          </button>
                        ) : (
                          x.name
                        )}
                        {x.parent && (
                          <small>
                            ↳ from {rows.find((a) => a._id === x.parent)?.name}
                          </small>
                        )}
                      </td>
                      <td>{x.config.traffic}</td>
                      <td>{x.config.failure}</td>
                      <td>{ms(x.result.latency)}</td>
                      <td>{money(x.result.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <Controls c={c} change={change} />
      </div>
      <details>
        <summary>How estimates work</summary>Read-only model with uniform
        routing. API time = 1000 / (capacity − traffic per active replica) ms.
        Add 1 ms for enabled cache and miss fraction × 1000 / (database capacity
        − reads per second) for misses. Saturated queues have no steady mean.
        Monthly cost uses 730 hours of provisioned resources at sample rates.
        Capacity and rates are independent inputs. Loading a snapshot replaces
        unsaved edits.
      </details>
    </main>
  );
}
function App() {
  const [rows, set] = useState(),
    [error, fail] = useState(false);
  useEffect(() => {
    request()
      .then(set)
      .catch(() => fail(true));
  }, []);
  return (
    <>
      <header>
        <GitFork /> BranchVerse <span>Infrastructure simulator</span>
      </header>
      {rows ? (
        <Lab initial={rows} />
      ) : (
        <main>
          {error
            ? "Unable to load branches. Check the server and refresh."
            : "Loading scenarios…"}
        </main>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
