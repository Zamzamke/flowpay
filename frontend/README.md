# FlowPay frontend

React (Vite) client for the FlowPay Django API.

## Requirements

- Node.js 20.19+ or 22.12+
- The Django backend running on `http://127.0.0.1:8000` (see `../backend`)

## Run in development

```bash
npm install
npm run dev
```

Open http://localhost:5173. Requests to `/api` are forwarded to Django by the
Vite dev server (see `vite.config.js`), so no CORS setup is needed locally.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm test` | Run the tests once (`npm run test:watch` to keep watching) |
| `npm run lint` | Lint with oxlint |
| `npm run build` | Production build into `dist/` |

## Configuration

Copy `.env.example` to `.env` only if the API is not served from `/api` on the
same origin, and set `VITE_API_URL`. Anything prefixed `VITE_` is visible in the
browser, so never put secrets there.

## How it is organised

```
src/
  api/          Axios client, token storage, one module per backend resource
  auth/         AuthProvider (who is logged in), useAuth, route guards
  components/   Shared UI (layout, form fields)
  pages/        One component per route
  utils/        Helpers such as turning DRF errors into form messages
  test/         Test setup and a fake API server for tests
```

### Authentication

- The access token is kept in memory; the refresh token in `localStorage` so
  the session survives a reload.
- On a 401 the client refreshes the access token once and retries the request.
  Simultaneous 401s share a single refresh, because the backend rotates and
  blacklists refresh tokens: two refreshes in parallel would end the session.
- If the refresh fails, the user is logged out and sent to the login page.
- Route guards only decide what the browser shows; the backend enforces access.
