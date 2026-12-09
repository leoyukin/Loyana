import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    sleep,
    runSequential,
    runParallel,
    groupBy,
    countByRole,
    makeCounter,
    debounce,
    displayName,
    withTimeout,
    retry,
} from './exercises.js';

test('1. sleep resolves after roughly ms', async () => {
    const start = Date.now();
    const result = await sleep(50);
    const elapsed = Date.now() - start;
    assert.equal(result, undefined);
    assert.ok(elapsed >= 45, `waited only ${elapsed}ms`);
});

test('2. runSequential runs in order, one at a time', async () => {
    const log = [];
    const results = await runSequential([30, 20, 10], async (ms) => {
        await sleep(ms);
        log.push(ms);
        return ms * 2;
    });
    assert.deepEqual(log, [30, 20, 10], 'items must finish in the order given');
    assert.deepEqual(results, [60, 40, 20]);
});

test('3. runParallel runs together and keeps result order', async () => {
    const start = Date.now();
    const results = await runParallel([1, 2, 3], async (n) => {
        await sleep(80);
        return n * 10;
    });
    const elapsed = Date.now() - start;
    assert.deepEqual(results, [10, 20, 30]);
    assert.ok(elapsed < 200, `took ${elapsed}ms, that looks sequential`);
});

test('4. groupBy', () => {
    assert.deepEqual(groupBy([1, 2, 3, 4], (n) => (n % 2 ? 'odd' : 'even')), {
        odd: [1, 3],
        even: [2, 4],
    });
    assert.deepEqual(groupBy([], (x) => x), {});
    assert.deepEqual(groupBy(['apple', 'avocado', 'banana'], (w) => w[0]), {
        a: ['apple', 'avocado'],
        b: ['banana'],
    });
});

test('5. countByRole', () => {
    const users = [{ role: 'member' }, { role: 'admin' }, { role: 'member' }, { role: 'trusted' }];
    assert.deepEqual(countByRole(users), { member: 2, admin: 1, trusted: 1 });
    assert.deepEqual(countByRole([]), {});
});

test('6. makeCounter has private, independent state', () => {
    const a = makeCounter();
    const b = makeCounter();
    a.inc();
    a.inc();
    a.dec();
    b.inc();
    assert.equal(a.value(), 1);
    assert.equal(b.value(), 1);
    a.inc();
    assert.equal(a.value(), 2);
    assert.equal(b.value(), 1, 'counters must not share state');
    assert.equal(a.count, undefined, 'count must not be exposed as a property');
});

test('7. debounce fires once with the last arguments', async () => {
    const calls = [];
    const fn = debounce((x) => calls.push(x), 40);
    fn('a');
    fn('b');
    fn('c');
    assert.equal(calls.length, 0, 'must not fire immediately');
    await sleep(120);
    assert.deepEqual(calls, ['c']);
    fn('d');
    await sleep(120);
    assert.deepEqual(calls, ['c', 'd']);
});

test('8. displayName uses ?? not ||', () => {
    assert.equal(displayName({ displayName: 'Shiro', username: 'shiro' }), 'Shiro');
    assert.equal(displayName({ displayName: null, username: 'shiro' }), 'shiro');
    assert.equal(displayName({ username: 'shiro' }), 'shiro');
    assert.equal(displayName({ displayName: '', username: 'shiro' }), '', 'empty string is a real value');
    assert.equal(displayName({}), 'unknown');
    assert.equal(displayName(null), 'unknown');
    assert.equal(displayName(undefined), 'unknown');
});

test('9. withTimeout', async () => {
    await assert.rejects(withTimeout(sleep(200), 30), { message: 'timeout' });
    const fast = new Promise((resolve) => setTimeout(() => resolve('ok'), 10));
    assert.equal(await withTimeout(fast, 200), 'ok');
    await assert.rejects(withTimeout(Promise.reject(new Error('boom')), 200), { message: 'boom' });
});

test('10. retry returns the first success', async () => {
    let calls = 0;
    const result = await retry(async () => {
        calls += 1;
        if (calls < 3) throw new Error(`fail ${calls}`);
        return 'done';
    }, 5);
    assert.equal(result, 'done');
    assert.equal(calls, 3);
});

test('10b. retry throws the LAST error after all attempts', async () => {
    let calls = 0;
    await assert.rejects(
        retry(async () => {
            calls += 1;
            throw new Error(`fail ${calls}`);
        }, 3),
        { message: 'fail 3' },
    );
    assert.equal(calls, 3);
});
