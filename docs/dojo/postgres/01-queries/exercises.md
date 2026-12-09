# PostgreSQL 1: Queries (SELECT, WHERE, JOIN, GROUP BY, transactions)

**Setup first:** [../00-setup.md](../00-setup.md). Then load `schema.sql` and `seed.sql` in `psql`.

Write your answers in `my-answers.sql` (create it next to this file), one query per exercise with a comment like `-- 3`. Run them with `\i docs/dojo/postgres/01-queries/my-answers.sql` or paste into `psql`.

**Predict before you run.** Write what you expect to see, then compare. The expected results below were worked out by hand from the seed data. If your correct-looking query disagrees with one, tell your tutor, because that could be a mistake in the drill.

## The data (read once)
- `users`: 5 users. `anakin` (admin), `shiro` (trusted), `kuro`, `mika`, `ren` (members).
- `rooms`: 4 rooms. `old den` is **soft-deleted** (`deleted_at` is set).
- `room_members`: who is in which room. `status` is `pending` or `accepted`.
- `messages`: 8 messages. Message 4 is **soft-deleted** (`content` is `NULL`).

---

## Part A: Reading data

### 1. Everything in one table
Select all columns of all users.
**Expect:** 5 rows.

### 2. Filtering with `WHERE`
Select only `username` and `role` of users whose role is `'member'`, sorted by `username`.
**Expect:** `kuro`, `mika`, `ren`.

### 3. `IS NULL`, not `= NULL`
Select the `name` of rooms that are **active** (not soft-deleted).
**Expect:** `lounge`, `movie night`, `study` (3 rows).
Then try `WHERE deleted_at = NULL` and write one sentence about what happens and why.

### 4. Counting
a) How many messages exist in total? **Expect:** 8
b) How many messages exist that are **not** deleted? **Expect:** 7
Hint: `count(*)` counts rows; `count(column)` ignores `NULL`s. Try both on `content`.

---

## Part B: JOINs

### 5. Rooms with their owner's name
List room `name` and the owner's `username` for **all** rooms, then again for **active** rooms only.
**Expect:** 4 rows, then 3 rows. `lounge`→anakin, `movie night`→anakin, `study`→shiro, `old den`→kuro.

### 6. Accepted members per active room
For each active room, show the room `name` and how many **accepted** members it has.
**Expect:** `lounge` 2, `movie night` 1, `study` 2.
Hint: `JOIN`, `WHERE status = 'accepted'`, `GROUP BY`. Decide whether the status filter belongs in `WHERE` or somewhere else, and why it matters here.

### 7. Messages per user, including users with zero (the classic `LEFT JOIN` trap)
Show every user's `username` and how many **non-deleted** messages they sent.
**Expect (5 rows):** anakin 3, shiro 2, mika 2, kuro 0, ren 0.
Hint: put the "not deleted" condition in the `ON` clause of a `LEFT JOIN`. If you put it in `WHERE`, kuro and ren disappear. Try it both ways and explain why.

### 8. Users that appear nowhere
Find users who have **no** row in `room_members` at all.
**Expect:** `ren` (1 row).
Do it two ways: `LEFT JOIN ... WHERE ... IS NULL`, and `NOT EXISTS (...)`.

---

## Part C: Thinking in Loyana

### 9. Latest message per room
For each room, show the room id and the most recent **non-deleted** message's `content`.
**Expect:** room 1 → `movie tonight?`, room 2 → `picking a film`, room 3 → `lunch?` (3 rows).
Hint: `DISTINCT ON (room_id)` together with `ORDER BY room_id, created_at DESC`. Why must the `ORDER BY` start with `room_id`?

### 10. The room-limit rule as SQL
Loyana's rule: non-admin users may be in at most 2 **active, accepted** rooms. Write one query that lists non-admin users who have **2 or more** such rooms.
**Expect:** `shiro` (1 row).
Hint: `JOIN` three tables, filter, `GROUP BY users.id`, then `HAVING count(*) >= 2`. Explain the difference between `WHERE` and `HAVING` in one sentence.

---

## Part D: Writing data safely with transactions

Run each block, check the result, then **`ROLLBACK`** so the seed data stays intact.

### 11. Soft delete
```sql
BEGIN;
-- write an UPDATE that soft-deletes the room named 'study' (set deleted_at to now())
-- then SELECT the active rooms: expect 2 rows
ROLLBACK;
-- SELECT the active rooms again: expect 3 rows
```

### 12. Predict the cascade
Before running, **write down** how many rows you expect in `messages` and `room_members` after deleting user `mika` (id 4), given the `ON DELETE CASCADE` rules in `schema.sql`.
```sql
BEGIN;
DELETE FROM users WHERE id = 4;
SELECT count(*) FROM messages;       -- your prediction?
SELECT count(*) FROM room_members;   -- your prediction?
ROLLBACK;
```
Then run it and compare. Which of Loyana's real bugs (see Drill 2 in `docs/DOJO_RECAP.md`) was this the same idea as?

---

## When you're done
Send your `my-answers.sql` to your tutor for review. Tell me which ones felt shaky, and I'll add them to [REFRESHERS.md](../../REFRESHERS.md).
