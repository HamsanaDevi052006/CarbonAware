# 🌱 Carbon-Aware Kubernetes Scheduler

A production-grade cloud-native system that dynamically schedules workloads to the lowest-carbon cloud regions while respecting cost and latency constraints.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React)                         │
│  Carbon charts · Workload map · Migration log · Cost savings    │
└───────────────────────────┬─────────────────────────────────────┘
                            │ HTTP (REST)
┌───────────────────────────▼─────────────────────────────────────┐
│                    BACKEND (Express / Node)                      │
│                                                                  │
│  /api/carbon      → current carbon intensity per region          │
│  /api/workloads   → active pods + current regions                │
│  /api/migrations  → scheduler relocation history                 │
│  /api/savings     → carbon + cost savings metrics                │
│  /api/schedule    → trigger manual scheduling decision           │
│                                                                  │
│  ┌──────────────┐    ┌─────────────────────────────────────┐    │
│  │ carbonData.js│    │ scheduler.js                        │    │
│  │              │    │                                     │    │
│  │ Simulates    │    │ Weighted scoring formula:           │    │
│  │ 6 regions    │───▶│ Score = 0.6×carbon                 │    │
│  │ with noise   │    │       + 0.25×cost                  │    │
│  │ every 30s    │    │       + 0.15×latency               │    │
│  └──────────────┘    │                                     │    │
│                      │ Hard constraints:                   │    │
│                      │  - max cost/hr                      │    │
│                      │  - max latency                      │    │
│                      │  - 5-min migration cooldown         │    │
│                      └─────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
```

---

## Scheduler Algorithm

```
Score(region) = W_carbon × carbonScore(region)
              + W_cost   × costScore(region)
              + W_latency × latencyScore(region)

Where:
  carbonScore  = normalize_inverted(carbonIntensity)  // lower CO2 → higher score
  costScore    = normalize_inverted(costPerHour)       // cheaper → higher score
  latencyScore = normalize_inverted(latency_to_users)  // lower ms → higher score

  normalize_inverted(v) = (max - v) / (max - min) × 100

Hard disqualifiers (region skipped entirely):
  - costPerHour > maxCostPerHour (default $0.065/vCPU-hr)
  - latency     > maxLatencyMs   (default 250ms)

Migration only happens when:
  bestScore - currentScore >= 10   (avoid thrashing)
  AND lastMigrated > 5 minutes ago (cooldown)
```

---

## Simulated Regions

| Region | Name | Base CO₂ (gCO₂/kWh) | Cost/hr |
|---|---|---|---|
| eu-north-1 | EU North (Stockholm) | 25 | $0.060 |
| ca-central-1 | Canada Central | 30 | $0.044 |
| us-west-2 | US West (Oregon) | 120 | $0.046 |
| eu-west-1 | EU West (Ireland) | 210 | $0.055 |
| us-east-1 | US East (Virginia) | 380 | $0.048 |
| ap-southeast-1 | AP Southeast (Singapore) | 430 | $0.058 |

---

## Quick Start (Recommended: Docker Compose)

```bash
# 1. Clone / unzip the project
cd carbon-aware-app

# 2. Run everything with one command
docker compose up --build

# 3. Open the dashboard
open http://localhost:3000

# Backend API available at http://localhost:4000
```

---

## Local Dev (No Docker)

### Backend

```bash
cd backend
npm install
npm run dev
# Runs on http://localhost:4000
```

### Frontend

```bash
cd frontend
npm install
npm start
# Runs on http://localhost:3000
# Proxies /api/* to localhost:4000 automatically
```

---

## Kubernetes (Minikube)

```bash
# 1. Start minikube
minikube start

# 2. Build images inside minikube's Docker daemon
eval $(minikube docker-env)
docker build -t carbon-backend:latest ./backend
docker build -t carbon-frontend:latest ./frontend

# 3. Apply manifests
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml

# 4. Get minikube IP
minikube ip
# Then open http://<minikube-ip>:30030 for the dashboard
# Backend API at http://<minikube-ip>:30040
```

---

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/carbon | Current carbon intensity for all regions |
| GET | /api/carbon/history | Historical snapshots (last 60) |
| GET | /api/workloads | Active workloads with region info |
| GET | /api/migrations | Recent migration events |
| GET | /api/savings | Total carbon + cost savings |
| POST | /api/schedule | Trigger a scheduling decision |

---

## Project Structure

```
carbon-aware-app/
├── backend/
│   ├── server.js        # Express API server + background tick
│   ├── carbonData.js    # Region config + data simulation
│   ├── scheduler.js     # Scoring algorithm + workload state
│   ├── package.json
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── App.jsx      # Full dashboard (all components)
│   │   ├── api.js       # API fetch helpers
│   │   └── index.js     # React entry point
│   ├── public/
│   │   └── index.html
│   ├── package.json
│   └── Dockerfile
├── k8s/
│   ├── deployment.yaml  # Backend + frontend deployments
│   └── service.yaml     # NodePort services
├── docker-compose.yml
└── README.md
```

---

## Replacing Simulated Data with Real APIs

1. Sign up at https://www.electricitymaps.com/ (free tier available)
2. In `backend/carbonData.js`, replace `getCurrentCarbonData()` with:

```js
const response = await fetch(
  `https://api.electricitymap.org/v3/carbon-intensity/latest?zone=${zoneId}`,
  { headers: { "auth-token": process.env.ELECTRICITY_MAPS_TOKEN } }
);
const { carbonIntensity } = await response.json();
```

3. Set `ELECTRICITY_MAPS_TOKEN` as an env variable in docker-compose.yml.

---

## Future Improvements

- [ ] Real Electricity Maps API integration
- [ ] Kubernetes scheduler extender webhook (replace simulation with real pod events)
- [ ] Persistent storage (PostgreSQL / TimescaleDB for history)
- [ ] Alert system when carbon exceeds threshold
- [ ] Multi-user workload profiles with custom weights
- [ ] Grafana + Prometheus metrics export
- [ ] Helm chart for production deployment