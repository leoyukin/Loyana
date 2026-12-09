# JS 1: Async, Arrays, Closures, Timers

**Files:** edit [exercises.js](./exercises.js) and replace each `throw new Error('TODO')` with your own code. Don't edit `exercises.test.js`.

**Run the checks** (from `docs/dojo/js`):
```powershell
node --test 01-async-and-arrays
```
Green ✔ means the behavior is right. Red ✖ shows what was expected vs. what you returned. Fix one at a time. Start from the top.

**Rule:** predict, then run. Before you run the tests for a function, say out loud what it should do on the first example.

---

## What each drill is really about

| # | Function | Concept | Why it matters in Loyana |
|---|---|---|---|
| 1 | `sleep` | A Promise you create yourself: `new Promise((resolve) => ...)` | Same shape as the ICE-gathering wait in `useWhipStream.js` |
| 2 | `runSequential` | `for...of` + `await` runs one at a time | Deleting files before rows (Drill 2 in `DOJO_RECAP.md`) |
| 3 | `runParallel` | `Promise.all` + `map` runs together, order preserved | `Promise.all` in `refreshSocialData` |
| 4 | `groupBy` | `reduce` building an object | Grouping members by room, messages by sender |
| 5 | `countByRole` | `reduce` with a counter object | Admin overview stats |
| 6 | `makeCounter` | Closures: private state in a function | React state and hooks are built on closures |
| 7 | `debounce` | Timers + closures | Search boxes, resize handlers, rate-limiting UI |
| 8 | `displayName` | `??` vs `\|\|`, optional chaining `?.` | The truthy-string bug (Drill 7) |
| 9 | `withTimeout` | `Promise.race`, clearing timers | The 1.5 s ICE-gather fallback |
| 10 | `retry` | Loops with `try/catch` and `await` | Reconnect logic for sockets and streams |

## Hints (open only if you're stuck for 5+ minutes)

<details><summary>1. sleep</summary>

`setTimeout(callback, ms)` calls `callback` later. Which function must you pass to `new Promise` to make it finish?
</details>

<details><summary>2 vs 3. sequential vs parallel</summary>

`items.forEach(async ...)` does neither. It fires everything and returns before anything finishes. Sequential needs a loop that `await`s inside. Parallel needs all the Promises *started first* (with `map`), then awaited together.
</details>

<details><summary>4/5. reduce</summary>

`array.reduce((accumulator, item) => ..., startingValue)`. The accumulator here is an object. Always return it at the end of the callback.
</details>

<details><summary>6. makeCounter</summary>

A variable declared *inside* `makeCounter` but outside the returned methods lives on after the function returns, and only those methods can see it.
</details>

<details><summary>7. debounce</summary>

Keep the timer id in a variable outside the returned function. On every call: cancel the previous timer, then start a new one. `...args` collects the arguments.
</details>

<details><summary>8. displayName</summary>

`a || b` uses `b` for *any falsy* `a` (`''`, `0`, `false`). `a ?? b` uses `b` only for `null` or `undefined`. The test with an empty string is there on purpose.
</details>

<details><summary>9. withTimeout</summary>

Build a second promise that rejects after `ms`, then `Promise.race([promise, thatPromise])`. Save the timer id and call `clearTimeout` when the race ends (`.finally(...)`).
</details>

<details><summary>10. retry</summary>

Loop `times` times, `try { return await asyncFn() } catch (err) { lastError = err }`. After the loop, throw the last error.
</details>

---

## When you're done
Tell your tutor which functions you got stuck on or which tests failed the first time. Those go into [REFRESHERS.md](../../REFRESHERS.md).
