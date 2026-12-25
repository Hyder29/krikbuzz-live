
# AI Usage Log — Krikbuzz Live

## 1. AI Tools Used

- ChatGPT: Planning, debugging assistance, code explanations, documentation and development guidance.
- Google Gemini API: AI-powered match commentary, match-related Q&A and chat moderation.

## 2. How AI Was Used During Development

AI assistance was used to:
- Understand and plan the application architecture.
- Troubleshoot backend, database and deployment issues.
- Review implementation approaches for authentication and WebSocket communication.
- Improve documentation and explain technical concepts.
- Prepare test cases and debug unexpected errors.

## 3. AI Features in the Application

### AI Commentary
Gemini is used to generate short commentary from cricket delivery information. Commentary runs asynchronously so that the live delivery flow is not blocked.

### Ask the Match
Gemini answers questions using available match context retrieved from the application's database.

### Chat Moderation
Gemini assists in checking fan chat messages for abusive content before messages are accepted.

## 4. Developer Verification

AI-assisted suggestions were reviewed, integrated and tested during development. The developer remains responsible for understanding the submitted implementation, its behaviour and its limitations.

## 5. Limitations

- AI responses can be unavailable when API quotas or service limits are reached.
- AI-generated content may require validation.
- Match scores and delivery records are maintained by the application database, not invented by the language model.
- AI services are not required for the core live scoreboard and WebSocket delivery flow.
