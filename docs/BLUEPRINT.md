# Loyana — Project Blueprint (Draft v1)

> A private hangout for two people. You share a room with voice and chat, and in that room you can **either** browse together in a shared virtual browser (Neko) **or** share your screens Discord-style.

---

## 1. Vision and core features

| # | Feature | Who can use it |
|---|---|---|
| 1 | **Accounts and profiles**: invite-only signup, custom profile (avatar, bio, status) | Everyone with an invite |
| 2 | **Rooms**: a private room for 2 (4 later), with text chat, stickers and voice | Everyone |
| 3 | **Presence**: Online / Away / Offline | Everyone |
| 4 | **Screen streaming**: share your screen or an app window, Discord-style | Everyone |
| 5 | **Shared virtual browser** (Neko) | **Trusted users only** (you and your girlfriend) |

**Core rule:** a room is in only **one** activity mode at a time: `idle`, `browser` or `stream`. Voice and chat work in every mode.

---

## 2. Architecture

```mermaid
flowchart LR
    subgraph Client["Browser - later Electron"]
        R["React app (Vite)"]
    end

    subgraph Laptop["Home server - Ryzen 5, 8GB, Ubuntu Server"]
        CF["cloudflared tunnel"]
        API["Express API + Socket.IO"]
        DB[("SQLite, later MySQL")]
        NEKO["Neko container"]
    end

    R -- "HTTPS: REST JSON" --> CF
    R -- "WSS: realtime events" --> CF
    CF --> API
    API --> DB
    API -. "gatekeeper (v0.9)" .-> NEKO
    R -- "WebRTC media (UDP)" --> NEKO
    R <-- "WebRTC P2P voice and screen" --> R2["Other user's browser"]
```

**The three kinds of traffic (an important concept):**

| Traffic | Protocol | Used for | Goes through Cloudflare Tunnel? |
|---|---|---|---|
| REST | HTTP(S) | Login, profiles, rooms, chat history | ✅ Yes |
| Realtime events | WebSocket (Socket.IO) | Chat messages, presence, typing, mode changes, WebRTC signaling | ✅ Yes |
| Media | WebRTC (mostly UDP) | Voice, screen share, Neko video | ❌ No, needs P2P / TURN / an open port |

---

## 3. Tech stack (JavaScript only)

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite + React Router | Fast dev server, the industry standard |
| Backend | Node + Express | You already know the basics |
| Realtime | Socket.IO | Simple WebSocket rooms and events |
| DB access | Knex + `better-sqlite3` (later `mysql2`) | Close to raw SQL, has migrations, can swap databases |
| Auth | `express-session` + DB session store, `bcrypt` | httpOnly cookies, no tokens in localStorage |
| Validation | `zod` | Checks every request body on the server |
| Security | `helmet`, `express-rate-limit`, `cors` | Defense in depth |
| Uploads | `multer` | Avatars and custom stickers |
| Testing | Vitest + Supertest | Automated tests for auth and security |
| Infra | Docker Compose, cloudflared, Neko | Runs the home server |
| Code quality | ESLint + Prettier | Consistent style |

---

## 4. Repository layout (monorepo)

```
Loyana/
├── client/                 # React (Vite)
│   └── src/
│       ├── api/            # fetch wrappers, all HTTP calls live here
│       ├── components/
│       ├── pages/
│       ├── context/        # AuthContext, SocketContext
│       └── hooks/
├── server/
│   └── src/
│       ├── routes/         # URL → controller mapping
│       ├── controllers/    # read req, call service, send res
│       ├── services/       # business logic (no req/res here)
│       ├── middleware/     # requireAuth, requireRole, validate, errorHandler
│       ├── sockets/        # Socket.IO event handlers
│       ├── db/
│       │   ├── migrations/
│       │   └── seeds/
│       ├── app.js          # builds the Express app (exported for tests)
│       └── index.js        # starts the server
│   └── tests/
├── infra/
│   └── docker-compose.yml  # neko, cloudflared, app
├── docs/
│   └── BLUEPRINT.md
└── README.md
```

> [!NOTE]
> **Routes → Controllers → Services** is the layered pattern you'll see at most companies. Each layer has one job. It makes code testable and keeps your routes readable.

---

## 5. Users, roles and security

### Roles
| Role | Who | Can do |
|---|---|---|
| `admin` | You | Everything + create invite codes + view security log |
| `trusted` | Your girlfriend | Everything a member can + **virtual browser** |
| `member` | Friends / testers | Profile, rooms, chat, voice, streaming |

### Registration flow
1. The admin generates an **invite code** (single-use, expires in 7 days).
2. A friend registers with the code + email + username + password.
3. They become a `member`. The admin can promote them to `trusted`.

### Security checklist (things you will test)
- [ ] Passwords hashed with bcrypt, never stored or logged in plain text
- [ ] Login returns a **generic** error: "Invalid email or password". Don't reveal which part was wrong
- [ ] Rate limit on `/api/auth/login`, e.g. 5 attempts per 15 min per IP → `429`
- [ ] Every login attempt (success/fail, IP, time) written to `login_attempts`, visible on an admin page
- [ ] Session cookie: `httpOnly`, `secure` (in prod), `sameSite: 'lax'`
- [ ] `requireAuth` and `requireRole('trusted')` middleware on protected routes **and** socket events
- [ ] All input validated server-side with zod. Never trust the client
- [ ] Secrets live in `.env`, `.env` is in `.gitignore`, and the repo has a `.env.example`
- [ ] Automated tests: wrong password → 401, no session → 401, member asks for browser → 403, spam login → 429

---

## 6. Data model (first draft)

```mermaid
erDiagram
    USERS ||--|| PROFILES : has
    USERS ||--o{ INVITE_CODES : creates
    USERS ||--o{ ROOMS : owns
    ROOMS ||--o{ ROOM_MEMBERS : has
    USERS ||--o{ ROOM_MEMBERS : joins
    ROOMS ||--o{ MESSAGES : contains
    USERS ||--o{ MESSAGES : sends
    USERS ||--o{ STICKERS : uploads

    USERS {
        int id PK
        string email UK
        string username UK
        string password_hash
        string role
        datetime created_at
    }
    PROFILES {
        int user_id PK
        string display_name
        string avatar_url
        string bio
        string status_text
        string accent_color
    }
    INVITE_CODES {
        int id PK
        string code UK
        int created_by FK
        int used_by FK
        datetime expires_at
    }
    ROOMS {
        int id PK
        int owner_id FK
        string name
        int max_members
        string invite_code UK
        datetime created_at
    }
    ROOM_MEMBERS {
        int room_id FK
        int user_id FK
        datetime joined_at
    }
    MESSAGES {
        int id PK
        int room_id FK
        int user_id FK
        string type
        string content
        datetime created_at
    }
    STICKERS {
        int id PK
        int owner_id FK
        string name
        string file_path
        datetime created_at
    }
    LOGIN_ATTEMPTS {
        int id PK
        string email_attempted
        string ip
        boolean success
        datetime created_at
    }
```

- `max_members` defaults to **2**. Going to 4 later means changing a value, not rewriting code.
- `messages.type` is `text` | `sticker` | `image`. For a sticker, `content` holds the sticker ID.
- Presence and the room's activity mode are **not stored in the DB**. They change constantly, so they live in server memory.

---

## 7. API contract (first draft)

### REST
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | – | Server alive? (v0.1) |
| POST | `/api/auth/register` | – | Register with invite code |
| POST | `/api/auth/login` | – | Start session |
| POST | `/api/auth/logout` | user | End session |
| GET | `/api/auth/me` | user | Who am I? |
| GET | `/api/users/:username` | user | View someone's profile |
| PATCH | `/api/profile` | user | Edit my profile |
| POST | `/api/profile/avatar` | user | Upload avatar |
| POST | `/api/invites` | admin | Generate invite code |
| GET | `/api/admin/login-attempts` | admin | Security log |
| GET | `/api/rooms` | user | My rooms |
| POST | `/api/rooms` | user | Create room |
| POST | `/api/rooms/join` | user | Join room by invite code |
| DELETE | `/api/rooms/:id` | owner | Delete room |
| GET | `/api/stickers` | user | My stickers |
| POST | `/api/stickers` | user | Upload sticker |
| DELETE | `/api/stickers/:id` | owner | Delete my sticker |
| GET | `/api/rooms/:id/messages?before=<id>` | member of room | Chat history (paginated) |

### Socket.IO events
| Event | Direction | Purpose |
|---|---|---|
| `presence:update` | both | online / away / offline |
| `room:join` / `room:leave` | client → server | Enter/leave a room's live channel |
| `chat:send` / `chat:message` | client → server / server → room | Send and receive messages |
| `chat:typing` | both | "Typing…" indicator |
| `activity:request` | client → server | Ask to switch mode (`browser` / `stream` / `idle`) |
| `activity:changed` | server → room | The server's decision is final |
| `rtc:offer` / `rtc:answer` / `rtc:ice` | relayed | WebRTC signaling for voice and screen |

---

## 8. Room activity modes (the "pick your poison" rule)

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Browser : trusted user starts browser and Neko is free
    Browser --> Idle : stopped or everyone left
    Idle --> Stream : a member starts screen share
    Stream --> Idle : stream stopped or streamer disconnected
```

**Engineering principles behind it:**
- **The server is the authority.** The client only *requests* a mode change. The server checks the rules and broadcasts the result. A user who changes the React code still can't break the rules.
- **No direct Browser ↔ Stream jump.** You must pass through `Idle`, which keeps cleanup simple.
- **Neko is a shared resource (a "lease").** One laptop = one Neko instance = only **one room in the whole app** can be in `browser` mode at a time.
- **Race conditions:** if both users click at the same moment, the server handles the requests one at a time. The first one wins and the second gets an error.
- **Disconnect safety:** if the streamer's connection drops, the server resets the room to `Idle` after a short grace period.

---

## 9. Presence (Active / Away)

| State | Triggered by |
|---|---|
| 🟢 Online | Socket connected + tab visible + recent activity |
| 🌙 Away | Tab hidden (`document.visibilityState`) **or** no mouse/keyboard for 5 min |
| ⚫ Offline | Socket disconnected (after a short grace period) |

In Electron, you can upgrade this to *system-wide* idle detection (`powerMonitor.getSystemIdleTime()`), so you count as Away when you leave the computer, not just the tab.

---

## 10. Hosting plan

- **Machine:** Ryzen 5 / 8 GB → Ubuntu Server + Docker. That's enough for Loyana + **one** Neko instance at 720p.
- **Domain:** buy one (around \$10/yr, e.g. through Cloudflare Registrar) → `cloudflared` exposes the app at `https://loyana.yourdomain.com`. No ports opened for the web app.
- **Voice / screen share:** peer-to-peer between your browsers. A free STUN server works most of the time. Add a TURN relay in v1.0 for networks where P2P fails.
- **Neko media:** needs a direct path. Candidates: (a) forward one UDP port (Neko supports a single-port UDP mux), or (b) Tailscale for the two trusted users. **Decide during v0.9's networking spike.**
- **Check early:** does your ISP use **CGNAT**? Compare your router's WAN IP with whatismyip.com. If they differ, you can't port-forward, and option (b) is the answer.

> [!TIP]
> The laptop is a great teacher. You'll handle power outages, ISP changes, backups and security patches yourself. Each of those is a reason companies pay for the cloud, and by v1.0 you'll know them from experience.

---

## 11. Roadmap

Each version = a set of feature branches → merged to `main` → tagged.

| Version | Goal | Key concepts | Git skill of the version |
|---|---|---|---|
| **v0.1** | Walking skeleton: React shows data from `/api/health` | Client/server split, Vite proxy, CORS, project structure | Branches, commits, PRs, first tag |
| **v0.2** | Auth: invite-only register, login, logout, roles, rate limit, login log | Hashing, sessions, cookies, middleware, migrations, tests | `.gitignore`, `.env.example`, never committing secrets |
| **v0.3** | Profiles: view/edit, avatar upload | REST design, validation, file uploads, React forms | Small focused commits, rebasing a branch |
| **v0.4** | Home server: Ubuntu, Docker, domain, tunnel, **first deploy**, so friends can register | Linux, Docker, env configs, reverse tunnels | Deploying from a tag |
| **v0.5** | Rooms + text chat + stickers | Socket.IO, rooms, pagination, real-time UI state | Resolving merge conflicts |
| **v0.6** | Presence: online / away / offline | Visibility API, heartbeats, in-memory state | Writing a CHANGELOG |
| **v0.7** | Voice chat (P2P, 2 users) | WebRTC, signaling, STUN, media permissions | GitHub Issues + milestones |
| **v0.8** | Screen sharing + activity modes | `getDisplayMedia`, state machines, server authority | GitHub Actions CI (run tests on PR) |
| **v0.9** | Neko in rooms (trusted only, lease, exclusive mode) | Docker networking, reverse proxy, resource locking | Feature flags |
| **v0.10** | Switch SQLite → MySQL | DB portability, data migration | Long-lived branch strategy |
| **v1.0** | Hardening: TURN, backups, error pages, polish | Production readiness | Release notes |
| v1.x | Rooms for up to 4 people | Mesh WebRTC limits | – |
| v2.0 | Electron desktop app | Main vs renderer process, `desktopCapturer`, IPC security | – |

---

## 12. Working agreement

- **You write the code. I explain, design with you, review and ask questions.**
- Every task starts as a **ticket**: goal, concepts, acceptance criteria and hints.
- Per feature, the order is: **data → API contract → backend → test it with a REST client → frontend.**
- When you're done or stuck: commit, push your branch, and ask me for a review.

---

## 13. Open decisions

- [x] Rooms per user → **one** for now (enforced with a UNIQUE constraint on `rooms.owner_id`)
- [x] Domain → buy from **Namecheap**, point its nameservers to **Cloudflare** (DNS + Tunnel)
- [ ] Is your ISP using CGNAT? (Check before v0.4.)
- [x] Stickers → **users can upload their own** (see `STICKERS` table and upload rules below)

### Sticker upload rules
- Only PNG / JPEG / WebP / GIF. **No SVG**, because SVG files can contain scripts
- Check the file's real type from its first bytes (its "magic bytes"). The extension and the browser-reported type can both be faked
- Max file size of about 512 KB; store files under random names (never the user's filename)
- Re-encode images with `sharp`, which removes hidden payloads and metadata and resizes to 256px
- Limit each user to about 50 stickers

---

## 14. Post-v1.2 Future Ideas (Saved for Next Blueprint)

### Lounge Co-op Games (`mode: 'game'`)
- **Built-in Native Lounge Arcade (React + Canvas + Socket.IO):** Zero extra servers, mobile-friendly, inherits all Loyana themes, and can run *alongside* Jukebox lofi music:
  - **Shared Cozy Canvas** (free-draw together + toggleable *Skribbl*-style Draw & Guess mode).
  - **Co-op Puzzle Platformer** (*Fireboy & Watergirl* vibe — optionally using Oneko/Kirby skins!).
  - **Chill 2P Tabletop Pack** (`chess.js` Chess, Connect 4, Wordle/Codenames Duet).
- **Retro Console Co-op via `EmulatorJS` + WebRTC Netplay:** WebAssembly RetroArch cores (SNES / N64 / PS1 / GBA) right on Loyana's `16:9` stage using P2P WebRTC Netplay and user-provided / open-source homebrew ROMs (near-zero VPS CPU/RAM).

### Symphony ↔ Loyana Cross-App Integration (Portfolio Companion Project)
- **Symphony:** Personal Spotify-inspired music streaming web app built for portfolio & deep systems learning, with custom features beyond standard Spotify.
- **Loyana Activity Bridge (Rich Presence API):** Authenticated API token / webhook endpoint on Loyana (`POST /api/integrations/activity` or scoped API key) so Symphony can push live *"Listening to [Track] — [Artist] on Symphony"* presence directly onto a user's Loyana profile card, left-rail status, and room slot (just like Discord's Spotify Rich Presence!).

