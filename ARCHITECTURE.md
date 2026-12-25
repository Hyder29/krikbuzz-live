
# Krikbuzz Live — System Architecture

## 1. Overview

Krikbuzz Live is a real-time cricket match centre with AI-powered commentary and match Q&A.

The application provides:
- Live scoreboard and ball-by-ball updates.
- WebSocket-based real-time communication.
- Prediction submission and leaderboard scoring.
- Fan chat with rate limiting and AI moderation.
- AI-generated cricket commentary.
- Ask the Match functionality.
- JWT authentication and FAN/ADMIN role-based access.

The application uses a continuously running demo match with ID `demo`.

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Real-time communication | WebSocket (`ws`) |
| Authentication | JWT, bcryptjs |
| Validation | Zod |
| AI | Google Gemini API |
| Frontend hosting | Vercel |
| Backend hosting | Render |

## 3. High-Level Architecture

```mermaid
flowchart TD
    U[Fan / Admin] --> FE[Next.js Frontend]
    FE --> API[Express REST API]
    FE <-->|WebSocket| WS[WebSocket Server]
    API --> AUTH[JWT Authentication]
    API --> DB[(PostgreSQL)]
    WS --> DB
    SIM[Ball Simulator] --> DB
    SIM --> WS
    API --> AI[Gemini AI Services]
    AI --> DB
    API --> DB
```

The frontend communicates with the backend through REST APIs and WebSockets.

PostgreSQL stores match deliveries, users, predictions and chat messages. The simulator generates demo deliveries and the WebSocket server broadcasts updates to connected clients.

## 4. Database Design

The database uses five main Prisma models.

### User
- `id`: Unique user identifier.
- `name`: User name.
- `email`: Unique email address.
- `password`: Hashed password.
- `role`: FAN or ADMIN.
- `createdAt`, `updatedAt`: Timestamps.

### Match
- `id`: Unique match identifier.
- `title`: Match title.
- `teamA`, `teamB`: Participating teams.
- `status`: Match status.
- Relationships to balls, predictions and chat messages.

### Ball
- `id`: Unique delivery identifier.
- `matchId`: Associated match.
- `seq`: Increasing sequence number.
- `innings`, `over`, `ballInOver`: Delivery position.
- `runs`: Runs scored.
- `isWicket`: Wicket indicator.
- `isLegal`: Legal delivery indicator.
- `commentary`: Optional commentary.

A unique constraint on `(matchId, seq)` prevents duplicate sequence numbers within a match.

### Prediction
- `id`: Unique prediction identifier.
- `userId`, `matchId`: User and match references.
- `innings`, `over`: Prediction target.
- `bucket`: ZERO_TO_FIVE, SIX_TO_TEN or ELEVEN_PLUS.
- `points`: Awarded prediction points.
- `isScored`: Scoring status.

A unique constraint on `(userId, matchId, innings, over)` prevents multiple predictions by the same user for the same over.

### ChatMessage
- `id`: Unique message identifier.
- `userId`: Message author.
- `matchId`: Associated match.
- `text`: Message content.
- `createdAt`: Message timestamp.

## 5. Real-Time Match Flow

1. The demo simulator generates a delivery.
2. The delivery is saved in PostgreSQL.
3. A monotonically increasing sequence number identifies the delivery.
4. The WebSocket server broadcasts the ball event to connected clients.
5. Clients update the scoreboard and ball-by-ball feed.
6. If a client reconnects, it supplies its last received sequence number.
7. The server replays missed deliveries in sequence order before continuing live updates.

The demo simulator targets at least one delivery every three seconds.

## 6. Prediction System

Fans submit a prediction for the upcoming over using one of three buckets:

- `0-5`
- `6-10`
- `11+`

Predictions are locked when the target over starts.

After the over is completed:
- Exact bucket match: 10 points.
- Adjacent bucket match: 3 points.
- Incorrect bucket: 0 points.

The leaderboard displays the resulting user scores.

## 7. AI Integration

Google Gemini is used for three main capabilities:

### AI Commentary
Generates short commentary using delivery information. Commentary generation runs asynchronously so it does not block the live ball delivery flow.

### Ask the Match
Answers user questions using stored match context and delivery information.

### Chat Moderation
Checks fan messages for abusive content. The chat endpoint also applies rate limiting.

AI failures are handled with fallback or error responses where implemented. AI-generated answers should not be treated as independent live score data.

## 8. Authentication and Security

- User passwords are hashed using bcryptjs.
- JWT bearer tokens authenticate protected API requests.
- New signups receive the FAN role.
- ADMIN-only simulation requests are protected by authentication and role middleware.
- Chat messages have rate limiting and AI moderation.
- Request validation uses Zod where implemented.
- Environment variables store database and AI configuration.

The admin simulation endpoint is:

`POST /api/matches/:id/simulate`

It requires an authenticated ADMIN account.

## 9. API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/signup` | Register user |
| POST | `/api/auth/login` | Login |
| GET | `/api/matches` | List matches |
| GET | `/api/matches/:id/balls?since=:seq` | Retrieve deliveries |
| GET | `/api/matches/:id/score` | Match score |
| POST | `/api/matches/:id/predictions` | Submit prediction |
| GET | `/api/matches/:id/leaderboard` | View leaderboard |
| GET | `/api/matches/:id/chat` | Get chat messages |
| POST | `/api/matches/:id/chat` | Send chat message |
| POST | `/api/matches/:id/ask` | Ask a match question |
| POST | `/api/matches/:id/simulate` | Admin simulation |

WebSocket endpoint:

`/ws?matchId=<id>&since=<seq>`

## 10. Engineering Decisions and Trade-offs

- PostgreSQL provides persistent storage for match and user data.
- Prisma provides typed database access and schema management.
- WebSockets provide low-latency updates without repeated polling for each delivery.
- Sequence numbers support ordered delivery and reconnect replay.
- Asynchronous AI commentary avoids blocking the simulator.
- A demo simulator makes the application testable without depending on an external live cricket feed.
- The current deployment uses a single backend service. Redis-based multi-instance pub/sub can be considered for horizontal scaling.

## 11. Deployment

- Frontend: Vercel.
- Backend: Render.
- Database: Neon PostgreSQL.
- AI integration: Google Gemini API.

Environment variables are configured in deployment settings and local environment files. Real credentials must never be committed to GitHub.

## 12. Future Improvements

- Redis pub/sub for multi-instance WebSocket broadcasting.
- Automated integration and end-to-end testing.
- Offline PWA scorecard support.
- Improved monitoring and observability.
- More comprehensive match simulation and AI analytics.
