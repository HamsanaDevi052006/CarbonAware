// server.js
// Main Express API server for the carbon-aware scheduler backend.

const express = require("express");
const cors = require("cors");
const { getCurrentCarbonData, recordSnapshot, getCarbonHistory } = require("./carbonData");
const { runScheduler, getWorkloads, getMigrationLog, selectBestRegion } = require("./scheduler");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// ---------------------------------------------------------------------------
// In-memory stats for carbon/cost savings
// ---------------------------------------------------------------------------
let baselineCarbonIntensity = 380; // gCO2/kWh (what we'd get with no smart scheduling)
let totalCarbonSavedGrams = 0;
let totalCostSavedUSD = 0;

// ---------------------------------------------------------------------------
// Background tick: refresh carbon data + run scheduler every 30 seconds
// ---------------------------------------------------------------------------
function tick() {
  const snapshot = recordSnapshot();
  const carbonData = snapshot.readings;

  // Run scheduler and accumulate savings stats
  const result = runScheduler(carbonData);
  result.workloads.forEach((wl) => {
    // Carbon saved = difference between baseline region and current region
    const current = carbonData.find((r) => r.id === wl.currentRegion);
    if (current) {
      const saved = (baselineCarbonIntensity - current.carbonIntensity) * wl.cpuCores * (30 / 3600);
      totalCarbonSavedGrams += Math.max(0, saved);
    }
  });

  console.log(`[${new Date().toISOString()}] Scheduler tick complete`);
}

// Run immediately on start, then every 30s
tick();
setInterval(tick, 30000);

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

// GET /api/carbon — current carbon intensity for all regions
app.get("/api/carbon", (req, res) => {
  const data = getCurrentCarbonData();
  res.json({ success: true, data, timestamp: new Date().toISOString() });
});

// GET /api/carbon/history — last N snapshots
app.get("/api/carbon/history", (req, res) => {
  const history = getCarbonHistory();
  res.json({ success: true, data: history });
});

// GET /api/workloads — all active workloads and their current regions
app.get("/api/workloads", (req, res) => {
  const workloads = getWorkloads();
  const carbonData = getCurrentCarbonData();

  // Attach current carbon intensity to each workload
  const enriched = workloads.map((wl) => {
    const region = carbonData.find((r) => r.id === wl.currentRegion);
    return {
      ...wl,
      carbonIntensity: region?.carbonIntensity ?? null,
      costPerHour: region?.costPerHour ?? null,
      regionName: region?.name ?? wl.currentRegion,
    };
  });

  res.json({ success: true, data: enriched });
});

// GET /api/migrations — recent migration events
app.get("/api/migrations", (req, res) => {
  res.json({ success: true, data: getMigrationLog() });
});

// GET /api/savings — total carbon and cost savings
app.get("/api/savings", (req, res) => {
  const workloads = getWorkloads();
  const carbonData = getCurrentCarbonData();

  // Current hourly cost
  let currentHourlyCost = 0;
  let baselineHourlyCost = 0;
  const baselineRegion = carbonData.find((r) => r.id === "us-east-1");

  workloads.forEach((wl) => {
    const region = carbonData.find((r) => r.id === wl.currentRegion);
    if (region) currentHourlyCost += region.costPerHour * wl.cpuCores;
    if (baselineRegion) baselineHourlyCost += baselineRegion.costPerHour * wl.cpuCores;
  });

  totalCostSavedUSD = Math.max(0, (baselineHourlyCost - currentHourlyCost) * 24); // daily savings

  res.json({
    success: true,
    data: {
      totalCarbonSavedGrams: Math.round(totalCarbonSavedGrams),
      totalCarbonSavedKg: (totalCarbonSavedGrams / 1000).toFixed(2),
      totalCostSavedUSD: totalCostSavedUSD.toFixed(4),
      currentHourlyCostUSD: currentHourlyCost.toFixed(4),
      baselineHourlyCostUSD: baselineHourlyCost.toFixed(4),
    },
  });
});

// POST /api/schedule — manually trigger a scheduling decision for a workload
app.post("/api/schedule", (req, res) => {
  const { constraints, weights } = req.body ?? {};
  const carbonData = getCurrentCarbonData();
  const { selected, scored } = selectBestRegion(carbonData, constraints, weights);

  res.json({
    success: true,
    data: { selected, scored: scored.sort((a, b) => b.score - a.score) },
  });
});

// Health check
app.get("/health", (req, res) => res.json({ status: "ok" }));

app.listen(PORT, () => {
  console.log(`🌱 Carbon-aware backend running on http://localhost:${PORT}`);
});