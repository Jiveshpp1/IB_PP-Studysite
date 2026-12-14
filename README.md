# Study Space

Study Space is a responsive student workspace for organizing classes, keeping study materials together, and practicing with AI-powered tools.

## Features

- **Dashboard:** See your classes, notebooks, upcoming assignments, and quick links to study tools.
- **Classes and notebooks:** Organize subjects, teachers, colors, notes, conversations, and study materials.
- **Sources and materials:** Save pasted text, PDF/TXT/DOCX files (up to 5 MB), and web links in a notebook. AI tools can reuse saved notes and text from uploaded files; links remain references and are not fetched.
- **AI Docs:** Sign in to edit and save documents, generate or improve writing, reuse custom tone and style personas, and send drafts to notebooks, AI Chat, flashcards, quizzes, study tools, or the calendar.
- **Writing widgets:** Use Clever Humanizer and Clever AI Detector in AI Docs, or try the built-in natural-writing rewrite with a configured Study Space AI provider. Text entered into Clever's widgets is sent to Clever Humanizer; review its privacy information before use.
- **Global assistant:** Open the floating assistant from any page for help navigating Study Space and using its features.
- **AI chat:** Sign in to keep conversations, attach notebooks and documents for context, view Markdown and LaTeX-formatted replies, and switch to full screen. Ask for a quiz or flashcards to get interactive practice directly in the chat.
- **Study tools:** Generate summaries, flashcard drafts, practice questions, and tutor explanations from pasted material or saved notebooks, documents, conversations, flashcard sets, and uploaded files.
- **Flashcards:** Create cards by hand, import batches with custom separators, or generate sets with AI. Review cards with flip-through study and typed-answer Learn modes.
- **Quizzes:** Generate quizzes from notebooks, documents, conversations, flashcard sets, saved sources, and uploaded files; take them, review answers, and track saved attempts.
- **Assignments and calendar:** Track due dates, mark work complete, and add personal events and reminders.
- **Progress and themes:** Earn XP by studying, level up, and unlock workspace themes in the shop.
- **Account and settings:** Sign up with email and password, use Google sign-in when enabled, manage your profile, check service availability, and recover your password by email when recovery email is enabled.

## Requirements

- Node.js 20.16 or newer in the 20.x line, or Node.js 22.3 or newer
- MySQL 8 or a compatible MySQL service
- Optional: Google OAuth credentials, AI provider key(s), and a verified Resend sender address

## Run locally

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create a `.env` file with your database connection and a long random `SESSION_SECRET`:

   ```dotenv
   DB_HOST=localhost
   DB_PORT=3306
   DB_USERNAME=your-mysql-user
   DB_PASSWORD=your-mysql-password
   DB_DATABASE=study_space
   SESSION_SECRET=replace-with-a-long-random-secret
   ```

   The server creates the database and tables at startup when the database account has permission. Alternatively, run `database/schema.sql` with your MySQL client.

3. Start the app and open it in your browser:

   ```sh
   npm start
   ```

   Visit [http://localhost:3000](http://localhost:3000). For automatic restarts during development, use `npm run dev`.

The app serves its pages and API from the same origin. On an HTTPS deployment, set `NODE_ENV=production` to enable secure session cookies.

## Optional services

Configure these values in the server environment. Keep credentials private and do not put them in browser code.

- **Google sign-in:** Set `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`. In Google Cloud Console, add the app's origin as an **Authorized JavaScript origin** and its callback as an **Authorized redirect URI**. For the Render deployment use:
  - Origin: `https://ib-pp-studysite.onrender.com`
  - Redirect URI: `https://ib-pp-studysite.onrender.com/auth/google/callback`
- **AI study features:** Configure one or more of `GROQ_API_KEY`, `GEMINI_API_KEY` (or `GOOGLE_GEMINI_API_KEY` / `GOOGLE_API_KEY`), and `OPENROUTER_API_KEY`. The app uses available providers as fallbacks. Optional model and timeout settings are `AI_PROVIDER_ORDER`, `GROQ_MODEL`, `GEMINI_MODEL`, `OPENROUTER_MODEL`, and `AI_TIMEOUT_MS`.
- **Password recovery email:** Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` to enable password reset emails. Email verification is not required for sign-up.

The Settings page shows whether optional services are available.

## TiDB Cloud

For TiDB Cloud, use the cluster connection details and enable TLS (typically port `4000`):

```dotenv
DB_HOST=your-cluster-host.tidbcloud.com
DB_PORT=4000
DB_USERNAME=your-tidb-user
DB_PASSWORD=your-tidb-password
DB_DATABASE=study_space
DB_SSL=true
# Optional CA certificate:
# DB_SSL_CA=/path/to/ca.pem
```

The TiDB user needs permission to create the database and tables. If database creation is restricted, create `study_space` in TiDB Cloud and grant the app user access. Check `/api/health` for the connection status.

## Validation

Run `npm run check` to check server syntax and `npm test` to run the test suite.
