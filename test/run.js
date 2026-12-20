'use strict';
const { test, run, assert } = require('./harness');
const B = require('../lib/bigo');
const C = require('../lib/cx');
const tiers = require('../lib/tiers');
const cases = require('./cases');

test('complexity algebra: multiply, add, simplify and format', () => {
  assert.strictEqual(C.format(C.mul(C.N('n'), C.N('n'))), 'O(n²)');
  assert.strictEqual(C.format(C.add(C.N('n', 2), C.NLOGN())), 'O(n²)');
  assert.strictEqual(C.format(C.add(C.N('v'), C.N('e'))), 'O(v + e)');
  assert.strictEqual(C.format(C.mul(C.N('n'), C.N('m'))), 'O(n·m)');
  assert.strictEqual(C.format(C.mul(C.EXP('n', 2), C.N('n'))), 'O(2ⁿ · n)');
  assert.strictEqual(C.format(C.mul(C.FACT('n'), C.N('n'))), 'O(n! · n)');
  assert.strictEqual(C.format(C.N('n', 0.5)), 'O(√n)');
  assert.strictEqual(C.format(C.ONE()), 'O(1)');
  assert.strictEqual(C.category(C.NLOGN()), 'linearithmic');
  assert.ok(C.ops(C.N('n', 2), { n: 1000 }) === 1e6);
});

for (const c of cases) {
  test(`${c.lang}: ${c.name} is ${c.time}`, () => {
    const r = B.analyse(c.src, c.lang);
    const f = r.functions.find((x) => x.name === (c.fn || c.name));
    assert.ok(f, 'function found: ' + r.functions.map((x) => x.name));
    assert.strictEqual(f.timeText, c.time);
    if (c.space) assert.strictEqual(f.spaceText, c.space);
    assert.ok(f.reasons.length || f.timeText === 'O(1)');
  });
}

test('comments and strings never count as loops', () => {
  const r = B.analyse('def f(n):\n    # for i in range(n): for j in range(n)\n    s = "while True: for x in y"\n    return n\n', 'python');
  assert.strictEqual(r.functions[0].timeText, 'O(1)');
  const c = B.analyse('int f(int n) {\n  /* for (int i = 0; i < n; i++) */\n  // while (n) {}\n  return n;\n}', 'cpp');
  assert.strictEqual(c.functions[0].timeText, 'O(1)');
});

test('hot lines point at the dominating statements', () => {
  const r = B.analyse(cases.find((c) => c.name === 'twoSumBrute').src, 'python');
  const f = r.functions[0];
  assert.ok(f.hot.includes(4), 'the comparison inside both loops is hot: ' + f.hot);
  assert.ok(f.reasons.some((x) => x.loop && x.total === 'O(n²)'));
});

test('functions calling other functions add their cost', () => {
  const src = 'def helper(a):\n    a.sort()\n    return a\n\ndef main(nums):\n    for x in nums:\n        pass\n    return helper(nums)\n';
  const r = B.analyse(src, 'python');
  assert.strictEqual(r.functions.find((f) => f.name === 'main').timeText, 'O(n log n)');
});

test('optimisation hints', () => {
  const get = (n) => { const c = cases.find((x) => x.name === n); return B.analyse(c.src, c.lang).functions.find((x) => x.name === (c.fn || c.name)).hints.map((h) => h.text).join(' | '); };
  assert.ok(/sort once/i.test(get('sortedLoop')));
  assert.ok(/hash set/i.test(get('contains')));
  assert.ok(/cache|memo/i.test(get('fib')));
  assert.ok(/hash map/i.test(get('twoSumBrute')));
  assert.strictEqual(get('twoSum'), '');
  const dq = B.analyse('def f(q):\n    while q:\n        x = q.pop(0)\n', 'python').functions[0].hints.map((h) => h.text).join();
  assert.ok(/deque/.test(dq));
});

test('constraints and the time-limit check', () => {
  assert.deepStrictEqual(['2 * 10^5', '1e5', '10^9', '200000', '2×10⁵', '10**6'].map(B.parseNum), [2e5, 1e5, 1e9, 2e5, 2e5, 1e6]);
  const k = B.constraints('// 1 <= n <= 2 * 10^5\n# 1 ≤ q ≤ 1e4\n# time limit: 2 seconds');
  assert.deepStrictEqual(B.constraints('// Constraints: 1 <= n <= 10^5, time limit: 1 second').sizes, { n: 1e5 });
  assert.deepStrictEqual(B.constraints('n ≤ 10⁵, 1 ≤ m ≤ 3·10⁵, k <= 1e9').sizes, { n: 1e5, m: 3e5, k: 1e9 });
  assert.deepStrictEqual(k, { sizes: { n: 2e5, q: 1e4 }, timeLimit: 2 });
  const src = '# 1 <= n <= 2*10^5\n' + cases.find((c) => c.name === 'twoSumBrute').src + '\n' + cases.find((c) => c.name === 'twoSum').src;
  const b = B.budget(B.analyse(src, 'python'));
  assert.deepStrictEqual(b.rows.map((r) => r.verdict), ['too slow', 'fits']);
  assert.strictEqual(b.perSec, 1e7);
  const b2 = B.budget(B.analyse(src, 'python'), { sizes: { n: 1000 }, timeLimit: 1 });
  assert.deepStrictEqual(b2.rows.map((r) => r.verdict), ['fits', 'fits']);
});

test('languages, extensions and the cheat sheet', () => {
  assert.strictEqual(B.langFromPath('a/b/sol.cpp'), 'cpp');
  assert.strictEqual(B.langFromPath('x.rs'), 'rust');
  assert.strictEqual(B.langFromPath('README.md'), null);
  assert.ok(B.CHEATSHEET.length >= 7);
  tiers.premium.forEach((f) => assert.ok(f.id && f.label && f.detail));
  Object.values(tiers.messages).forEach((id) => assert.ok(tiers.premium.some((f) => f.id === id), id));
});

test('large files stay fast', () => {
  const body = cases.map((c) => (c.lang === 'python' ? c.src : '')).join('\n');
  const big = Array.from({ length: 30 }, () => body).join('\n');
  const t0 = Date.now(); const r = B.analyse(big, 'python');
  assert.ok(r.functions.length > 300);
  assert.ok(Date.now() - t0 < 4000, 'took ' + (Date.now() - t0) + ' ms');
});

run();
