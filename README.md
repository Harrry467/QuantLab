# QuantLab — Research & Backtesting Platform

A Next.js + Supabase + Anthropic starter for a private quantitative research library and **historical paper-backtesting** workflow.

## Included
- Next.js App Router dashboard and research upload page.
- Private Supabase Storage bucket for PDF research.
- Supabase tables for papers, strategies and backtest results.
- Server-side Anthropic PDF analysis endpoint.
- Zod-validated strategy schema (Claude output is data, not executable code).
- Long-only educational OHLC backtester with fees, slippage, equity curve, drawdown, Sharpe and trade log.
- User ownership checks in API routes.

## Important scope
This starter intentionally has **no broker connection, live trading, leverage, shorting or autonomous order execution**. Backtests are simulations, not predictions or financial recommendations. The included engine is a baseline that needs independent testing before research conclusions are relied on.

PDF analysis sends the selected PDF to Anthropic when the user explicitly presses **Analyze with Claude**. Review Anthropic's current API data-retention terms and your organization's document permissions before uploading confidential or licensed papers.

## 1. Create Supabase project
1. Create a project at https://supabase.com.
2. In **SQL Editor**, run `supabase/migrations/001_initial.sql`.
3. In **Authentication → Providers**, enable Email and configure the email template/redirect URL for your local and Vercel domains. The app uses passwordless email sign-in at `/login`.
4. Copy the project URL, anon key and service-role key from Project Settings → API.
5. The `research-papers` bucket is private. Never make it public.

## 2. Create Anthropic API key
Create an API key in the Anthropic Console. The key is used only by server routes. Do not expose it in browser code or commit it to git.

## 3. Configure environment
Copy `.env.example` to `.env.local` and fill in:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ANTHROPIC_API_KEY`
- optionally `ANTHROPIC_MODEL` and `MAX_PDF_BYTES`

The service-role key bypasses RLS. It is only imported by server-side route handlers and must remain secret.

## 4. Run locally
```bash
npm install
npm run dev
```
Open http://localhost:3000 and visit `/login` to request a passwordless sign-in link.

## 5. Deploy to Vercel
1. Push this project to a private Git repository.
2. Import it into Vercel.
3. Add the same environment variables in Vercel Project → Settings → Environment Variables.
4. Deploy. Use a Vercel Node.js runtime for the API routes.

## API endpoints
### `POST /api/papers/upload`
Multipart form with `file` (PDF). Requires a Supabase-authenticated user. Stores the PDF privately and creates a `papers` row.

### `POST /api/papers/analyze`
JSON `{ "paperId": "<uuid>" }`. Verifies ownership, downloads the private PDF, sends it to Anthropic, validates the returned JSON strategy and saves a draft.

### `POST /api/backtests/run`
JSON:
```json
{
  "strategy": {
    "name":"Example SMA cross",
    "thesis":"A simple trend-following hypothesis for educational evaluation.",
    "instrument":"GENERIC",
    "timeframe":"1d",
    "indicators":[{"name":"sma","period":10},{"name":"sma","period":30}],
    "entry":{"type":"sma_cross","fastPeriod":10,"slowPeriod":30},
    "exit":{"type":"sma_cross_down"},
    "risk":{"maxPositionPct":0.25,"stopLossPct":0.05}
  },
  "candles": [
    {"time":"2024-01-02","open":100,"high":102,"low":99,"close":101}
  ],
  "feeBps":5,
  "slippageBps":5,
  "initialCapital":10000
}
```
At least 40 OHLC candles are required. Or pass `strategyId` instead of `strategy`. This endpoint returns a result and saves it to Supabase.

## Before expanding
- Add a sign-in/sign-up UI and account recovery.
- Add CSV dataset upload, schema validation, corporate-action handling and timezone normalization.
- Add robust walk-forward and out-of-sample evaluation, survivorship-bias controls, point-in-time data and benchmark comparison.
- Add background jobs for long PDF parsing and backtests (e.g. a queue/worker); do not rely on long-running Vercel requests for large workloads.
- Add rate limits, per-user quotas, audit logs and malware/file scanning.
- Add tests for indicator calculations, fill timing, corporate actions, missing bars and edge cases.
- Add an approval workflow before marking a strategy as reviewed.

## Data model
`papers` → `strategies` → `backtests`; each row is scoped to an authenticated owner. Storage objects are under `<user_id>/<uuid>-<filename>.pdf`.
