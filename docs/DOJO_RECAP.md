# Loyana Full-Stack Dojo Recap & Refresher Drills (`v0.10` / `feat/obs-whip`)

Use this guide whenever you want a sharp refresher on the real-time backend, WebRTC, and React patterns you built across **Room Suite v2** and **WHIP/MediaMTX**—including the exact bugs we caught together so they become second nature.

---

## Part 1: Core Mental Models

### 1. The Socket.io Switchboard (Not Browser-to-Browser)
- **WebRTC** connects browser ↔ browser directly (voice audio, screen share, or WHEP video from MediaMTX).
- **Socket.io** is a persistent **server switchboard (`io`)**. Every logged-in tab keeps one open `socket` into Node.
- Two matching verbs only: `.emit('event_name', payload)` (send) and `.on('event_name', fn)` (listen).

| Server Call | Who Receives It? | Example |
| :--- | :--- | :--- |
| `socket.emit(...)` | Only the sender (1 tab) | `room:error` |
| `socket.to('room:1').emit(...)` | Everyone in Room 1 **except** sender | `voice:speaking` |
| `io.to('room:1').emit(...)` | **Everyone in Room 1 (including sender)** | `chat:message`, `room:state` |
| `io.emit(...)` | Every logged-in user across Loyana | `rooms:counts` |

### 2. Bridging HTTP Uploads → Live Sockets (`emitToRoom`)
- File uploads (`PATCH /background`, `POST /images`) travel over HTTP `multipart/form-data`, **not** WebSockets, so Multer + rate limiters handle files safely.
- Save `io` into `ioInstance` at boot and export `emitToRoom(roomId, event, payload)` from `server/src/socket/index.js`.
- **Golden rule:** When `io.to(...)` broadcasts `'chat:message'` back to everyone in the room, do **not** also call `setMessages((prev) => [...prev, data.message])` in the sender's upload handler—that creates duplicate messages!

### 3. Middleware Ordering Rules
1. **Rate limiters BEFORE Multer:**
   `router.patch('/:id/background', roomBgLimiter, uploadRoomBgMedia, roomController.updateBackground);`
   If Multer runs first, a rejected 4th spam request writes an orphaned file to `uploads/` before returning `429`.
2. **Streaming proxies BEFORE `express.json()`:**
   `app.use('/whip', requireWhipOrWhepAccess, whipProxy);` goes *before* `app.use(express.json())` so raw `application/sdp` bodies stream untouched to MediaMTX.
3. **Different auth gates for `whip` vs `whep`:**
   - Broadcasters (`whip`) have no browser cookie—MediaMTX validates their per-member `Bearer` key via `/api/mediamtx/auth`.
   - Viewers (`whep`) are logged in—Express validates their session cookie + `verifyRoomMember` before proxying to MediaMTX.

### 4. Single-POST WHEP WebRTC (`useWhipStream.js`)
- Unlike P2P `useScreenShare.js` (offers + answers + trickle ICE over sockets), **WHEP** negotiates with MediaMTX in **1 HTTP POST**:
  1. `pc.addTransceiver('video', { direction: 'recvonly' })` + `'audio'`.
  2. `createOffer()` → `setLocalDescription()` → wait up to `1.5s` for ICE gathering.
  3. `POST /whip/room_<id>/whep` (`Content-Type: application/sdp`) → `setRemoteDescription({ type: 'answer', sdp })`.
- Always mute self-loopback on the broadcaster's tab (`muted={amIObsStreamer || deafened}`) so OBS/broadcasters don't re-record their own browser audio in a feedback loop.

---

## Part 2: "Where I Struggled" — Personal Refresher Drills

Keep these **7 specific gotchas** on your radar—every one came straight out of bugs you caught and fixed in this sprint:

### Drill 1: Parentheses & Exact Strings on `ioInstance.to(...).emit(...)`
- ❌ `ioInstance.to(\`room:${id}\`.emit('room.state', payload))` → calls `.emit` on a string (`TypeError`) AND `'room.state'` (dot) mismatches `'room:state'` (colon).
- ✅ `ioInstance.to(\`room:${Number(roomId)}\`).emit('room:state', payload);`
- **Mental Trigger:** Close `.to(...)` **first**, then chain `.emit(...)`, and copy-paste event strings instead of retyping.

### Drill 2: `.forEach(async ...)` Fires Into the Void
- ❌ `query.forEach(async (m) => { await deleteOldUpload(m.image_url); });`
  `.forEach()` ignores `async` Promises—SQLite deletes the rows *before* files finish unlinking! Plus `ON DELETE CASCADE` wipes `messages.image_url` filenames the instant the room row is deleted.
- ✅ Always query child files **before** deleting parent rows, and loop with **`for (const m of query) { await ... }`**!

### Drill 3: Missing `await` on Knex Calls & Calling Row Objects
- ❌ `knex.schema.alterTable(...)` (no `await`), `const room = db('rooms')...first();` (no `await`), or `await r({ stream_key: ... })`.
- ✅ **Rule:** Every Knex query (`db(...)`, `.first()`, `.update()`, `knex.schema.alterTable`) returns a Promise → always `await` it, and pass row IDs back into `knex('table').where({ id: r.id }).update(...)`.

### Drill 4: SQL `.join()` Before Foreign Columns
- ❌ Querying `db('room_members').whereNull('rooms.deleted_at').select('users.username')` without joining `'rooms'` and `'users'` throws `no such column`.
- ✅ Scan every table prefix in `.where()` and `.select()`—every foreign prefix (`rooms.`, `users.`) needs a matching `.join(...)`.

### Drill 5: Express `return` in Error Handlers + Missing Route Handler
- ❌ `catch { res.status(403).json(...); }` without `return` still falls through to `return next()`, letting blocked requests through!
- ❌ Writing `router.patch('/:id/background', roomBgLimiter, uploadRoomBgMedia);` and forgetting the final controller gives a silent `404`.
- ✅ Every `res.status(...).json(...)` inside middleware **must** start with **`return`**, and every route always ends with `controller.fn`.

### Drill 6: `new Promise((resolve) => ...)` Never Finishes Without `resolve()`
- ❌ `await new Promise(() => pc.onicegatheringstatechange = 'complete');` stalls forever because `resolve` isn't called (and an event handler must be a function).
- ✅ Always call `resolve()` inside the callback **and** attach a fallback timeout:
  ```js
  await new Promise((resolve) => {
      const timer = setTimeout(resolve, 1500);
      pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
              clearTimeout(timer);
              resolve();
          }
      };
  });
  ```

### Drill 7: `useEffect` Cleanup Placement, Timers & Truthy Strings
- ❌ Putting `return () => { pc.close(); }` inside an inner `async function connect()` does **not** return a cleanup to React `useEffect`—`pc` leaks open!
- ❌ Calling `setInterval(...)` without saving its ID and returning `() => clearInterval(timer)`.
- ❌ `'watching stream' || 'in lounge'` always returns `'watching stream'` because any non-empty string is truthy!
- ✅ **Checklist for every `useEffect`:** Did `useEffect` *itself* (top-level return) clean up every socket listener, `RTCPeerConnection`, and `setInterval` timer?
