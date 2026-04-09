// carbonData.js
// Simulates real-time carbon intensity data per cloud region.
// In production, replace with Electricity Maps API or similar.

const { v4: uuidv4 } = require("uuid");

// ---------------------------------------------------------------------------
// Static region config: base carbon intensity, cost, and latency profiles
// ---------------------------------------------------------------------------
const REGIONS = [
  {
    id: "us-east-1",
    name: "US East (N. Virginia)",
    lat: 37.926,
    lng: -77.03,
    baseCarbonIntensity: 380, // gCO2/kWh
    costPerHour: 0.048, // USD per vCPU-hour
    latencyToUsers: { "us-east": 10, "eu-west": 95, "ap-south": 200 },
  },
  {
    id: "eu-west-1",
    name: "EU West (Ireland)",
    lat: 53.33,
    lng: -6.25,
    baseCarbonIntensity: 210,
    costPerHour: 0.055,
    latencyToUsers: { "us-east": 95, "eu-west": 12, "ap-south": 180 },
  },
  {
    id: "eu-north-1",
    name: "EU North (Stockholm)",
    lat: 59.33,
    lng: 18.06,
    baseCarbonIntensity: 25, // Very low — mostly hydro + nuclear
    costPerHour: 0.06,
    latencyToUsers: { "us-east": 120, "eu-west": 30, "ap-south": 210 },
  },
  {
    id: "ap-southeast-1",
    name: "AP Southeast (Singapore)",
    lat: 1.35,
    lng: 103.82,
    baseCarbonIntensity: 430,
    costPerHour: 0.058,
    latencyToUsers: { "us-east": 220, "eu-west": 190, "ap-south": 25 },
  },
  {
    id: "us-west-2",
    name: "US West (Oregon)",
    lat: 45.52,
    lng: -122.68,
    baseCarbonIntensity: 120, // High renewables
    costPerHour: 0.046,
    latencyToUsers: { "us-east": 65, "eu-west": 150, "ap-south": 170 },
  },
  {
    id: "ca-central-1",
    name: "Canada Central",
    lat: 45.5,
    lng: -73.57,
    baseCarbonIntensity: 30, // Quebec hydro
    costPerHour: 0.044,
    latencyToUsers: { "us-east": 20, "eu-west": 100, "ap-south": 230 },
  },
];

// ---------------------------------------------------------------------------
// Add realistic noise to simulate fluctuation over time
// ---------------------------------------------------------------------------
function addNoise(base, spread = 0.15) {
  const factor = 1 + (Math.random() * 2 - 1) * spread;
  return Math.round(base * factor);
}

// ---------------------------------------------------------------------------
// Get current carbon snapshot for all regions (called periodically)
// ---------------------------------------------------------------------------
function getCurrentCarbonData() {
  const timestamp = new Date().toISOString();
  return REGIONS.map((region) => ({
    ...region,
    carbonIntensity: addNoise(region.baseCarbonIntensity),
    timestamp,
  }));
}

// ---------------------------------------------------------------------------
// In-memory history: last 60 readings (1 per minute cycle in simulation)
// ---------------------------------------------------------------------------
let carbonHistory = [];
const MAX_HISTORY = 60;

function recordSnapshot() {
  const snapshot = {
    timestamp: new Date().toISOString(),
    readings: getCurrentCarbonData(),
  };
  carbonHistory.push(snapshot);
  if (carbonHistory.length > MAX_HISTORY) {
    carbonHistory.shift(); // remove oldest
  }
  return snapshot;
}

// Seed initial history with 20 past fake readings
(function seedHistory() {
  for (let i = 20; i >= 1; i--) {
    const fakeTimestamp = new Date(Date.now() - i * 60000).toISOString();
    carbonHistory.push({
      timestamp: fakeTimestamp,
      readings: REGIONS.map((r) => ({
        ...r,
        carbonIntensity: addNoise(r.baseCarbonIntensity),
        timestamp: fakeTimestamp,
      })),
    });
  }
})();

module.exports = {
  REGIONS,
  getCurrentCarbonData,
  recordSnapshot,
  getCarbonHistory: () => carbonHistory,
};