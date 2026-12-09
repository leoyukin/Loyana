# Refreshers (your living study sheet)

Your tutor updates this file after every session. Use it on your own: skim the cheat sheets, redo the drills in the review queue, and tick them off.

Related: [DOJO_RECAP.md](../DOJO_RECAP.md) has the 7 bugs from the v0.10 sprint (socket parentheses, `forEach(async)`, missing `await`, missing `.join()`, missing `return`, never-resolving Promises, `useEffect` cleanup and truthy strings).

---

## Where I struggle (running list)
Add a line each time something trips you up: what, why, and the one-line rule.

| Date | Topic | What went wrong | Rule to remember |
|---|---|---|---|
| (earlier) | Express/Knex/React | See the 7 drills in `DOJO_RECAP.md` | Parentheses first, `await` every query, `return` in middleware, `resolve()` in Promises, clean up effects |
| | | | |

---

## Review queue (spaced repetition)
Redo a drill 2 days after you first did it, then again after 1 week. If you got it right without help twice, move it to "known".

| Drill | First done | Redo #1 (+2 days) | Redo #2 (+1 week) | Status |
|---|---|---|---|---|
| Postgres 1, queries 1-12 | | | | not started |
| JS 1, async/arrays/closures | | | | not started |

---

## PostgreSQL cheat sheet (grows each session)

**Shape of a query**
```sql
SELECT   columns
FROM     table
JOIN     other ON table.x = other.y
WHERE    row filter            -- runs BEFORE grouping
GROUP BY columns
HAVING   group filter          -- runs AFTER grouping
ORDER BY columns
LIMIT    n;
```

**Habits**
- Missing value = `NULL`. Test it with `IS NULL` / `IS NOT NULL`, never `= NULL`.
- `count(*)` counts rows; `count(col)` skips NULLs.
- Every prefix you use in `WHERE`/`SELECT` (`rooms.`, `users.`) must be joined. (Same as Drill 4.)
- `LEFT JOIN` keeps rows with no match. Put conditions about the right-hand table in `ON`, not `WHERE`, or you turn it back into an inner join.
- `DISTINCT ON (x)` keeps the first row per `x`, so `ORDER BY` must start with `x`.
- Transactions: `BEGIN; ... ROLLBACK;` to experiment safely, `COMMIT;` to keep changes.
- `ON DELETE CASCADE` deletes child rows automatically. Read child data *before* deleting the parent if you need it (e.g. file names).

**psql:** `\dt` tables, `\d table` describe, `\x` vertical output, `\i file.sql` run file, `\q` quit.

---

## JavaScript cheat sheet (grows each session)

- `async` functions always return a Promise. `await` pauses *that function* until the Promise settles.
- `forEach(async ...)` does **not** wait. Use `for...of` with `await` (sequential) or `Promise.all(array.map(...))` (parallel).
- `new Promise((resolve, reject) => ...)`: if you never call `resolve`/`reject`, the `await` hangs forever. Add a timeout fallback.
- `a || b` falls back on any falsy value (`''`, `0`, `false`). `a ?? b` falls back only on `null`/`undefined`.
- `obj?.prop` returns `undefined` instead of throwing when `obj` is null/undefined.
- Closures: an inner function remembers variables from where it was created. That's how private state and React hooks work.
- Timers: `setTimeout` / `setInterval` return an id. Keep it and `clearTimeout` / `clearInterval` it (React: in the `useEffect` cleanup).
- `array.reduce((acc, item) => ..., start)`: always return `acc`.

---

## Session log
| Date | Session | Notes |
|---|---|---|
| 2026-12-08 | Dojo created | Postgres setup + Postgres 1 (12 queries), JS 1 (10 functions with tests). Nothing attempted yet. |
