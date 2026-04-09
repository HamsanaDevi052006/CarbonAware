// scheduler.js
// Core scheduling decision engine.
// Scores regions using a weighted formula and selects the best placement.

// ---------------------------------------------------------------------------
// SCORING FORMULA
// Score = (W_carbon * carbonScore) + (W_cost * costScore) + (W_latency * latencyScore)
//
// Each score is normalized 0–100 (higher = better).
// Weights are configurable per workload type.
// ---------------------------------------------------------------------------

const DEFAULT_WEIGHTS = {
  carbon: 0.6, // 60% priority on carbon
  cost: 0.25, // 25% priority on cost
  latency: 0.15, // 15% priority on latency
};

// Budget and latency constraint defaults
const DEFAULT_CONSTRAINTS = {
  maxCostPerHour: 0.065, // USD — skip regions above this
  maxLatencyMs: 250, // ms — skip regions above this for user zone
  userZone: "us-east", // which user latency profile to use
};

// Cooldown: prevent re-migrating a workload within this window (ms)
const MIGRATION_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

// ---------------------------------------------------------------------------
// Normalize a value: lower rawValue → higher score (inverted scale)
// ---------------------------------------------------------------------------
function normalizeInverted(value, min, max) {
  if (max === min) return 100;
  return Math.round(((max - value) / (max - min)) * 100);
}

// ---------------------------------------------------------------------------
// Score a single region given current carbon data
// ---------------------------------------------------------------------------
function scoreRegion(region, allRegions, constraints = DEFAULT_CONSTRAINTS, weights = DEFAULT_WEIGHTS) {
  const { maxCostPerHour, maxLatencyMs, userZone } = constraints;

  // Hard constraint: skip if too expensive
  if (region.costPerHour > maxCostPerHour) {
    return { ...region, score: -1, disqualified: "cost_exceeded" };
  }

  // Hard constraint: skip if latency too high
  const latency = region.latencyToUsers[userZone] ?? 999;
  if (latency > maxLatencyMs) {
    return { ...region, score: -1, disqualified: "latency_exceeded" };
  }

  // Compute min/max across all qualified regions for normalization
  const carbonValues = allRegions.map((r) => r.carbonIntensity);
  const costValues = allRegions.map((r) => r.costPerHour);
  const latencyValues = allRegions.map((r) => r.latencyToUsers[userZone] ?? 999);

  const carbonScore = normalizeInverted(
    region.carbonIntensity,
    Math.min(...carbonValues),
    Math.max(...carbonValues)
  );

  const costScore = normalizeInverted(
    region.costPerHour,
    Math.min(...costValues),
    Math.max(...costValues)
  );

  const latencyScore = normalizeInverted(
    latency,
    Math.min(...latencyValues),
    Math.max(...latencyValues)
  );

  const totalScore =
    weights.carbon * carbonScore +
    weights.cost * costScore +
    weights.latency * latencyScore;

  return {
    ...region,
    score: Math.round(totalScore),
    breakdown: { carbonScore, costScore, latencyScore },
    latency,
    disqualified: null,
  };
}

// ---------------------------------------------------------------------------
// Select the best region for a workload
// ---------------------------------------------------------------------------
function selectBestRegion(carbonData, constraints = DEFAULT_CONSTRAINTS, weights = DEFAULT_WEIGHTS) {
  const scored = carbonData.map((r) => scoreRegion(r, carbonData, constraints, weights));
  const qualified = scored.filter((r) => r.score >= 0);

  if (qualified.length === 0) {
    // Fallback: relax constraints and pick lowest carbon
    const fallback = [...carbonData].sort((a, b) => a.carbonIntensity - b.carbonIntensity)[0];
    return { selected: fallback, scored, fallback: true };
  }

  const best = qualified.reduce((a, b) => (a.score > b.score ? a : b));
  return { selected: best, scored, fallback: false };
}

// ---------------------------------------------------------------------------
// Workload registry (in-memory, simulates a real state store)
// ---------------------------------------------------------------------------
let workloads = [
  { id: "wl-001", name: "api-server", currentRegion: "us-east-1", lastMigrated: null, cpuCores: 2 },
  { id: "wl-002", name: "ml-inference", currentRegion: "ap-southeast-1", lastMigrated: null, cpuCores: 4 },
  { id: "wl-003", name: "data-pipeline", currentRegion: "eu-west-1", lastMigrated: null, cpuCores: 2 },
  { id: "wl-004", name: "frontend-cdn", currentRegion: "us-east-1", lastMigrated: null, cpuCores: 1 },
];

// Tracks migration events for the dashboard
let migrationLog = [];

// ---------------------------------------------------------------------------
// Check if workload should migrate and do so if beneficial
// ---------------------------------------------------------------------------
function evaluateWorkload(workload, carbonData, constraints, weights) {
  const now = Date.now();

  // Respect cooldown: don't migrate too frequently
  if (workload.lastMigrated && now - new Date(workload.lastMigrated).getTime() < MIGRATION_COOLDOWN_MS) {
    return { action: "cooldown", workload };
  }

  const { selected, scored, fallback } = selectBestRegion(carbonData, constraints, weights);

  // Only migrate if the new region is meaningfully better (threshold: 10 score points)
  const currentScored = scored.find((r) => r.id === workload.currentRegion);
  const currentScore = currentScored?.score ?? 0;
  const MIGRATION_THRESHOLD = 10;

  if (selected.id !== workload.currentRegion && selected.score - currentScore >= MIGRATION_THRESHOLD) {
    const fromRegion = workload.currentRegion;
    workload.currentRegion = selected.id;
    workload.lastMigrated = new Date().toISOString();

    const event = {
      id: `evt-${Date.now()}`,
      workloadId: workload.id,
      workloadName: workload.name,
      from: fromRegion,
      to: selected.id,
      scoreBefore: currentScore,
      scoreAfter: selected.score,
      carbonSaved: (currentScored?.carbonIntensity ?? 0) - selected.carbonIntensity,
      timestamp: workload.lastMigrated,
    };

    migrationLog.unshift(event); // newest first
    if (migrationLog.length > 100) migrationLog.pop();

    return { action: "migrated", workload, event };
  }

  return { action: "no_change", workload };
}

// ---------------------------------------------------------------------------
// Run the scheduler over all workloads (called on each data refresh)
// ---------------------------------------------------------------------------
function runScheduler(carbonData, constraints = DEFAULT_CONSTRAINTS, weights = DEFAULT_WEIGHTS) {
  const results = workloads.map((wl) => evaluateWorkload(wl, carbonData, constraints, weights));
  return { workloads, results, migrationLog: migrationLog.slice(0, 20) };
}

module.exports = {
  runScheduler,
  selectBestRegion,
  scoreRegion,
  getWorkloads: () => workloads,
  getMigrationLog: () => migrationLog,
  DEFAULT_WEIGHTS,
  DEFAULT_CONSTRAINTS,
};