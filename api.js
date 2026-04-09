// api.js
// Centralised fetch helpers for all backend endpoints.

const BASE = process.env.REACT_APP_API_URL || "http://localhost:4000";

async function get(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export const api = {
  getCarbonData: () => get("/api/carbon"),
  getCarbonHistory: () => get("/api/carbon/history"),
  getWorkloads: () => get("/api/workloads"),
  getMigrations: () => get("/api/migrations"),
  getSavings: () => get("/api/savings"),
};