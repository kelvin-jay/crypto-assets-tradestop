# Crypto App Backend + Frontend

This project runs a React + Vite frontend with an Express backend and MongoDB.

## Stack

- Frontend: React, Vite
- Backend: Express
- Data: MongoDB via Mongoose
- Auth/Data adapter: a local Mongo compatibility adapter routes legacy frontend operations to Mongo-backed `/auth` and `/db` endpoints; the Firebase SDK and Firebase Hosting are not used

## Setup

1. Install dependencies:

```bash
npm install --legacy-peer-deps
```

2. Create an environment file:

```bash
cp .env.example .env
```

3. Update required values in `.env`:

- `MONGODB_URI`
- `ADMIN_API_KEY`
- Optional payment keys (`STRIPE_SECRET_KEY`, `NOWPAYMENTS_API_KEY`, `MOONPAY_PUBLIC_KEY`)

4. Optional admin bootstrap (recommended for first run):

- `ADMIN_SEED_EMAIL`
- `ADMIN_SEED_PASSWORD`

If both values are set, the server ensures this account exists with role `admin` on startup.

### Admin alerts and browser push

Admin users can enable sound and browser notifications from the bell in the admin header. Alert records are stored in MongoDB and in-page alerts are polled while the dashboard is open. Background notifications use the standard browser Web Push API (not Firebase) and require:

- A secure HTTPS origin (localhost is allowed during development)
- Browser notification permission and a registered service worker
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` configured on the backend

Generate a VAPID key pair with `npx web-push generate-vapid-keys`, keep the private key only in the server environment, and set the subject to a `mailto:` address or an HTTPS contact URL. Each admin browser/device must enable alerts separately. Browser and operating-system settings determine whether a notification appears on the lock screen; a website cannot force a device screen to wake.

Alerts are generated for support messages, website visits (rate-limited to one per visitor IP per 15 minutes), successful platform trade orders, copy requests, and dispatched copy trades. Trading and copy execution in this project use an internal simulated/paper engine, not an external broker or exchange.

## Run

Start frontend + backend together:

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:5000`

Build frontend:

```bash
npm run build
```

## Deploy with Vercel and Render

The frontend is a Vite single-page app for Vercel. The Express/MongoDB API runs as a Render web service. `vercel.json` and `render.yaml` provide the basic deployment settings; Firebase Hosting is not part of this deployment.

1. **Prepare MongoDB:** create a MongoDB database (for example, MongoDB Atlas) and allow connections from the Render service. Keep the connection string private.
2. **Deploy the API to Render:** create a Blueprint from this repository using `render.yaml`. Set `MONGODB_URI` and `KYC_ENCRYPTION_KEY` in the Render service environment. Render supplies `PORT`. The blueprint generates distinct JWT and admin API secrets. For persistent KYC and support uploads, attach a Render disk and set `UPLOADS_DIR` to its mount path (for example, `/var/data/uploads`). Add payment or SMTP credentials there only if you enable those integrations.
3. **Deploy the frontend to Vercel:** import the same repository and use the Vercel project settings in `vercel.json`. Set `VITE_BACKEND_URL` to the Render API's base URL, such as `https://crypto-app-api.onrender.com` (no `/api` suffix), then redeploy. `VITE_` variables are public build-time configuration; never put private keys there.
4. **Enable background admin push (optional):** generate a VAPID pair with `npx web-push generate-vapid-keys`, then set the matching `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and a real `VAPID_SUBJECT` on Render. The private key belongs only in Render's environment. Sound and in-page alerts work without these keys; background notifications use standard browser Web Push, not Firebase.

Uploaded KYC and support files share `UPLOADS_DIR`; it defaults to the server's `uploads/` directory for local development. When moving existing uploads to a persistent disk, copy the files without changing their filenames. Render's local filesystem is not persistent across all service changes, so attach a persistent disk and point `UPLOADS_DIR` at its mount path, or use object storage, before relying on long-term file retention.

The free Render plan may spin the API down when idle; use an always-on service plan if background alerts must be delivered with minimal delay.

## Notes

- KYC and 2FA metadata are stored in MongoDB.
- Uploaded KYC and support files are stored under `UPLOADS_DIR` and served through authenticated backend routes.
- Admin KYC endpoints require the `x-admin-key` header matching `ADMIN_API_KEY`.
- Copy trading is available to authenticated users on paper accounts. In non-production environments, the directory includes 12 illustrative preview profiles with stock portraits so the page can be previewed without trader accounts; their performance is simulated, they are not verified, they have no reviews, and they cannot be copied. Production discovery only shows active accounts with the `trader` role. Configure real trader profiles in Admin > Users (display name, HTTPS photo URL, bio, specialties, risk level, and verification). Real performance and successful-trade counts use completed simulated positions; reviews are genuine user submissions, and a user must have at least one successful copied order to submit or update a review. Follower orders use the internal trading engine at 1x leverage and have an independent per-trade USD limit; copy failures appear in the connection list and dashboard.
