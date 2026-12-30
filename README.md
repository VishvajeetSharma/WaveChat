# WaveChat

WaveChat is a one-to-one real-time chat application built with React + Vite, Express, Socket.IO, PostgreSQL, and Web Push.

## What is included

- Signup/login with JWT access tokens and rotated refresh sessions
- One-to-one real-time messaging, presence, typing, delivery, and read receipts
- Message history with older-message pagination
- Message edit/delete, replies, emoji reactions, and full-text message search
- User search, blocking, reporting, and server-enforced block checks
- Password change and logout from all devices
- Browser push subscriptions, notification history/preferences, and durable outbox retries
- Chat mute using existing notification preference data
- Responsive React UI with light/dark themes
- Case-insensitive username uniqueness and clientId-based send idempotency
- REST and Socket.IO contracts kept backward compatible where possible

## Repository layout

```text
chat-app/
  client/                 React + Vite frontend
    src/
      app/                App/providers/routes
      features/           Auth, chat, notifications
      lib/                Axios and Socket.IO clients
      shared/             Shared components/utilities
  server/
    migrations/           Ordered PostgreSQL migrations
    src/
      config/             Environment, database, Socket.IO, Web Push
      modules/            Auth, users, messages, notifications
      sockets/            Socket authentication/chat handlers/presence
      validators/         Zod request validators
      middlewares/        Auth, validation, errors
    test/                 Node built-in tests
  package.json            npm workspaces and root commands
```

## Requirements

- Node.js 18.17 or newer
- npm 9 or newer
- PostgreSQL 14 or newer
- A modern browser for the client
- Optional: VAPID keys for browser push notifications

## Install

From the repository root:

```bash
npm install
```

The root package uses npm workspaces for `server` and `client`.

## PostgreSQL

Create a database and user, or use an existing PostgreSQL account:

```sql
CREATE DATABASE wavechat;
```

Set the server environment variables to point to that database, then run:

```bash
npm run migrate
```

The migration runner:

- Creates `schema_migrations` if needed
- Reads `server/migrations/*.sql` in sorted filename order
- Applies only migrations not already recorded
- Runs each migration in a transaction
- Records the migration filename after success

Do not edit old migrations. Put database changes in a new migration file.

### Migration order

1. `001_init.sql` - users, messages, conversation index
2. `002_message_delivery.sql` - delivery timestamps/index
3. `003_notification_system.sql` - push subscriptions, notification history/preferences/outbox
4. `004_notification_outbox_unique.sql` - outbox uniqueness
5. `005_refresh_sessions.sql` - refresh session revocation records
6. `006_message_editing.sql` - edited_at
7. `007_message_delete_scopes.sql` - delete-for-everyone/deletions
8. `008_case_insensitive_username_unique.sql` - lower(username) unique index
9. `009_message_client_id.sql` - clientId idempotency
10. `010_notification_deliveries.sql` - per-device delivered tracking
11. `011_phase5_social_auth_messages.sql` - replies, user blocks/reports, reactions, full-text index

## Environment variables

### Server

The server loads `server/.env` through `dotenv/config`. Create `server/.env` locally.

Required:

```dotenv
JWT_SECRET=replace_with_a_long_random_secret
PGDATABASE=wavechat
PGUSER=postgres
```

Common optional values:

```dotenv
NODE_ENV=development
PORT=4000
PGHOST=localhost
PGPORT=5432
PGPASSWORD=
PG_POOL_MAX=10

CLIENT_ORIGIN=http://localhost:5173
TRUST_PROXY=false

JWT_REFRESH_SECRET=
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=30d

AUTH_RATE_LIMIT_WINDOW_MS=900000
AUTH_RATE_LIMIT_MAX=20
MESSAGE_SEND_RATE_LIMIT_WINDOW_MS=60000
MESSAGE_SEND_RATE_LIMIT_MAX=30
MESSAGE_EDIT_RATE_LIMIT_WINDOW_MS=60000
MESSAGE_EDIT_RATE_LIMIT_MAX=20

VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=
```

Variable notes:

- `JWT_SECRET` is required. `JWT_REFRESH_SECRET` defaults to `<JWT_SECRET>:refresh`.
- `PGDATABASE` and `PGUSER` are required by the server configuration.
- `PGPASSWORD` may be empty for local trust-auth PostgreSQL.
- `CLIENT_ORIGIN` accepts comma-separated origins.
- `TRUST_PROXY` accepts `true`, `false`, a hop count such as `2`, or a proxy address/subnet string.
- Set `TRUST_PROXY` only when the app is behind a trusted reverse proxy.
- VAPID values are optional in development. Production Web Push initialization requires all three.
- `VAPID_SUBJECT` should be a `mailto:` or HTTPS contact URL.

### Client

Create `client/.env` when the API URL differs from the default:

```dotenv
VITE_API_URL=http://localhost:4000
```

The client defaults to `http://localhost:4000`.

## Run locally

Start both server and client from the repository root:

```bash
npm run dev
```

This runs:

- Server: `npm run dev -w server`
- Client: `npm run dev -w client`

The client uses Vite at `http://localhost:5173` by default. The server listens at `http://localhost:4000` by default.

Run only one workspace:

```bash
npm run dev -w server
npm run dev -w client
```

## Build

Build the production client:

```bash
npm run build:client
```

Or:

```bash
npm run build -w client
```

The Vite output is written to `client/dist`.

## Tests

Server tests use Node's built-in test runner:

```bash
npm test -w server
```

The server test setup supplies test defaults for:

- `PGDATABASE=chatapp_test`
- `PGUSER=postgres`
- `JWT_SECRET=test-access-secret-with-enough-entropy`
- `NODE_ENV=test`

Repository tests mock database calls where necessary. No manual environment setup is required for the current test suite.

Client tests:

```bash
npm test -w client
```

The client test script runs the basic chat helper tests.

## Lint and audit

Server ESLint:

```bash
npm run lint -w server
```

Workspace audit:

```bash
npm audit
```

You can also audit one workspace:

```bash
npm audit -w server
npm audit -w client
```

## Main REST endpoints

Authentication:

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `PATCH /api/auth/password`
- `POST /api/auth/logout-all`

Users:

- `GET /api/users`
- `GET /api/users/search?q=...`
- `POST /api/users/:id/block`
- `POST /api/users/:id/report`

Messages:

- `GET /api/messages/:userId?before=...&limit=...`
- `GET /api/messages/search?q=...&conversationId=...`
- `PATCH /api/messages/:id`
- `POST /api/messages/:id/delete-for-me`
- `DELETE /api/messages/:id`
- `POST /api/messages/:id/reactions`
- `DELETE /api/messages/:id/reactions/:emoji`

Notifications:

- `GET /api/notifications/vapid-public-key`
- `POST /api/notifications/subscribe`
- `POST /api/notifications/unsubscribe`
- `GET /api/notifications`
- `GET /api/notifications/unread-count`
- `PATCH /api/notifications/:id/read`
- `PATCH /api/notifications/read-all`
- `GET/PATCH /api/notifications/preferences`

## Main Socket.IO events

Client to server:

- `message:send` - send a message; supports `clientId` and `replyToId`
- `message:typing`
- `message:read`
- `presence:get`

Server to client:

- `message:new`
- `message:delivered`
- `message:read`
- `message:typing`
- `message:updated`
- `message:deleted-for-me`
- `message:deleted-for-everyone`
- `message:reaction`
- `presence:update`
- `presence:snapshot`

The socket auth callback reads the latest access token from local storage. On `connect_error`, the client refreshes the access token and reconnects.

## Data and reliability behavior

- Messages are stored in PostgreSQL.
- Sending with the same `clientId` from the same sender is idempotent.
- Message send/edit rate limits are enforced.
- Invalid JSON returns HTTP 400.
- Block relationships are checked server-side before message send.
- Refresh sessions are server-side records and can be revoked.
- Logout-all revokes all refresh sessions and disconnects user sockets.
- Notification persistence and message creation are transaction-coupled.
- Notification outbox jobs retry with backoff.
- Successful push delivery is recorded per notification/subscription to avoid resend.
- Conversation queries use `LEAST/GREATEST` pair predicates matching `idx_messages_pair`.

## Production notes

- Set `NODE_ENV=production`.
- Set strong `JWT_SECRET` and `JWT_REFRESH_SECRET`.
- Set `CLIENT_ORIGIN` to the deployed frontend origin.
- Set `TRUST_PROXY` only for a trusted reverse proxy.
- Configure VAPID keys for browser push.
- Run migrations before starting the server.
- Use HTTPS for secure cookies and browser push.
- Use a persistent PostgreSQL database and backups.
- Consider Redis/Pub/Sub for multiple server instances and distributed presence.

## Troubleshooting

- `Missing required environment variable: JWT_SECRET` - add `JWT_SECRET` to `server/.env`.
- `Missing required environment variable: PGDATABASE` / `PGUSER` - add database values.
- `database "chatapp_test" does not exist` - the test setup only supplies defaults; create the test database if a test performs a real connection.
- `ECONNREFUSED` on PostgreSQL - verify `PGHOST`, `PGPORT`, database/user/password.
- CORS errors - add the frontend origin to `CLIENT_ORIGIN`.
- Socket authentication errors - verify `VITE_API_URL`, access token refresh, and server JWT secret.
- Push not configured - set all three VAPID variables.
