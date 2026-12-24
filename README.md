# Krikbuzz Live 🏏

**A real-time cricket match centre with AI-powered commentary and match Q&A.**

Krikbuzz Live brings a live scoreboard, ball-by-ball updates, fan predictions, a leaderboard, fan chat, and an AI match assistant into one responsive application. The project includes a continuously running demo match (`demo`) so the experience can be explored without waiting for a real fixture.

## Live Demo

- **Frontend:** https://krikbuzz-live-lac.vercel.app
- **Backend API:** https://krikbuzz-live-fjsk.onrender.com/api
- **Health check:** https://krikbuzz-live-fjsk.onrender.com/api/health
- **Demo match ID:** `demo`

> The backend is hosted on a free service and may take a short time to wake up after inactivity.

## Features

- **Live scoreboard:** Automatically refreshed match score, wickets, overs, and run rate.
- **Ball-by-ball feed:** Delivery events are streamed to connected clients over WebSockets.
- **Reconnect replay:** Clients can request missed deliveries using the last received sequence number.
- **Predictions:** Fans predict the run bucket for an upcoming over (`0-5`, `6-10`, or `11+`).
- **Leaderboard:** Points are awarded for completed-over prediction results.
- **Fan chat:** Authenticated fans can send messages; rate limiting and AI moderation are applied.
- **AI commentary:** Short commentary is generated asynchronously from delivery information.
- **Ask the Match:** Fans can ask questions about the current match context.
- **Authentication and roles:** Signup/login with bearer-token authentication and fan/admin roles.
- **Responsive interface:** Mobile-first match-centre UI.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript, Tailwind CSS |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Real-time | WebSocket (`ws`) |
| Authentication | JWT, bcryptjs |
| Validation | Zod |
| AI | Google Gemini API |
| Frontend hosting | Vercel |
| Backend hosting | Render |

## Architecture

```text
Browser (Next.js)
   | REST API (HTTPS)
   | WebSocket (/ws?matchId=demo&since=<seq>)
   v
Express + TypeScript API (Render)
   |-- Authentication and role checks
   |-- Match, score, prediction, chat and Ask the Match routes
   |-- WebSocket hub and reconnect replay
   |-- Demo match simulator
   |-- AI commentary, moderation and match Q&A
   v
PostgreSQL (Prisma)
   |-- Users
   |-- Matches
   |-- Balls
   |-- Predictions
   |-- Chat messages
```

The demo simulator creates deliveries for match `demo`. Each delivery is persisted with an increasing sequence number and then broadcast to connected WebSocket clients. A reconnecting client can supply its last received sequence (`since`) to retrieve missed deliveries in order.

## Repository Structure

```text
krikbuzz-live/
├── client/                 # Next.js frontend
│   └── app/                # App Router pages and UI
├── server/                 # Express + TypeScript backend
│   ├── prisma/             # Prisma schema and migrations
│   └── src/                # API, services, simulator and WebSocket server
├── docs/                   # Project documentation
└── README.md
```

## Run Locally

### Prerequisites

- Node.js 24 (or a compatible supported Node.js version)
- npm
- PostgreSQL
- A Gemini API key for AI features

### 1. Clone the repository

```bash
git clone https://github.com/Hyder29/krikbuzz-live.git
cd krikbuzz-live
```

### 2. Configure the backend

```bash
cd server
npm install
```

Create `server/.env` using the following template. Replace every placeholder with your own local value; do not commit this file.

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/krikbuzz_live?schema=public"
DIRECT_URL="postgresql://USER:PASSWORD@HOST:5432/krikbuzz_live?schema=public"
JWT_SECRET="replace-with-a-long-random-secret"
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_MODEL="gemini-2.5-flash"
```

Apply the Prisma migrations and generate the client:

```bash
npx prisma migrate deploy
npx prisma generate
```

Start the backend in development mode:

```bash
npm run dev
```

The backend is configured to listen on port `5000` by default. Check it at `http://localhost:5000/api/health`.

### 3. Configure and run the frontend

Open a second terminal:

```bash
cd client
npm install
npm run dev
```

The frontend development server normally runs at `http://localhost:3000`. If that port is occupied, Next.js may select another port and display it in the terminal.

> **Local API configuration:** The deployed frontend currently points to the hosted backend. For local development, update the API base URL in `client/app/page.tsx` to `http://localhost:5000/api` and the WebSocket host to `ws://localhost:5000` before starting the frontend. Restore the production URLs before deploying.

## API Overview

Base URL: `https://krikbuzz-live-fjsk.onrender.com/api`

| Method | Endpoint | Purpose | Authentication |
|---|---|---|---|
| GET | `/health` | API health check | No |
| POST | `/auth/signup` | Create an account | No |
| POST | `/auth/login` | Log in | No |
| GET | `/matches` | List matches | No |
| GET | `/matches/:id/balls?since=<seq>` | Get deliveries after a sequence | No |
| GET | `/matches/:id/score` | Get current match score | No |
| GET | `/matches/:id/leaderboard` | Get prediction leaderboard | No |
| POST | `/matches/:id/predictions` | Submit an over prediction | Bearer token |
| GET | `/matches/:id/chat` | Get recent chat messages | No |
| POST | `/matches/:id/chat` | Send a chat message | Bearer token |
| POST | `/matches/:id/ask` | Ask a match question | Bearer token |

### WebSocket

Connect to:

```text
wss://krikbuzz-live-fjsk.onrender.com/ws?matchId=demo&since=0
```

The `since` value is the last delivery sequence received by the client. Ball events use the `ball` message type and carry an increasing sequence number.

### Authentication

Signup request:

```json
{
  "name": "Your Name",
  "email": "you@example.com",
  "password": "your-password"
}
```

Login request:

```json
{
  "email": "you@example.com",
  "password": "your-password"
}
```

Successful authentication returns a token and user object. Send the token on protected endpoints as:

```text
Authorization: Bearer <token>
```

## Prediction Rules

Fans select one run bucket for an upcoming over:

- `0-5`
- `6-10`
- `11+`

The prediction is locked when the over begins. The scoring implemented by the backend awards 10 points for an exact bucket and 3 points for an adjacent bucket; an incorrect non-adjacent bucket receives 0 points.

## Production Deployment

- Frontend is deployed on Vercel.
- Backend is deployed on Render.
- PostgreSQL is hosted separately and configured through backend environment variables.
- Keep all secrets in the hosting provider's environment settings. Never commit `.env` files, API keys, database passwords, or JWT secrets.

## Project Notes

- The demo match is intended to demonstrate the live experience and is simulator-generated, not a real-world fixture.
- AI functionality depends on the configured Gemini API key and provider availability/quota. The core scoreboard and delivery stream are separate from AI responses.
- The README documents the current deployed project at the time of writing; verify the live service and API behavior before a formal evaluation.

## Author

**Gulam Hyder**

GitHub: [@Hyder29](https://github.com/Hyder29)

---

*Built as a real-time full-stack cricket experience.*
