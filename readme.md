# HackGuard AI

HackGuard AI is a platform that automates hackathon project evaluation. Teams submit their project, and an AI agent reviews the code repository, the written report and the project screenshots, then produces scores and feedback for judges.

**Live demo**

| Service  | URL |
|----------|-----|
| Frontend | https://hackguard.mediahub.qzz.io |
| Backend  | https://backend.mediahub.qzz.io |

---

## How it works

1. A participant or team leader opens the submission page.
2. They provide:
   - the **GitHub repository URL**
   - a **project report** (PDF)
   - up to **5 images** of the project (screenshots, architecture diagrams, UI)
3. The backend passes the submission to the **evaluation agent**.
4. The agent uses its tools to read the materials, then evaluates the project and returns scores and feedback.
5. Results are shown in the app for the team and the judges.

## The evaluation agent

The agent has two tools:

| Tool | Purpose |
|------|---------|
| **PDF reader** | Extracts text from the submitted report so the agent can judge the idea, problem statement, approach, results and documentation quality. |
| **Image reader** | Reads the uploaded images (up to 5) so the agent can check the UI, diagrams and screenshots against what the report and repository claim. |

The agent combines the repository, report and images into a single evaluation instead of judging each in isolation.

> Add your scoring criteria here (for example: innovation, technical depth, completeness, documentation, presentation) and the score range you use.

## Tech stack

- **Frontend:** React, Vite, Tailwind CSS
- **Backend:** Node.js (`main.js`)
- **Agent:** LLM-based agent with PDF and image tools
- **Process manager:** pm2
- **Hosting:** Azure VM, exposed through Cloudflare Tunnel
- **CI/CD:** GitHub Actions (self-hosted runner on the VM)

## Project structure

```
HackGuard-AI/
├── backend/            # Node.js API and agent logic (main.js)
├── frontend/           # React app (Vite)
└── .github/workflows/  # CI/CD workflow (deploy.yml)
```

## Getting started (local)

### Prerequisites
- Node.js 20 or newer
- npm
- An API key for the LLM provider used by the agent

### 1. Clone
```bash
git clone https://github.com/priyanshunayak05/HackGuard-AI.git
cd HackGuard-AI
```

### 2. Backend
```bash
cd backend
npm install
```
Create `backend/.env`:
```env
PORT=5000
# Add your LLM API key and any other settings the backend reads
```
Start it:
```bash
node main.js
```

### 3. Frontend
```bash
cd frontend
npm install
```
Create `frontend/.env`:
```env
VITE_API_URL=http://localhost:5000
```
Start it:
```bash
npm run dev
```

Never commit `.env` files. Make sure they are listed in `.gitignore`.

## Deployment

HackGuard AI runs on an **Azure VM**. Both servers run in the background with **pm2**, and **Cloudflare Tunnel** maps the public hostnames to the local ports, so no inbound ports need to be opened on the VM.

| Public URL | Runs on the VM |
|------------|----------------|
| https://hackguard.mediahub.qzz.io | React frontend (pm2: `hackguard-frontend`) |
| https://backend.mediahub.qzz.io | Node backend (pm2: `hackguard-backend`) |

### Start the apps with pm2
```bash
# Backend
cd ~/HackGuard-AI/backend
pm2 start main.js --name hackguard-backend

# Frontend
cd ~/HackGuard-AI/frontend
pm2 start npm --name hackguard-frontend -- run dev -- --host 0.0.0.0

pm2 save
pm2 startup   # run the command it prints so apps restart after a reboot
```

Useful pm2 commands: `pm2 status`, `pm2 logs`, `pm2 restart all`, `pm2 stop all`.

### Frontend configuration for the tunnel
- Set `VITE_API_URL=https://backend.mediahub.qzz.io` in `frontend/.env` on the VM.
- Add `hackguard.mediahub.qzz.io` to `server.allowedHosts` in `vite.config.js` so Vite accepts requests through the tunnel.
- Allow the origin `https://hackguard.mediahub.qzz.io` in the backend's CORS settings.

## CI/CD

Every push to `main` triggers a GitHub Actions workflow (`.github/workflows/deploy.yml`) that runs on a **self-hosted runner installed on the Azure VM**. The workflow:

1. Pulls the latest code into `~/HackGuard-AI`
2. Installs backend dependencies and restarts `hackguard-backend`
3. Installs frontend dependencies and restarts `hackguard-frontend`
4. Saves the pm2 process list

Because the runner connects outward to GitHub, no SSH keys or open ports are needed.

## Roadmap ideas

- Build the frontend for production (`npm run build`) instead of running the dev server
- Run submitted code in isolated containers for deeper automated checks
- Export evaluation reports as PDF

## Contributing

1. Create a branch: `git checkout -b feature/your-feature`
2. Commit your changes
3. Push the branch and open a pull request into `main`

## License

Add your license here.