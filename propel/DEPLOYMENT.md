# 📦 KSPDB Deployment & Environment Setup Guide

## 1. Prerequisites & Version Requirements

- **Node.js**: `v18.0.0` or higher
- **npm**: `v9.0.0` or higher
- **Docker Engine**: `v20.10.0` or higher
- **Docker Compose**: `v2.0.0` or higher

---

## 2. One-Command Docker Setup

```bash
# 1. Clone repository
git clone https://github.com/Sandeep83609/Attendance-Management-System-using-face-recognition-.git
cd Attendance-Management-System-using-face-recognition-

# 2. Copy environment file
cp .env.example .env

# 3. Launch full-stack container environment
docker compose up --build
```

- **Frontend Console**: `http://localhost:3000`
- **Backend API**: `http://localhost:4000`

---

## 3. Environment Variables Reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | Optional | `4000` | Backend HTTP & WebSocket server port |
| `NODE_ENV` | Optional | `development` | Runtime mode (`development` / `production`) |
| `GEMINI_API_KEY` | Optional | *None* | Google Gemini API key for LLM dispatch summaries |
| `OPENAI_API_KEY` | Optional | *None* | OpenAI API key alternative |

---

## 4. Manual Local Development (Without Docker)

```bash
# Terminal 1: Backend
cd backend
npm install
npm run dev

# Terminal 2: Frontend
cd frontend
npm install
npm run dev
```

---

## 5. Automated Test Suite Execution

Run unit tests covering localization graph traversal, boundary detection, and noise suppression:

```bash
cd backend
npm test
```

---

## 6. Troubleshooting & Common Issues

### Port Conflicts (Ports 3000 / 4000 in use)
If port 3000 or 4000 is occupied by another process:
```bash
# Windows PowerShell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 4000).OwningProcess -Force
```

### WebSocket Proxies & SSL Termination
When deploying behind Nginx or Cloudflare, ensure WebSocket upgrades are enabled:
```nginx
location /ws {
    proxy_pass http://backend:4000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "Upgrade";
}
```
