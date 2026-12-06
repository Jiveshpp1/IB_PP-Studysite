# Study Space

Study Space is a responsive student workspace built with HTML, CSS, vanilla JavaScript, Express, and MySQL. Student data and authentication are stored server-side; the browser does not use local storage for application data.

## Requirements

- Node.js 20 or newer
- MySQL 8 or compatible MySQL server
- A Resend account and verified sender address if you want to enable verification or password reset emails

## TiDB Cloud setup

The server automatically creates the `DB_DATABASE` database (default `study_space`) and applies the idempotent tables from `database/schema.sql` at startup. The TiDB database user needs permission to create the database and tables. If TiDB denies `CREATE DATABASE`, create a database named `study_space` in TiDB Cloud and grant the application user access; startup will then use that existing database and create its tables.

Set these variables in the server's `.env` file using the connection details from the TiDB Cloud console. TiDB Cloud normally uses TLS and port `4000`; TLS is automatically enabled for TiDB Cloud hosts.

```dotenv
DB_HOST=your-cluster-host.tidbcloud.com
DB_PORT=4000
DB_USERNAME=your-tidb-user
DB_PASSWORD=your-tidb-password
DB_DATABASE=study_space
DB_SSL=true
# Optional, if TiDB Cloud supplied a CA certificate file:
# DB_SSL_CA=/path/to/ca.pem
```

Check `http://localhost:3000/api/health` for the database connection status. The endpoint never returns credentials. Connection and schema errors are also logged in the server terminal.

## Run locally

1. Install the dependencies with `npm install`.
2. Either let the server create the database and tables on startup, or create them manually by running `database/schema.sql` in the TiDB Cloud SQL editor. To apply the script with the MySQL CLI:

   ```sh
   mysql --ssl-mode=VERIFY_IDENTITY -h your-cluster-host.tidbcloud.com -P 4000 -u your-tidb-user -p < database/schema.sql
   ```

3. Create `.env` with the TiDB settings above and a long random `SESSION_SECRET`.
4. Email/password signup is currently available without email verification. Configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` only if you later re-enable email verification or password reset emails.
5. Start the server:

   ```sh
   npm start
   ```

6. Open [http://localhost:3000](http://localhost:3000). Do not use VS Code Live Server or open the HTML files directly: those do not run the Express API, which causes `Cannot GET /auth/google` and API request errors.

Use `npm run dev` for Node's watch mode. The server serves the frontend and API from the same origin. On a production deployment, set `NODE_ENV=production` to enable secure, HTTPS-only session cookies.

## Optional integrations

- **Google sign-in:** Set `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`. The sign-in page displays the exact callback URI the running server will send to Google. Register that complete URL under the OAuth client's **Authorized redirect URIs**. The app uses the current localhost or Codespaces (`*.github.dev`) host; configure `GOOGLE_OAUTH_REDIRECT_URI` only for a fixed custom hostname. Add origins (scheme + host, no path) under **Authorized JavaScript origins**. The app saves the exact callback URI in a short-lived, signed, HTTP-only cookie and uses it again during the token exchange.
- **AI Chat and study tools:** Add one or more of `GROQ_API_KEY`, `GEMINI_API_KEY` (or `GOOGLE_GEMINI_API_KEY` / `GOOGLE_API_KEY`), and `OPENROUTER_API_KEY`. The server tries providers in `AI_PROVIDER_ORDER` (default: `groq,gemini,openrouter`) and automatically falls through on rate limits, timeouts, network errors, and provider errors. Optional model overrides are `GROQ_MODEL`, `GEMINI_MODEL`, and `OPENROUTER_MODEL`; `AI_TIMEOUT_MS` controls each provider timeout. API keys stay on the backend. Chat messages remain saved if every configured provider is unavailable, and the UI reports the failure.
- **Email:** Set a verified Resend sender using `RESEND_FROM_EMAIL`.

The settings page reports which integrations are configured without revealing credentials.

## Included functionality

- Email/password signup without verification, secure password hashing, login, logout, password recovery when Resend is configured, and Google OAuth when configured.
- Private cookie-based sessions and server-side per-user authorization for application records.
- Class creation, editing, and deletion.
- Notebook organization, private source/document upload, and editable notes.
- Flashcard sets and cards, bulk paste import with configurable separators, AI batch generation from saved study material, flip/navigation controls, typed-answer Learn mode, and saved review counts.
- AI-generated multiple-choice quizzes from selected chat histories, notebook text, and flashcard sets; quiz taking, saved attempts, scores, and answer review.
- Assignment tracking, completion, deadlines, monthly calendar, and personal events.
- Persistent chat history and server-side AI responses with automatic Groq, Google Gemini, and OpenRouter failover.
- AI-generated study summaries, flashcard drafts, practice questions, and tutor responses.

## Not included yet

- PDF/document text extraction and notebook-grounded AI conversations.
- Google Calendar synchronization.
- AI-generated notes.

Uploaded files are limited to 5 MB and stored in MySQL. For larger-scale deployments, use private object storage and a background processing service rather than database file blobs.

## Validation

Run `npm run check` to check the Express server syntax and `npm test` for provider and flashcard-import tests. Ensure the MySQL schema is installed and required environment variables are configured before using the authenticated app.
