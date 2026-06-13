# SORT/IT — Waste Segregation Scanner

A small web app that helps with at-source waste segregation: photograph or
describe an item, and it gets classified into Organic, Recyclable,
Hazardous, or Reject — with disposal instructions, tips, points, and a
sorting-history dashboard.

## Project structure

```
sortit-app/
├── api/
│   └── classify.js     # Vercel serverless function — calls Anthropic's API
├── src/
│   ├── App.jsx          # Main app component
│   ├── main.jsx         # React entry point
│   └── index.css         # Tailwind entry
├── index.html
├── package.json
├── vite.config.js
├── tailwind.config.js
└── postcss.config.js
```

## 1. Install dependencies

```bash
npm install
```

## 2. Run locally

```bash
npm run dev
```

This starts the Vite dev server. The `/api/classify` route is a Vercel
serverless function, so to test it locally you'll want the Vercel CLI:

```bash
npm install -g vercel
vercel dev
```

## 3. Get an Anthropic API key

1. Go to https://console.anthropic.com and create an API key.
2. Locally, create a `.env` file in the project root:

```
ANTHROPIC_API_KEY=sk-ant-...
```

(`vercel dev` reads this automatically. Never commit this file —
it's already in `.gitignore`.)

## 4. Deploy to Vercel

### Option A — Vercel CLI

```bash
npm install -g vercel
vercel
```

Follow the prompts to link/create a project, then deploy to production with:

```bash
vercel --prod
```

### Option B — GitHub + Vercel dashboard

1. Push this folder to a GitHub repository.
2. Go to https://vercel.com/new and import the repository.
3. Vercel will auto-detect the Vite framework — no build settings needed.

### 5. Add your API key as an environment variable on Vercel

This step is required — without it, `/api/classify` will return a 500 error.

1. In the Vercel dashboard, open your project → **Settings → Environment Variables**.
2. Add a variable:
   - **Name:** `ANTHROPIC_API_KEY`
   - **Value:** your key from console.anthropic.com
   - **Environments:** Production, Preview, Development (all)
3. Redeploy the project (Settings changes require a new deployment to take effect).

## How it works

- The frontend (`src/App.jsx`) sends a photo (as base64) or a text
  description to `/api/classify`.
- `api/classify.js` is a serverless function that adds your API key and
  forwards the request to Anthropic's Messages API — keeping the key off
  the client and avoiding browser CORS issues.
- The model returns a JSON classification, which the UI turns into a
  "Sort Ticket" with the correct bin, instructions, and a tip.
- History, points, and streaks are kept in memory (React state) — they
  reset on page reload. For persistence across sessions, you'd add a
  database (e.g. Vercel KV/Postgres) and corresponding API routes.
