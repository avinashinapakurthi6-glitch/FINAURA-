# FinAura AI — Upgrade branch

FinAura is an AI-assisted personal wealth dashboard built with React, TypeScript, Vite, Firebase Authentication/Firestore, Express and Gemini.

## Run locally

1. Install Node.js 20 or newer.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and fill in your Firebase web-app configuration and server-side Gemini API key.
4. Start the app:

   ```bash
   npm run dev
   ```

5. Validate the production build and TypeScript:

   ```bash
   npm run lint
   npm run build
   ```

## Environment variables

- `GEMINI_API_KEY`: server-only Gemini API key. Never prefix this with `VITE_`.
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`: Firebase web app config used by the browser.
- `VITE_FIREBASE_MEASUREMENT_ID`: optional analytics measurement ID.

Firebase web configuration is not a substitute for security rules. Deploy the included rules with:

```bash
npx firebase-tools deploy --only firestore:rules
```

The authenticated user's UID is used to scope each `users/{uid}` document. The current rules do not implement an administrator role. If an admin console is required, add trusted Firebase custom claims and server-side authorization before exposing administrative data or actions.

## Transaction CSV import

The Transaction Analyzer accepts CSV exports only (maximum 5 MB and 5,000 rows). Files are parsed in the browser; the original file is not uploaded. Required columns are Date, Description and Amount, or Date, Description, Debit and Credit. Common alternatives such as Narration, Particulars, Withdrawal and Deposit are recognized. Optional columns: Type and Category.

Imported rows are classified with merchant keyword heuristics. Review the result before relying on categories. Duplicate rows matching date, description, amount and type are skipped. PDF and XLSX parsing are not implemented.

## AI privacy and reliability

The browser sends a limited aggregate financial summary to the Express AI endpoint, not the raw transaction list or account credentials. The Gemini key is read only by the server. The AI response is educational, may be wrong, and is not a bank statement, regulated financial advice, or a guarantee of returns. Financial values supplied by the app are not independently bank-verified.

The server includes a lightweight in-memory rate limit. For production, add Firebase ID-token verification, distributed rate limiting, monitoring, and platform-specific abuse protection before exposing the AI endpoint publicly.

## Demo and production notes

Some existing screens still contain simulated/demo experiences (including OTP and biometric flows, demo profile data, and portions of the admin console). Do not present those as verified identity checks or live bank integrations. Demo data and real customer data must be separated before production use.
