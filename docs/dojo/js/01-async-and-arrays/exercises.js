// Dojo JS 1: async, arrays, closures, timers.
// Replace each `throw new Error('TODO')` with your own implementation.
// Run the checks from docs/dojo/js with:   node --test 01-async-and-arrays
// Read exercises.md first for the idea behind each one.

// 1. Promise that resolves after `ms` milliseconds (resolves with undefined).
export function sleep(ms) {
    throw new Error('TODO');
}

// 2. Run asyncFn on each item ONE AT A TIME, in order (wait for each to finish
//    before starting the next). Return the array of results, in order.
export async function runSequential(items, asyncFn) {
    throw new Error('TODO');
}

// 3. Run asyncFn on every item AT THE SAME TIME. Return results in the
//    original item order.
export async function runParallel(items, asyncFn) {
    throw new Error('TODO');
}

// 4. Group an array into an object of arrays by a key function.
//    groupBy([1, 2, 3, 4], (n) => (n % 2 ? 'odd' : 'even'))
//    -> { odd: [1, 3], even: [2, 4] }
export function groupBy(array, keyFn) {
    throw new Error('TODO');
}

// 5. Count users per role using reduce().
//    countByRole([{role:'member'},{role:'admin'},{role:'member'}])
//    -> { member: 2, admin: 1 }
export function countByRole(users) {
    throw new Error('TODO');
}

// 6. Closure: each call to makeCounter() returns its OWN private counter.
//    const c = makeCounter(); c.inc(); c.inc(); c.dec(); c.value() === 1
//    The count must not be readable/writable except through these methods.
export function makeCounter() {
    throw new Error('TODO');
}

// 7. Debounce: returns a function that waits `ms` after the LAST call before
//    calling fn, using the arguments of the last call. Earlier calls are dropped.
export function debounce(fn, ms) {
    throw new Error('TODO');
}

// 8. Display name for a profile.
//    - Use profile.displayName if it is not null/undefined (even if it is '').
//    - else profile.username
//    - else 'unknown' (also when profile itself is null/undefined).
//    Hint: this is about `??` versus `||`, plus optional chaining `?.`.
export function displayName(profile) {
    throw new Error('TODO');
}

// 9. Race a promise against a timer. If `promise` does not settle within `ms`,
//    reject with new Error('timeout'). If it settles first, pass through its
//    result or error. Clear the timer so it does not keep the process alive.
export function withTimeout(promise, ms) {
    throw new Error('TODO');
}

// 10. Call asyncFn() up to `times` attempts. Return the first success.
//     If every attempt fails, throw the LAST error.
export async function retry(asyncFn, times) {
    throw new Error('TODO');
}
