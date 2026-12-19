# BranchVerse

Compare infrastructure decisions for a read-heavy API. Fork a saved design, change the traffic and simulate an outage without provisioning cloud resources.

![Scenario lab with three saved designs](demo.png)

## Local setup

Use Node 24 and npm. Extract the archive and open the directory containing package.json in VS Code. Run in PowerShell or a terminal.

    npm ci
    npm start

Open http://127.0.0.1:3000 and stop with Ctrl+C. The first start downloads MongoDB 7.0.14 using mongodb-memory-server-core. Allow internet access and time for the download. A real local mongod runs on a private loopback port with WiredTiger storage in ~/.branchverse/data. Run one instance at a time. To use your own database instead, put MONGODB_URI=mongodb://127.0.0.1:27017/branchverse in .env with your server running. PORT is optional. Keep .env private.

## One-minute demo

Load Baseline and raise traffic to 400. The database can handle 350 reads/s. Add two API replicas and observe that the database still saturates. Set cache hits to 75% and confirm 100 reads/s. Name and save a fork. Click Cache to bypass it and see the bottleneck return. Restore all and reload. Loading any saved row discards unsaved changes. Compare at equal traffic and failure settings for a fair experiment.

## Architecture and assumptions

React renders a fixed request path and draft comparison. src/model.js is a pure function shared with Express. server/app.js validates ranges and parent IDs with Zod. GET /api/branches returns saved scenarios with recomputed estimates. POST /api/branches accepts name, parent and config. MongoDB stores independent snapshots and enforces unique names. The server seeds three examples. server/start.js handles database and process lifecycle.

The model assumes Poisson arrivals, uniform random routing, exponential service and independent queues. Mean time per queue in ms equals 1000 divided by spare requests per second. Add a fixed 1 ms cache lookup when active and weight database time by miss probability. Zero hit rate disables caching. Every miss needs one read. Saturation has no finite steady-state estimate. Offered load can exceed 100%. Low headroom begins at 85%. Failed resources remain billable at illustrative hourly rates times 730. Prices and capacity are independent controls. No live cloud data, network delays, retries, writes, cache warm-up or measured benchmarks. Single-user local demo without authentication. Keep private.

## Verification

Run npm test for model cases and a disposable MongoDB API test. The latter needs the MongoDB binary even with an external database. Set MONGOMS_SYSTEM_BINARY to an existing compatible mongod executable if automatic downloads are blocked. Run npm run build for production assets and npm run format for Prettier.

## Parallel scenarios

Compare the draft with two selectable snapshots. All three receive the draft's traffic and failure setting. Change the read slider to see load bars, mean response and monthly estimates update. The lower table retains original snapshot conditions. An offline resource has zero available capacity. When demand exists, a load value of 1 represents a blocked queue for that resource, not measured utilization.

![Database outage simulation](docs/outage.png)

## Development with Code0

The following activities were part of two Code0 sessions in VS Code. The screenshots show the local development build. ChatGPT assisted with the original application, comparison UI, documentation and packaging. The simulation engine and regression tests are preserved from the local Code0 implementation.

| Activity | Code0 contribution | Verification and outcome |
|---|---|---|
| Architecture review | Traced React state, Express routes and MongoDB snapshots | The API integration test saves a child and checks that its parent stays unchanged. The UI keeps edits in a separate draft. |
| Failure handling | Identified implicit division by zero and added explicit outage behavior | Tests cover loss of the last API replica and database failure. The dashboard distinguishes offline resources from high utilization. |
| Regression testing | Added cases for invalid inputs, serialization and simultaneous saturation | A separate Windows terminal run passed 15 tests and the production build. The packaged version also passed 15 tests on Linux. |

[Packaged test results](docs/tests.txt) · [Earlier Windows dashboard](docs/0.webp)

### Code0 session evidence

| Architecture prompt | Review |
|---|---|
| ![Prompt](docs/1.webp) | ![Architecture](docs/2.webp) |
| ![Math review](docs/3.webp) | ![Findings](docs/4.webp) |
| ![Implementation request](docs/5.webp) | ![Implementation summary](docs/6.webp) |
