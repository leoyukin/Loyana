<div align="center">
  <h1>Loyana</h1>
  <p><strong>A self-hosted, real-time 2-person social lounge for synced YouTube watch parties, P2P voice &amp; screen sharing, OBS 1080p60 broadcasts, virtual shared browsing, and jukebox audio.</strong></p>
  <p>
    <code>v1.2</code> ·
    <code>React 19</code> ·
    <code>Node.js / Express 5</code> ·
    <code>Socket.IO</code> ·
    <code>WebRTC</code> ·
    <code>PostgreSQL 17</code> ·
    <code>Docker</code> ·
    <code>PWA</code>
  </p>
</div>

---

## Overview

**Loyana** is a private, invite-only hangout space designed from the ground up for two people to watch, listen, stream, and chat together in a customizable Y2K / PS2-inspired interface. Instead of relying on third-party SaaS rooms or playback-limited embeds, Loyana self-hosts its entire real-time stack—database, WebSockets, WebRTC signaling, OBS WHIP/WHEP ingest, on-demand virtual browser containers, and audio extraction—on a single hardened Ubuntu VPS behind Caddy auto-HTTPS (`https://loyana.xyz`, invite-only).

<p align="center">
  <img src="assets/screenshots/watch-together.jpg" alt="Loyana Watch Together Stage" width="100%" />
</p>
<p align="center">
  <img src="assets/screenshots/hub.jpg" alt="Loyana Main Hub" width="49%" />
  <img src="assets/screenshots/room.jpg" alt="Loyana Room Standby &amp; PS2 Orbs" width="49%" />
</p>

---

## Key Features

### Real-Time Lounge & Messaging
- **Invite-Only 2-Person Rooms:** Room creation, invite codes, customizable room avatars/banners/wallpapers, host-adjustable glass blur (`0–24px` synced live), and ownership transfer.
- **Rich Chat & Direct Messages:** Persistent room chat and private DMs with image uploads, custom user sticker trays, emoji reactions, borderless typing indicators, fullscreen chat toast overlay, and soft-delete cleanup.
- **Presence, Streaks & Thought Bubbles:** Live `online` / `away` / `offline` status, floating per-room thought clouds, and two-way daily room streaks (requiring two distinct senders on the same day so single-user spamming never farms streaks).

### Synchronized Media Stage (Server-Authoritative State Machine)
Each room enforces an exclusive activity state machine (`idle` → `youtube` | `neko` | `stream` | `obs`) so conflicting media pipelines never fight each other:
- **Watch Together (YouTube):** Official YouTube IFrame API with shared queue, play/pause/scrub sync, optional host-only lock, floating live emoji reactions, and live room-card activity telemetry.
- **Synchronized Room Jukebox:** Shared audio queue supporting uploads and links (`yt-dlp` + `bgutil` PO-token provider), per-room & personal volume mixing, repeat mode, audio presets (`clean`, `bg`, `lofi` at `0.93x` playback rate), and automatic mutual exclusion with Watch Together.
- **On-Demand Virtual Browser (Neko):** Spins up an isolated Dockerized Chromium instance proxied through Express/Caddy with click-to-take-control handoff and single-room resource leasing.
- **P2P Voice, Screen Share & OBS Broadcasts:** Peer-to-peer WebRTC voice chat & browser screen share, plus MediaMTX WHIP/WHEP `1080p60` OBS streaming secured by rotatable per-room stream keys.

### Interface Craft, Audio & Mobile PWA
- **6 Built-In Themes & Atmosphere Controls:** `Y2K`, `Night`, `Sakura`, `Sky Mist`, `White Shade`, and `Midnight Ivy`, paired with toggles for frosted glass, gradients, rain canvas, hub wallpapers, and custom Oneko sprite pets.
- **Zero-Asset Web Audio SFX:** Synthesized crystalline micro-SFX (`click`, toggles, message pop/chime, reactions, room join, activity launch, notifications) built with the Web Audio API—0 KB of audio files, with iOS Safari gesture unlock.
- **Installable Mobile PWA:** Responsive portrait & landscape layouts, iOS native `<video>` fullscreen fallback (`webkitEnterFullscreen`), safe-area notch insets, `site.webmanifest`, and a network-first Service Worker (`sw.js`).

### Security & Admin Console
- Invite-only registration with role tiers (`admin`, `trusted`, `member`), `bcrypt` password hashing, PostgreSQL-backed `express-session` cookies, route rate limiting, login-attempt audit logs, password reset codes, and an integrated bug-report ticket console.

---

## System Architecture

```mermaid
flowchart LR
    Client["React 19 + Vite PWA<br/>(Desktop &amp; Mobile)"]
    Caddy["Caddy Reverse Proxy<br/>(Auto-HTTPS / WSS)"]
    App["Express 5 + Socket.IO<br/>(systemd service)"]
    PG[("PostgreSQL 17<br/>(Docker)")]
    MTX["MediaMTX<br/>(OBS WHIP/WHEP)"]
    Neko["Neko Browser<br/>(On-Demand Docker)"]
    BgUtil["bgutil PO-Token Sidecar<br/>(Docker :4416)"]

    Client <-->|"HTTPS / WSS"| Caddy
    Client <-->|"P2P Voice &amp; Screen"| Client
    Client <-->|"WHEP WebRTC"| MTX
    Caddy <-->|"127.0.0.1:3001"| App
    App <--> PG
    App <-->|"Webhook Auth &amp; Path Poll"| MTX
    App <-->|"Docker Lease + HTTP Proxy"| Neko
    App <-->|"yt-dlp + PO Tokens"| BgUtil
```

---

## Engineering Highlights & Real Problems Solved

- **Clock-Skew-Free Media Sync:** Instead of running per-room `setInterval` timers that drift, both Jukebox and Watch Together store `(positionSec, updatedAt)` snapshots and compute live playback lazily (`getLivePosition`, scaled by `0.93x` when `lofi` is active). Clients compute drift against their own `receivedAt` clock (immune to VPS/client clock skew), skip self-echoed seeks via `actorSocketId`, debounce YouTube's `PAUSED` event by `380ms` so scrubbing never pauses the room, and guard `'ended'` with `itemId` idempotency so dual-client end events never skip the next queued video.
- **Safe Single-Container Resource Leasing (`Neko`):** Running one virtual browser on a 4 GB VPS requires strict serialization. `neko.lease.js` enforces a single-room lease while `withDockerLock` chains Docker CLI calls through an async Promise mutex (swallowing rejections on the internal queue tail so a failed run never poisons future commands), followed by HTTP readiness polling (`waitForNekoHttp`) to handle Linux `docker-proxy` accepting raw TCP connections before the container finishes booting.
- **Two-Step OBS Stream Lifecycle (`MediaMTX`):** Separating webhook authentication (`handleMediaMtxAuth`) from live room activation (`pollMediaMtxPaths` polling `/v3/paths/list` until `ready === true`, with a 15-second timeout cleaning up aborted publishes) prevents viewers from hitting `404` during OBS codec negotiation.
- **Production Linux & Browser Hardening:** Solved Vite 8's CSS minifier stripping unprefixed `backdrop-filter: none` next to `-webkit-backdrop-filter` (fixing a Chromium DirectComposition GPU blackscreen over cross-origin YouTube iframes), prevented `yt-dlp` cookie write-back corruption using per-request temp cookie copies with automatic PO-token fallback, and automated daily PostgreSQL `pg_dump` backups via `cron`.
- **Automated Test Coverage:** 44 passing unit and integration tests across 11 Vitest + Supertest suites covering auth, invites, password resets, admin tickets, rooms, streaks, DMs, presence, Jukebox, Watch Together, OBS auth, and Neko leasing.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, CSS Custom Properties, Web Audio API, YouTube IFrame API, WebRTC, PWA (`sw.js`) |
| **Backend** | Node.js (ESM), Express 5, Socket.IO 4, Knex.js, Multer, `bcrypt`, `express-session`, `express-rate-limit` |
| **Database** | PostgreSQL 17 (production via Docker + `connect-pg-simple`), SQLite (`better-sqlite3` for tests/dev) |
| **Media & Sidecars** | MediaMTX (WHIP/WHEP), Neko (Docker virtual browser), `yt-dlp`, `ffmpeg`, `bgutil-ytdlp-pot-provider` |
| **Testing & Tooling** | Vitest 5, Supertest 7, ESLint 10 |
| **Infrastructure** | Ubuntu 26.04 VPS, Docker Compose, Caddy (Auto-TLS), `systemd`, `ufw`, Cloudflare DNS, `cron` backups |

---

## Local Development

### Prerequisites
- Node.js 20+
- PostgreSQL (or Docker) for dev database, plus optional `yt-dlp` / `ffmpeg` for Jukebox URL extraction

### Setup
```bash
# 1. Install dependencies
cd server && npm install
cd ../client && npm install

# 2. Configure server/.env (DB connection, SESSION_SECRET, etc.)
# 3. Run database migrations
cd ../server && npm run migrate

# 4. Start backend (port 3001) and frontend (Vite dev server)
npm run dev
# In a second terminal:
cd ../client && npm run dev
```

### Verification
```bash
# Run all 44 backend tests
cd server && npm test

# Lint and production-build the frontend
cd client && npm run lint && npm run build
```

---

## Development Approach & Roadmap

Loyana was built iteratively using a hands-on "Dojo" workflow—pairing with an AI engineering mentor for architecture review, edge-case auditing, and UI experimentation while authoring core backend logic, database migrations, automated tests, and Linux production infrastructure directly.

**Planned Next:**
- **Lounge Co-op Arcade:** Native 2-player Canvas co-op games (Shared Draw & Guess, Co-op Puzzle) and optional WebAssembly `EmulatorJS` Netplay on stage.
- **Symphony Rich Presence Bridge:** Scoped integration API allowing a companion music streaming project (**Symphony**) to display live listening activity inside Loyana.
- **Electron Desktop Client:** Native desktop packaging with system-wide idle presence and low-overhead screen capture.
