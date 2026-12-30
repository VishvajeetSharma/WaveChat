# WaveChat

WaveChat is a full-stack, real-time one-to-one chat application built with React, Express, PostgreSQL, and Socket.IO. It supports live messaging, typing indicators, online presence, message delivery and read receipts, browser notifications, message editing/deletion, dark and light themes, and responsive desktop/mobile layouts.

The project is designed like a small production chat system rather than a basic socket demo. It combines REST APIs for account and message operations with WebSockets for real-time events and PostgreSQL for durable chat and notification data.

---

## 1. Project overview

WaveChat allows users to create an account, sign in, see available users, start a private conversation, exchange messages, and track the status of sent messages.

The application is not a group-chat system. Each conversation is explicitly between two users. A sender and a receiver are linked in the database by their user IDs, and the server enforces ownership and access rules before allowing message actions.

### Core goals

- Deliver real-time messages without page refreshes.
- Preserve messages in PostgreSQL for chat history.
- Show sent, delivered, and seen states.
- Support browser push notifications even when the chat is not open.
- Prevent unauthorized editing or deletion.
- Provide a responsive and theme-aware user experience.
- Handle reconnects and delivery states correctly.

---

## 2. Key features

### Authentication

- Username and password signup.
- User login.
- Password hashing with bcrypt.
- Short-lived JWT access tokens.
- Refresh tokens with server-side rotation.
- Refresh session records stored in PostgreSQL.
- Revoked or expired refresh sessions are rejected.
- Protected REST and Socket.IO routes.
- Login rate limiting to reduce credential abuse.
- Sign-out flow that revokes the refresh session.

### Real-time messaging

- One-to-one text messaging with Socket.IO.
- Optimistic message rendering in the sender's UI.
- Pending and retry states for failed messages.
- Client-generated IDs to match temporary messages with server messages.
- Server acknowledgements and duplicate-safe message updates.
- Message history loaded from REST APIs.
- Automatic scrolling to the latest message.
- Enter to send and Shift+Enter for a new line.
- Multi-line message composer.

### Message status

WaveChat uses WhatsApp-style receipt states:

- **Sent:** the message exists on the server.
- **Delivered:** the receiver is connected or the receiver next comes online.
- **Seen:** the receiver opens the conversation in a visible browser tab.

The UI is updated through dedicated Socket.IO delivery and read events.

### Presence and typing

- Users appear online while at least one live socket is connected.
- Multiple tabs/sockets for the same user are handled without marking the user offline too early.
- The server tracks online users and broadcasts presence changes.
- The receiver sees a typing indicator while the sender is composing.
- Typing notifications stop after the user pauses.

### Message management

- Edit a message within six hours of sending.
- Delete a message for the current user.
- Delete a message for everyone within six hours.
- Deleted-for-everyone messages are shown as placeholders.
- The server prevents edits or everyone-deletes after the action window expires.
- Users can only edit or delete for everyone when they own the message.

### Notifications

- Browser push subscription using Web Push and VAPID.
- In-app notification history.
- Unread notification count.
- Mark individual notifications as read.
- Mark all notifications as read.
- Notification preferences for desktop notifications, previews, sound, and chat-open behavior.
- Durable notification and outbox tables in PostgreSQL.
- Notification worker with retries and backoff.

### User interface

- Responsive sidebar and conversation layout.
- Mobile-specific back navigation into and out of conversations.
- Dark and light theme modes.
- Theme preference saved in local storage.
- Automatic OS theme as the default.
- Contact list with unread count and latest-message preview.
- Day separators in conversation history.
- Contact avatars and online status.
- Accessible labels and menu controls.
- Error and retry states for failed message sends.

---

## 3. Technology stack

### Frontend

| Technology | Use |
|---|---|
| React 18 | Component-based user interface |
| React Router | Login, signup, chat, and conversation routes |
| Socket.IO Client | Real-time messaging and presence |
| Axios | REST API communication |
| Vite | Development server and production build |
| CSS | Theme variables, responsive layout, and UI states |
| Web Push API | Browser notification subscriptions |

### Backend

| Technology | Use |
|---|---|
| Node.js | JavaScript runtime |
| Express | REST API server |
| Socket.IO | Bidirectional real-time events |
| PostgreSQL | Persistent application data |
| pg | PostgreSQL connection pool and queries |
| bcryptjs | Password hashing |
| JSON Web Tokens | Access and refresh authentication |
| Zod | Request validation |
| Helmet | Security HTTP headers |
| CORS | Controlled cross-origin access |
| express-rate-limit | Authentication endpoint rate limiting |
| web-push | Browser push notification delivery |

---

## 4. System architecture

```text
Browser / React Client
        |
        | HTTP/REST: authentication, history, users, notifications
        | Socket.IO: send, typing, presence, delivery, read
        v
Express + Socket.IO Server
        |
        | SQL queries and transactions
        v
PostgreSQL
  - users
  - messages
  - refresh sessions
  - push subscriptions
  - notifications
  - notification outbox
```

The frontend is separated into authentication, chat, notification, shared UI, API, socket, and theme modules. The backend follows a route -> controller -> service -> repository structure.

### Backend structure

- **Routes:** define HTTP endpoints.
- **Controllers:** handle HTTP request and response behavior.
- **Services:** implement business rules.
- **Repositories:** perform database operations.
- **Validators:** validate request bodies and parameters.
- **Middlewares:** handle authentication and common errors.
- **Sockets:** handle real-time events and acknowledgements.
- **Migrations:** create and evolve database tables.

This separation keeps database logic, validation, and real-time behavior from leaking into route/controller code.

---

## 5. Authentication flow

1. The user signs up or logs in.
2. The server validates the username and password.
3. The password is verified with bcrypt or a bcrypt hash is created.
4. The server returns a short-lived access token and a refresh token.
5. The refresh token is represented by a server-side JTI/session record.
6. Protected REST APIs and Socket.IO connections verify the access token.
7. When the access token expires, the client refreshes it using the refresh token.
8. Refresh token rotation replaces the previous session JTI.
9. Logout revokes the server-side refresh session.

Refresh rotation helps prevent replay from remaining valid indefinitely after a successful refresh.

---

## 6. Real-time message flow

1. The sender types a message and the client creates a unique `clientId`.
2. The client immediately displays an optimistic message with a pending state.
3. The client sends `message:send` over Socket.IO.
4. The server validates the sender, receiver, and message length.
5. PostgreSQL stores the message.
6. A notification and notification outbox event are created in the same database transaction.
7. If the receiver is online, the message is marked delivered.
8. The server broadcasts `message:new` to both users.
9. The sender replaces the optimistic message with the server copy.
10. If the receiver has the conversation open and visible, the server marks the message seen.
11. The sender receives `message:read` and updates the receipt ticks.

If a send fails, the UI keeps the failed message visible and provides a retry action.

---

## 7. Data model

### Users

- `id`
- `username`
- `password_hash`
- `created_at`
- `last_seen_at`

### Messages

- `id`
- `sender_id`
- `receiver_id`
- `body`
- `delivered_at`
- `read_at`
- `edited_at`
- `deleted_for_everyone_at`
- `created_at`

### Refresh sessions

- `jti`
- `user_id`
- `expires_at`
- `revoked_at`
- `created_at`

### Push subscriptions

- Push endpoint
- P256DH key
- Authentication secret
- User and browser metadata

### Notifications

- Recipient
- Sender
- Source message
- Conversation
- Type
- Title
- Body
- Read state

### Notification outbox

- Notification reference
- Event type
- JSON payload
- Status
- Attempts
- Next retry time
- Error information

---

## 8. Database design choices

The initial messages table stores direct sender/receiver pairs. A pair index using `LEAST` and `GREATEST` makes conversation lookups independent of who is the sender or receiver.

Separate columns track delivery and read timestamps because:

- `sent` means the row was created.
- `delivered` means the receiver connection was available or came online.
- `seen` means the receiver actually opened the conversation.

Delete-for-me is stored separately in a `message_deletions` table instead of deleting the shared message row. This allows one participant to hide a message while preserving it for the other participant.

Delete-for-everyone uses a timestamp on the shared message. Both users can see a deleted placeholder rather than the original text.

Notifications use an outbox pattern so notification delivery is not allowed to break the message transaction. The worker processes pending outbox records asynchronously and retries failed work.

---

## 9. Security considerations

- Passwords are hashed and never stored as plain text.
- Authentication is required for protected REST resources.
- Socket events validate the authenticated user and recipient.
- Access and refresh tokens are separate JWT configurations.
- Refresh sessions can be revoked.
- Zod validates request inputs.
- Express Helmet adds HTTP security headers.
- CORS is restricted to configured client origins.
- Authentication endpoints are rate limited.
- Message editing and delete-for-everyone are limited to the owner and six-hour window.
- Delete-for-me is scoped to the requesting user.
- Database foreign keys use cascade deletion where appropriate.
- Operational errors are surfaced safely instead of leaking internal details.

---

## 10. Project structure

```text
chat-app/
├── client/
│   ├── src/
│   │   ├── app/
│   │   ├── features/
│   │   │   ├── auth/
│   │   │   ├── chat/
│   │   │   └── notifications/
│   │   ├── lib/
│   │   ├── shared/
│   │   └── styles/
│   └── package.json
├── server/
│   ├── migrations/
│   ├── src/
│   │   ├── config/
│   │   ├── db/
│   │   ├── middlewares/
│   │   ├── modules/
│   │   ├── sockets/
│   │   └── validators/
│   └── package.json
└── package.json
```

---

## 11. Running the project locally

### Requirements

- Node.js 18.17 or newer
- npm
- PostgreSQL
- A browser that supports WebSockets
- HTTPS or localhost for browser push subscriptions

### 1. Install dependencies

```bash
npm install
```

### 2. Create a PostgreSQL database

```sql
CREATE DATABASE wavechat;
```

### 3. Configure server environment variables

Create `server/.env`:

```env
NODE_ENV=development
PORT=4000

PGHOST=localhost
PGPORT=5432
PGDATABASE=wavechat
PGUSER=postgres
PGPASSWORD=your_password
PG_POOL_MAX=10

JWT_SECRET=replace_with_a_long_random_secret
JWT_REFRESH_SECRET=replace_with_a_different_long_random_secret
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=30d

CLIENT_ORIGIN=http://localhost:5173

AUTH_RATE_LIMIT_WINDOW_MS=900000
AUTH_RATE_LIMIT_MAX=20

VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=
```

The VAPID values are optional until browser push notifications are required.

### 4. Run migrations

```bash
npm run migrate
```

### 5. Start both frontend and backend

```bash
npm run dev
```

The development app normally runs at:

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:4000`
- Health check: `http://localhost:4000/api/health`

### 6. Build the frontend

```bash
npm run build:client
```

---

## 12. API summary

### Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/signup` | Create an account |
| `POST` | `/api/auth/login` | Authenticate a user |
| `POST` | `/api/auth/refresh` | Rotate refresh session |
| `POST` | `/api/auth/logout` | Revoke refresh session |

### Users

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/users/` | List available users and chat previews |

### Messages

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/messages/:userId` | Get conversation history |
| `PATCH` | `/api/messages/:id` | Edit a message |
| `POST` | `/api/messages/:id/delete-for-me` | Hide a message for the current user |
| `DELETE` | `/api/messages/:id` | Delete a message for everyone |

### Notifications

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/notifications/vapid-public-key` | Get the public push key |
| `POST` | `/api/notifications/subscribe` | Save a push subscription |
| `POST` | `/api/notifications/unsubscribe` | Remove a push subscription |
| `GET` | `/api/notifications` | Load notification history |
| `GET` | `/api/notifications/unread-count` | Read unread count |
| `PATCH` | `/api/notifications/:id/read` | Mark one notification as read |
| `PATCH` | `/api/notifications/read-all` | Mark all notifications as read |
| `GET/PATCH` | `/api/notifications/preferences` | Read or update preferences |

### Socket.IO events

| Event | Direction | Purpose |
|---|---|---|
| `message:send` | Client -> server | Send a message |
| `message:new` | Server -> clients | Broadcast a new message |
| `message:typing` | Bidirectional | Send typing status |
| `message:read` | Bidirectional | Mark messages seen |
| `message:delivered` | Server -> sender | Update delivery status |
| `message:updated` | Server -> clients | Broadcast an edit |
| `message:deleted-for-me` | Server -> clients | Hide a message for one user |
| `message:deleted-for-everyone` | Server -> clients | Broadcast a delete |
| `presence:update` | Server -> clients | Update online/offline status |
| `presence:get` | Client -> server | Request online-user snapshot |

---

## 13. Testing

The server uses Node's built-in test runner.

```bash
npm test -w server
```

The existing message tests cover:

- The six-hour message action cutoff.
- Rejection of editing expired messages.
- Rejection of deleting expired messages for everyone.
- Rejection before persistence for expired actions.

Additional testing areas for a production release would include authentication, refresh rotation, socket delivery, read receipts, notification retries, and database concurrency.

---

## 14. Engineering challenges and solutions

### Keeping optimistic messages and server messages synchronized

**Challenge:** A message sent by the client may appear before the server assigns an ID.

**Solution:** A temporary client ID is attached to the optimistic message. The server acknowledges the persisted message and returns the client ID. The reducer replaces or merges the temporary message instead of adding a duplicate.

### Delivery receipts for offline users

**Challenge:** A single sent message should become delivered after the receiver reconnects.

**Solution:** Pending delivery timestamps are stored as `NULL`. When the receiver connects, the server marks waiting messages delivered and broadcasts the updated IDs to each sender.

### Seen receipts without false positives

**Challenge:** Loading chat history should not automatically mark messages as seen.

**Solution:** The REST history endpoint does not mark messages seen. The client emits `message:read` only when the target conversation is active and the tab is visible.

### Multiple tabs or sockets

**Challenge:** A user could have one tab open but close another, causing incorrect offline status.

**Solution:** Presence tracks socket IDs per user. The user is marked offline only when the last active socket disconnects.

### Delete for me versus delete for everyone

**Challenge:** One deletion scope must not affect the other participant's view.

**Solution:** Delete-for-me creates a per-user deletion record. Delete-for-everyone updates the shared message with a deletion timestamp.

### Notification delivery reliability

**Challenge:** A push provider failure should not leave notification state inconsistent or block chat delivery.

**Solution:** Messages, notifications, and outbox records are created transactionally. A background worker processes outbox events and retries failures.

### Theme text contrast

**Challenge:** Theme colors from a shared global text token can reduce contrast in colored message bubbles.

**Solution:** Bubble text and metadata use bubble-specific theme tokens, and deleted text inherits the bubble's own text color. This keeps sent and received content readable in both themes.

---

## 15. Interview talking points

### What does the app do?

"WaveChat is a real-time one-to-one chat application where users can authenticate, message each other, track delivery and read status, receive browser notifications, edit or delete messages, and see online and typing states."

### What is the frontend architecture?

"The frontend uses React feature modules for authentication, chat, and notifications. State is managed with React hooks and context. REST APIs handle history and account operations, while Socket.IO manages real-time events."

### What is the backend architecture?

"The backend uses Express routes, controllers, services, repositories, Zod validation, and PostgreSQL. Socket.IO is integrated into the HTTP server for real-time events."

### How are messages persisted?

"Each message is stored in a PostgreSQL table with sender ID, receiver ID, body, timestamps, and receipt fields. Conversation queries use an index on the unordered pair of sender and receiver."

### How does Socket.IO authentication work?

"The socket connection verifies the access token and attaches the authenticated user to the socket. Real-time events use that authenticated user as the sender instead of trusting a sender ID from the client."

### How do read receipts work?

"The client emits `message:read` when an active conversation is visible. The server updates matching unread messages and emits `message:read` back to the sender with the affected IDs."

### How are refresh tokens handled?

"The refresh token contains a JTI that maps to a database session. Refresh rotates the JTI and revokes or replaces the previous session, preventing indefinite reuse."

### How are notifications made reliable?

"Notification records and an outbox row are created with the message in a database transaction. A worker processes the outbox asynchronously and retries failed delivery attempts."

### How was security considered?

"Passwords are hashed, protected routes require authentication, inputs are validated, CORS and Helmet are used, refresh sessions are stored server-side, and message actions are protected by ownership and time-window rules."

### What would you improve next?

- Add automated end-to-end and integration tests.
- Add Redis for distributed socket scaling and presence.
- Use Redis Pub/Sub or a dedicated event bus for multiple server instances.
- Add image/file attachments.
- Add pagination or cursor-based infinite scroll.
- Add message search.
- Improve horizontal scalability of the notification worker.
- Add end-to-end encryption.
- Add CI/CD pipelines and container deployment.
- Add structured application metrics and distributed tracing.
