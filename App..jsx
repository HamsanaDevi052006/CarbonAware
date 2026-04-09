// App.jsx
// Carbon-Aware Kubernetes Scheduler Dashboard
// A single-file React dashboard — all components inline for easy reading.

import React, { useState, useEffect, useCallback } from "react";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell, Legend, RadarChart, Radar,
  PolarGrid, PolarAngleAxis,
} from "recharts";
import { api } from "./api";

// ─── Color palette ────────────────────────────────────────────────────────────
const COLORS = {
  bg: "#0a0f1a",
  panel: "#0f1824",
  border: "#1a2840",
  accent: "#00e5a0",
  accentDim: "#00a36e",
  warn: "#f5a623",
  danger: "#ff4d6d",
  muted: "#4a6380",
  text: "#c8dff5",
  textDim: "#607d99",
};

const REGION_COLORS = {
  "us-east-1": "#4FC3F7",
  "eu-west-1": "#81C784",
  "eu-north-1": "#00e5a0",
  "ap-southeast-1": "#FF8A65",
  "us-west-2": "#CE93D8",
  "ca-central-1": "#80DEEA",
};

// ─── Carbon quality helper ─────────────────────────────────────────────────────
function carbonLabel(val) {
  if (val < 50) return { label: "Excellent", color: "#00e5a0" };
  if (val < 150) return { label: "Good", color: "#81c784" };
  if (val < 300) return { label: "Moderate", color: "#f5a623" };
  return { label: "High", color: "#ff4d6d" };
}

// ─── Shared styled components ──────────────────────────────────────────────────
const Panel = ({ children, style = {}, className = "" }) => (
  <div style={{
    background: COLORS.panel,
    border: `1px solid ${COLORS.border}`,
    borderRadius: 12,
    padding: "20px 24px",
    ...style,
  }} className={className}>
    {children}
  </div>
);

const SectionTitle = ({ children, sub }) => (
  <div style={{ marginBottom: 16 }}>
    <h2 style={{ color: COLORS.text, fontSize: 13, fontWeight: 600, letterSpacing: "0.08em",
      textTransform: "uppercase", margin: 0, fontFamily: "'DM Mono', monospace" }}>
      {children}
    </h2>
    {sub && <p style={{ color: COLORS.textDim, fontSize: 11, margin: "4px 0 0", fontFamily: "sans-serif" }}>{sub}</p>}
  </div>
);

const Badge = ({ value, color }) => (
  <span style={{
    background: color + "22", color, border: `1px solid ${color}44`,
    borderRadius: 4, padding: "2px 8px", fontSize: 11, fontFamily: "'DM Mono', monospace",
    fontWeight: 600,
  }}>{value}</span>
);

// ─── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({ label, value, unit, sub, color = COLORS.accent, icon }) {
  return (
    <Panel style={{ flex: 1, minWidth: 140 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <span style={{ fontSize: 11, color: COLORS.textDim, textTransform: "uppercase",
          letterSpacing: "0.06em", fontFamily: "'DM Mono', monospace" }}>{label}</span>
        <span style={{ fontSize: 18 }}>{icon}</span>
      </div>
      <div style={{ marginTop: 10, display: "flex", alignItems: "baseline", gap: 4 }}>
        <span style={{ fontSize: 28, fontWeight: 700, color, fontFamily: "'DM Mono', monospace",
          letterSpacing: "-0.02em" }}>{value}</span>
        {unit && <span style={{ color: COLORS.textDim, fontSize: 12 }}>{unit}</span>}
      </div>
      {sub && <p style={{ color: COLORS.textDim, fontSize: 11, margin: "6px 0 0", fontFamily: "sans-serif" }}>{sub}</p>}
    </Panel>
  );
}

// ─── Region carbon card ────────────────────────────────────────────────────────
function RegionCard({ region }) {
  const q = carbonLabel(region.carbonIntensity);
  const barW = Math.min(100, (region.carbonIntensity / 500) * 100);
  return (
    <div style={{
      background: COLORS.bg, border: `1px solid ${COLORS.border}`,
      borderRadius: 10, padding: "14px 16px",
      borderLeft: `3px solid ${REGION_COLORS[region.id] || COLORS.accent}`,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.text }}>{region.name}</div>
          <div style={{ fontSize: 10, color: COLORS.textDim, fontFamily: "'DM Mono', monospace" }}>{region.id}</div>
        </div>
        <Badge value={q.label} color={q.color} />
      </div>
      <div style={{ marginTop: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
          <span style={{ fontSize: 10, color: COLORS.textDim }}>Carbon intensity</span>
          <span style={{ fontSize: 12, color: COLORS.text, fontFamily: "'DM Mono', monospace" }}>
            {region.carbonIntensity} <span style={{ color: COLORS.textDim, fontSize: 10 }}>gCO₂/kWh</span>
          </span>
        </div>
        <div style={{ background: COLORS.border, borderRadius: 3, height: 4, overflow: "hidden" }}>
          <div style={{ width: `${barW}%`, height: "100%", background: q.color,
            borderRadius: 3, transition: "width 0.5s ease" }} />
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
        <span style={{ fontSize: 10, color: COLORS.textDim }}>
          ${region.costPerHour}/vCPU-hr
        </span>
      </div>
    </div>
  );
}

// ─── Workload row ──────────────────────────────────────────────────────────────
function WorkloadRow({ wl }) {
  const q = carbonLabel(wl.carbonIntensity ?? 999);
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 12,
      padding: "10px 14px", borderRadius: 8,
      background: COLORS.bg, border: `1px solid ${COLORS.border}`,
      marginBottom: 6,
    }}>
      <div style={{ width: 8, height: 8, borderRadius: "50%", background: COLORS.accent,
        boxShadow: `0 0 6px ${COLORS.accent}` }} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 12, color: COLORS.text, fontWeight: 600 }}>{wl.name}</div>
        <div style={{ fontSize: 10, color: COLORS.textDim, fontFamily: "'DM Mono', monospace" }}>{wl.id}</div>
      </div>
      <div style={{ textAlign: "right" }}>
        <div style={{ fontSize: 11, color: REGION_COLORS[wl.currentRegion] || COLORS.text }}>
          {wl.regionName}
        </div>
        <div style={{ fontSize: 10, color: COLORS.textDim }}>
          {wl.cpuCores} vCPU
        </div>
      </div>
      <Badge value={`${wl.carbonIntensity ?? "—"} g`} color={q.color} />
    </div>
  );
}

// ─── Migration event row ───────────────────────────────────────────────────────
function MigrationRow({ event }) {
  const timeAgo = (ts) => {
    const diff = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  };
  return (
    <div style={{
      padding: "10px 14px", borderRadius: 8,
      background: COLORS.bg, border: `1px solid ${COLORS.accentDim}22`,
      marginBottom: 6, position: "relative", overflow: "hidden",
    }}>
      <div style={{
        position: "absolute", left: 0, top: 0, bottom: 0, width: 3,
        background: COLORS.accent,
      }} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.text }}>{event.workloadName}</span>
        <span style={{ fontSize: 10, color: COLORS.textDim, fontFamily: "'DM Mono', monospace" }}>
          {timeAgo(event.timestamp)}
        </span>
      </div>
      <div style={{ marginTop: 5, display: "flex", alignItems: "center", gap: 8, fontSize: 11 }}>
        <span style={{ color: COLORS.danger, fontFamily: "'DM Mono', monospace" }}>{event.from}</span>
        <span style={{ color: COLORS.textDim }}>→</span>
        <span style={{ color: COLORS.accent, fontFamily: "'DM Mono', monospace" }}>{event.to}</span>
        {event.carbonSaved > 0 && (
          <Badge value={`-${Math.round(event.carbonSaved)} gCO₂/kWh`} color={COLORS.accent} />
        )}
      </div>
    </div>
  );
}

// ─── Custom tooltip for charts ─────────────────────────────────────────────────
const DarkTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: "#0a1525", border: `1px solid ${COLORS.border}`,
      borderRadius: 8, padding: "10px 14px", fontSize: 11,
      fontFamily: "'DM Mono', monospace",
    }}>
      <p style={{ color: COLORS.textDim, margin: "0 0 6px" }}>{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color, margin: "2px 0" }}>
          {p.name}: {typeof p.value === "number" ? p.value.toFixed(1) : p.value}
        </p>
      ))}
    </div>
  );
};

// ─── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [carbonData, setCarbonData] = useState([]);
  const [carbonHistory, setCarbonHistory] = useState([]);
  const [workloads, setWorkloads] = useState([]);
  const [migrations, setMigrations] = useState([]);
  const [savings, setSavings] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAll = useCallback(async () => {
    try {
      const [c, ch, w, m, s] = await Promise.all([
        api.getCarbonData(),
        api.getCarbonHistory(),
        api.getWorkloads(),
        api.getMigrations(),
        api.getSavings(),
      ]);
      setCarbonData(c.data);
      setCarbonHistory(ch.data);
      setWorkloads(w.data);
      setMigrations(m.data);
      setSavings(s.data);
      setLastUpdated(new Date().toLocaleTimeString());
      setError(null);
    } catch (e) {
      setError("Backend unreachable — make sure the backend is running on port 4000.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 15000); // refresh every 15s
    return () => clearInterval(interval);
  }, [fetchAll]);

  // Build chart data from history: one data point per snapshot, keyed by time
  const chartData = carbonHistory.slice(-20).map((snap) => {
    const point = { time: new Date(snap.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) };
    snap.readings.forEach((r) => { point[r.id] = r.carbonIntensity; });
    return point;
  });

  // Bar chart: current carbon per region
  const barData = [...carbonData].sort((a, b) => a.carbonIntensity - b.carbonIntensity);

  // Savings metrics
  const carbonSavedKg = savings ? parseFloat(savings.totalCarbonSavedKg) : 0;
  const costSaved = savings ? parseFloat(savings.totalCostSavedUSD) : 0;
  const bestRegion = carbonData.length
    ? carbonData.reduce((a, b) => (a.carbonIntensity < b.carbonIntensity ? a : b))
    : null;

  if (loading) {
    return (
      <div style={{ background: COLORS.bg, minHeight: "100vh", display: "flex",
        alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 12 }}>
        <div style={{ width: 40, height: 40, border: `3px solid ${COLORS.border}`,
          borderTop: `3px solid ${COLORS.accent}`, borderRadius: "50%",
          animation: "spin 1s linear infinite" }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <p style={{ color: COLORS.textDim, fontFamily: "'DM Mono', monospace", fontSize: 13 }}>
          Connecting to scheduler...
        </p>
      </div>
    );
  }

  return (
    <div style={{ background: COLORS.bg, minHeight: "100vh", fontFamily: "sans-serif",
      color: COLORS.text }}>
      {/* Google Fonts */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;700&display=swap');
        * { box-sizing: border-box; }
        body { margin: 0; background: ${COLORS.bg}; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: ${COLORS.bg}; }
        ::-webkit-scrollbar-thumb { background: ${COLORS.border}; border-radius: 3px; }
      `}</style>

      {/* Header */}
      <div style={{ borderBottom: `1px solid ${COLORS.border}`, padding: "16px 32px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        background: COLORS.panel }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: COLORS.accent + "22",
            border: `1px solid ${COLORS.accent}44`, display: "flex", alignItems: "center",
            justifyContent: "center", fontSize: 16 }}>🌱</div>
          <div>
            <h1 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: COLORS.text,
              fontFamily: "'DM Sans', sans-serif" }}>Carbon-Aware Scheduler</h1>
            <p style={{ margin: 0, fontSize: 10, color: COLORS.textDim,
              fontFamily: "'DM Mono', monospace" }}>Kubernetes Workload Optimizer</p>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {error && (
            <span style={{ fontSize: 11, color: COLORS.danger, fontFamily: "'DM Mono', monospace" }}>
              ⚠ {error}
            </span>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: COLORS.accent,
              boxShadow: `0 0 6px ${COLORS.accent}` }} />
            <span style={{ fontSize: 11, color: COLORS.textDim, fontFamily: "'DM Mono', monospace" }}>
              Last sync: {lastUpdated || "—"}
            </span>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div style={{ padding: "24px 32px", maxWidth: 1400, margin: "0 auto" }}>

        {/* Stat row */}
        <div style={{ display: "flex", gap: 16, marginBottom: 24, flexWrap: "wrap" }}>
          <StatCard label="Carbon Saved" value={carbonSavedKg.toFixed(2)} unit="kg CO₂"
            sub="vs. baseline (us-east-1)" color={COLORS.accent} icon="🌿" />
          <StatCard label="Cost Saved" value={`$${costSaved.toFixed(4)}`} unit="/ day"
            sub="vs. single-region deployment" color="#81c784" icon="💰" />
          <StatCard label="Active Workloads" value={workloads.length} unit="pods"
            sub="scheduled across regions" color="#4FC3F7" icon="⚡" />
          <StatCard label="Best Region"
            value={bestRegion ? bestRegion.carbonIntensity : "—"} unit="gCO₂/kWh"
            sub={bestRegion?.name ?? ""}
            color={COLORS.accent} icon="📍" />
          <StatCard label="Migration Events" value={migrations.length} unit="total"
            sub="workload relocations" color={COLORS.warn} icon="🔀" />
        </div>

        {/* Row 2: Line chart + Region cards */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 380px", gap: 16, marginBottom: 16 }}>
          <Panel>
            <SectionTitle sub="gCO₂/kWh — last 20 readings">Carbon Intensity Over Time</SectionTitle>
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
                  <XAxis dataKey="time" tick={{ fill: COLORS.textDim, fontSize: 10 }}
                    axisLine={{ stroke: COLORS.border }} tickLine={false} />
                  <YAxis tick={{ fill: COLORS.textDim, fontSize: 10 }}
                    axisLine={{ stroke: COLORS.border }} tickLine={false} />
                  <Tooltip content={<DarkTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 10, color: COLORS.textDim }} />
                  {Object.entries(REGION_COLORS).map(([regionId, color]) => (
                    <Line key={regionId} type="monotone" dataKey={regionId}
                      stroke={color} strokeWidth={1.5} dot={false} name={regionId} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: 240, display: "flex", alignItems: "center",
                justifyContent: "center", color: COLORS.textDim, fontSize: 12 }}>
                Collecting data...
              </div>
            )}
          </Panel>

          <Panel>
            <SectionTitle sub="Current readings">Region Carbon Levels</SectionTitle>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 280,
              overflowY: "auto" }}>
              {barData.map((r) => <RegionCard key={r.id} region={r} />)}
            </div>
          </Panel>
        </div>

        {/* Row 3: Bar chart + Workloads + Migrations */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
          {/* Bar chart */}
          <Panel>
            <SectionTitle sub="Sorted by carbon (lower = greener)">Region Comparison</SectionTitle>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={barData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} horizontal={false} />
                <XAxis type="number" tick={{ fill: COLORS.textDim, fontSize: 10 }}
                  axisLine={{ stroke: COLORS.border }} tickLine={false} />
                <YAxis type="category" dataKey="id" tick={{ fill: COLORS.textDim, fontSize: 10 }}
                  axisLine={{ stroke: COLORS.border }} tickLine={false} width={95} />
                <Tooltip content={<DarkTooltip />} />
                <Bar dataKey="carbonIntensity" name="gCO₂/kWh" radius={[0, 4, 4, 0]}>
                  {barData.map((entry) => {
                    const q = carbonLabel(entry.carbonIntensity);
                    return <Cell key={entry.id} fill={q.color} fillOpacity={0.8} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Panel>

          {/* Active workloads */}
          <Panel>
            <SectionTitle sub="Current pod placement">Active Workloads</SectionTitle>
            <div style={{ maxHeight: 240, overflowY: "auto" }}>
              {workloads.length > 0
                ? workloads.map((wl) => <WorkloadRow key={wl.id} wl={wl} />)
                : <p style={{ color: COLORS.textDim, fontSize: 12 }}>No workloads found.</p>}
            </div>
          </Panel>

          {/* Migration log */}
          <Panel>
            <SectionTitle sub="Scheduler relocations">Migration Events</SectionTitle>
            <div style={{ maxHeight: 240, overflowY: "auto" }}>
              {migrations.length > 0
                ? migrations.slice(0, 10).map((ev) => <MigrationRow key={ev.id} event={ev} />)
                : (
                  <div style={{ textAlign: "center", padding: "30px 0" }}>
                    <p style={{ color: COLORS.textDim, fontSize: 12 }}>No migrations yet.</p>
                    <p style={{ color: COLORS.textDim, fontSize: 11 }}>
                      Scheduler checks every 30s. Migrations occur when a better region is found.
                    </p>
                  </div>
                )}
            </div>
          </Panel>
        </div>

        {/* Footer */}
        <div style={{ marginTop: 24, textAlign: "center", color: COLORS.textDim, fontSize: 11,
          fontFamily: "'DM Mono', monospace" }}>
          Carbon-Aware Scheduler · Auto-refreshes every 15s ·{" "}
          <span style={{ color: COLORS.accent }}>Weighted score = 0.6×carbon + 0.25×cost + 0.15×latency</span>
        </div>
      </div>
    </div>
  );
}