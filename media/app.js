/* Big-O Lens dashboard · © 2026 Imudaypamu · https://github.com/Imudaypamu/bigo-lens */
(function () {
  const { h, clear, post, on, badge, hero, btn, kpis, card, empty, table, tabs } = UI;
  const app = document.getElementById('app');
  const INIT = window.__INITIAL__ || {};
  let d = null; let tabsApi = null; let wantTab = ''; let focusLine = INIT.focus === undefined ? null : INIT.focus;

  on('data', (x) => { d = x; render(); });
  on('focus', (x) => { focusLine = x.line; if (tabsApi) tabsApi.select('explain'); else wantTab = 'explain'; });
  on('tab', (x) => { if (tabsApi) tabsApi.select(x.tab); else wantTab = x.tab; });
  post('ready');
  if (focusLine !== null) wantTab = 'explain';

  const CONF = { high: 'good', medium: 'warning', low: 'serious' };
  const cx = (f) => badge(f.status || 'info', f.timeText);
  const locked = (feature, title, text) => card(null, empty('✦', title, text, btn('✦ See Premium', () => post('upgrade', { feature }), { kind: 'primary' })));
  const fmtOps = (n) => fmtOps0(n).replace(/\.0(?= |$)/, '');
  const fmtOps0 = (n) => (n >= 1e15 ? n.toExponential(1) : n >= 1e9 ? (n / 1e9).toFixed(1) + ' B' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : n >= 1e3 ? (n / 1e3).toFixed(1) + ' K' : String(Math.round(n)));
  const ORDER = ['constant', 'logarithmic', 'sublinear', 'linear', 'linearithmic', 'quadratic', 'cubic', 'polynomial', 'exponential', 'factorial'];
  const CAT_COLOR = { constant: 'var(--good)', logarithmic: 'var(--good)', sublinear: 'var(--good)', linear: 'var(--s1)', linearithmic: 'var(--s2)', quadratic: 'var(--warning)', cubic: 'var(--serious)', polynomial: 'var(--serious)', exponential: 'var(--critical)', factorial: 'var(--critical)' };

  function render() {
    clear(app);
    const fns = d.functions;
    app.appendChild(hero({
      icon: '⏱', title: 'Big-O Lens', subtitle: d.file ? d.file : 'Time and space complexity of your code, explained',
      meta: d.file ? [`${fns.length} function${fns.length === 1 ? '' : 's'}`, d.worst ? `slowest: ${d.worst.timeText}` : 'no functions found', d.lang] : [],
      actions: [
        btn('Time-limit check ✦', () => (d.pro ? tabsApi && tabsApi.select('budget') : post('upgrade', { feature: 'budget' })), { title: 'Does it fit n ≤ 2·10⁵ in 1 second?' }),
        btn('Workspace report ✦', () => post('scanWorkspace'), { title: 'Every function in the project, slowest first' })
      ]
    }));
    if (!d.file) {
      app.appendChild(card(null, empty('⏱', 'Open a source file', 'Open a Python, C, C++, Java, C#, JavaScript, TypeScript, Go, Rust or Kotlin file. Complexity appears above every function, and this view explains it step by step.')));
      app.appendChild(cheatCard());
      return;
    }
    const quad = fns.filter((f) => ORDER.indexOf(f.category) >= ORDER.indexOf('quadratic')).length;
    const rough = fns.filter((f) => f.confidence === 'low').length;
    const slow = d.budget ? d.budget.rows.filter((r) => r.verdict !== 'fits').length : null;
    app.appendChild(kpis([
      { label: 'Functions', value: String(fns.length), foot: `${fns.filter((f) => f.recursive).length} recursive` },
      { label: 'Slowest', value: d.worst ? d.worst.timeText : '—', foot: d.worst ? `${d.worst.name} · ${d.worst.category}` : '', status: d.worst ? d.worst.status : '' },
      { label: 'Quadratic or worse', value: String(quad), foot: quad ? 'worth a second look' : 'nothing heavy here', status: quad ? 'warning' : 'good' },
      { label: 'Rough estimates', value: String(rough), foot: rough ? 'loops with unclear bounds' : 'all loops understood', status: rough ? 'serious' : 'good' },
      d.budget ? { label: 'Time limit', value: slow ? `${slow} at risk` : 'all fit', foot: `n = ${fmtOps(d.budget.sizes.n)} · ${d.budget.limit}s`, status: slow ? 'critical' : 'good' }
        : { label: 'Time limit ✦', value: Object.keys(d.sizes).length ? `n ≤ ${fmtOps(d.sizes.n || Object.values(d.sizes)[0])}` : '—', foot: Object.keys(d.sizes).length ? 'constraints found in comments' : 'add “n ≤ 2·10^5” in a comment' }
    ]));
    const host = h('div'); app.appendChild(host);
    const hints = fns.reduce((a, f) => a + f.hints.length, 0);
    tabsApi = tabs(host, [
      { id: 'functions', label: 'Functions', count: fns.length, render: functionsTab },
      { id: 'explain', label: 'Explain', render: explainTab },
      { id: 'budget', label: 'Time limit ✦', render: budgetTab },
      { id: 'hints', label: 'Hints ✦', count: d.pro ? hints : undefined, render: hintsTab },
      { id: 'workspace', label: 'Workspace ✦', render: workspaceTab },
      { id: 'cheatsheet', label: 'Cheat sheet', render: (el) => el.appendChild(cheatCard()) }
    ], { key: 'main', active: wantTab || undefined });
    wantTab = '';
  }

  function functionsTab(el) {
    const g = h('div', { class: 'grid' }); el.appendChild(g);
    const rows = d.functions.map((f) => Object.assign({}, f, { lineNo: f.line + 1 }));
    g.appendChild(card('Functions', table(rows, [
      { key: 'name', label: 'Function', render: (r) => h('a', { href: '#', onclick: (e) => { e.preventDefault(); post('reveal', { line: r.line }); } }, r.name) },
      { key: 'lineNo', label: 'Line', num: true },
      { key: 'timeText', label: 'Time', sortValue: (r) => r.rank, render: (r) => cx(r) },
      { key: 'spaceText', label: 'Space', render: (r) => h('code', null, r.spaceText) },
      { key: 'confidence', label: 'Confidence', render: (r) => badge(CONF[r.confidence], r.confidence) },
      { key: 'why', label: '', render: (r) => btn('Why?', () => { focusLine = r.line; tabsApi.select('explain'); }, { kind: 'ghost' }) }
    ], { sort: { key: 'timeText', dir: 'desc' }, placeholder: 'Filter functions…' }), { span: 8 }));
    const counts = {}; d.functions.forEach((f) => { counts[f.category] = (counts[f.category] || 0) + 1; });
    g.appendChild(card('By complexity class', Charts.donut(ORDER.filter((k) => counts[k]).map((k) => ({ label: k, value: counts[k], color: CAT_COLOR[k] })), { sort: false }), { span: 4 }));
  }

  function explainTab(el) {
    if (!d.functions.length) { el.appendChild(card(null, empty('∅', 'No functions found', 'Big-O Lens explains functions and methods. Top-level scripts are not analysed yet.'))); return; }
    let f = d.functions.find((x) => x.line === focusLine) || [...d.functions].sort((a, b) => b.rank - a.rank)[0];
    const pick = h('select', { class: 'input', onchange: (e) => { focusLine = +e.target.value; clear(el); explainTab(el); } },
      d.functions.map((x) => h('option', { value: x.line, selected: x === f ? 'selected' : null }, `${x.name}  ·  ${x.timeText}`)));
    el.appendChild(h('div', { class: 'row mt-16' }, h('label', { class: 'subtle' }, 'Function '), pick));
    const g = h('div', { class: 'grid' }); el.appendChild(g);
    g.appendChild(card(null, h('div', { class: 'verdict' },
      h('div', null, h('div', { class: 'subtle' }, 'Time'), h('div', { class: 'big-cx' }, f.timeText), badge(f.status, f.category)),
      h('div', null, h('div', { class: 'subtle' }, 'Space'), h('div', { class: 'big-cx' }, f.spaceText)),
      h('div', null, h('div', { class: 'subtle' }, 'Confidence'), h('div', { class: 'big-cx small' }, f.confidence), h('div', { class: 'subtle' }, f.confidence === 'high' ? 'every loop bound was recognised' : f.confidence === 'medium' ? 'uses an amortised or recursion model' : 'some loop bounds were guessed')),
      f.model ? h('div', { class: 'model' }, f.model) : null), { span: 12 }));
    const steps = h('ol', { class: 'steps' });
    f.reasons.filter((r) => !r.space).forEach((r) => steps.appendChild(h('li', { class: r.loop ? 'loop' : r.recursion ? 'rec' : '' },
      h('a', { href: '#', class: 'ln', onclick: (e) => { e.preventDefault(); post('reveal', { line: r.line }); } }, 'line ' + (r.line + 1)),
      h('span', null, r.text), r.total ? h('span', { class: 'total' }, 'running total ' + r.total) : null, r.why ? h('div', { class: 'subtle' }, r.why) : null)));
    if (!steps.children.length) steps.appendChild(h('li', null, 'No loops, recursion or costly library calls: constant time.'));
    const space = h('ul', { class: 'steps' }); f.reasons.filter((r) => r.space).forEach((r) => space.appendChild(h('li', null, h('span', { class: 'ln' }, 'line ' + (r.line + 1)), h('span', null, r.text))));
    g.appendChild(card('How the time adds up', h('div', null, steps, space.children.length ? h('h4', { class: 'mt-16' }, 'Space') : null, space.children.length ? space : null), { span: 6 }));
    const hot = new Set(f.hot); const loops = new Map(f.reasons.filter((r) => r.loop).map((r) => [r.line, r]));
    const code = h('div', { class: 'code' }, f.code.map((ln) => h('div', { class: 'cl' + (hot.has(ln.n) ? ' hot' : '') + (loops.has(ln.n) ? ' lp' : ''), onclick: () => post('reveal', { line: ln.n }) },
      h('span', { class: 'n' }, String(ln.n + 1)), h('span', { class: 't' }, ln.text || ' '), loops.has(ln.n) ? h('span', { class: 'mult' }, '× ' + loops.get(ln.n).c) : null)));
    g.appendChild(card('Code', code, { span: 6, hint: hot.size ? 'highlighted: the lines that set the running time' : '' }));
    if (f.hints.length) g.appendChild(card('Hints ✦', d.pro ? h('ul', { class: 'steps' }, f.hints.map((x) => h('li', null, h('span', { class: 'ln' }, 'line ' + (x.line + 1)), h('span', null, x.text)))) : empty('✦', `${f.hints.length} optimisation hint${f.hints.length > 1 ? 's' : ''} for ${f.name}`, 'Premium shows what to change to make it faster.', btn('✦ See Premium', () => post('upgrade', { feature: 'hints' }), { kind: 'primary' })), { span: 12 }));
  }

  function budgetTab(el) {
    if (!d.pro) { el.appendChild(locked('budget', 'Will it pass the time limit?', 'Premium reads constraints like “1 ≤ n ≤ 2·10⁵” from your comments, estimates the operations of each function and tells you whether it fits in the time limit for your language.')); return; }
    const b = d.budget; const saved = d.budgetSaved || {};
    const nIn = h('input', { class: 'input', placeholder: Object.keys(d.sizes).length ? 'from comments: ' + fmtOps(d.sizes.n || Object.values(d.sizes)[0]) : 'e.g. 2e5', value: saved.n || '' });
    const tIn = h('input', { class: 'input', placeholder: '1', value: saved.timeLimit || '', style: { width: '80px' } });
    el.appendChild(card(null, h('div', { class: 'row' }, h('span', null, 'n ='), nIn, h('span', null, 'time limit'), tIn, h('span', null, 's'),
      btn('Check', () => post('setBudget', { n: parseNum(nIn.value), timeLimit: +tIn.value || 0 }), { kind: 'primary' }),
      h('span', { class: 'subtle' }, `budget ≈ ${fmtOps(b.budgetOps)} operations (${fmtOps(b.perSec)}/s for ${d.lang})`))));
    const g = h('div', { class: 'grid' }); el.appendChild(g);
    g.appendChild(card('Per function', table(b.rows.map((r) => Object.assign({}, r, { lineNo: r.line + 1 })), [
      { key: 'name', label: 'Function', render: (r) => h('a', { href: '#', onclick: (e) => { e.preventDefault(); post('reveal', { line: r.line }); } }, r.name) },
      { key: 'timeText', label: 'Time', render: (r) => h('code', null, r.timeText) },
      { key: 'ops', label: 'Operations', num: true, fmt: (v) => fmtOps(v) },
      { key: 'seconds', label: 'Est. time', num: true, fmt: (v) => (v < 0.001 ? '< 1 ms' : v < 1 ? Math.round(v * 1000) + ' ms' : v < 3600 ? v.toFixed(1) + ' s' : 'hours+') },
      { key: 'verdict', label: 'Verdict', render: (r) => badge(r.status, r.verdict) }
    ], { sort: { key: 'ops', dir: 'desc' }, search: false }), { span: 7 }));
    g.appendChild(card('Operations vs budget (log scale)', Charts.hbars(b.rows.map((r) => ({ label: r.name, value: Math.max(0, Math.log10(Math.max(1, r.ops))), status: r.status })), { fmt: (v) => '10^' + v.toFixed(1), valueLabel: 'operations', labelWidth: '140px', max: Math.max(Math.log10(b.budgetOps) + 2, ...b.rows.map((r) => Math.log10(Math.max(1, r.ops)))) }), { span: 5, hint: `budget 10^${Math.log10(b.budgetOps).toFixed(1)}` }));
    el.appendChild(h('p', { class: 'subtle mt-16' }, 'Rule of thumb: about 10⁸ simple operations per second in C++, 10⁷ in Python. Constant factors, cache effects and I/O can move this by 10×, so treat “tight” as a warning.'));
  }

  function hintsTab(el) {
    const all = []; d.functions.forEach((f) => f.hints.forEach((x) => all.push(Object.assign({ fn: f }, x))));
    if (!d.pro) { el.appendChild(locked('hints', all.length ? `${all.length} optimisation hint${all.length > 1 ? 's' : ''} in this file` : 'Optimisation hints', 'Premium spots list lookups inside loops, sorting inside loops, front-of-list removals, pair-sum checks and exponential recursion, and suggests the faster pattern. They also appear as editor hints.')); return; }
    if (!all.length) { el.appendChild(card(null, empty('✓', 'No hints', 'Nothing obviously slow: no list lookups in loops, repeated sorting or uncached recursion.'))); return; }
    el.appendChild(card(null, UI.findingsList(all.map((x) => ({ severity: x.fn.status === 'critical' ? 'critical' : x.fn.status === 'good' ? 'info' : 'warning', title: x.text, code: `${x.fn.name} · line ${x.line + 1}`, detail: `${x.fn.name} is ${x.fn.timeText}`, line: x.line })), { onClick: (f) => post('reveal', { line: f.line }) }), { class: 'mt-16' }));
  }

  function workspaceTab(el) {
    if (!d.pro) { el.appendChild(locked('workspace', 'Workspace report', 'Premium analyses every function in the project, lists the slowest first and exports a Markdown report.')); return; }
    const s = d.scan;
    el.appendChild(h('div', { class: 'row mt-16' }, btn(s ? 'Re-scan workspace' : 'Scan workspace', () => post('scanWorkspace'), { kind: 'primary' }), s ? btn('Export Markdown', () => post('exportReport')) : null,
      s ? h('span', { class: 'subtle' }, `${s.rows.length} functions in ${s.files} files · ${new Date(s.at).toLocaleTimeString()}`) : null));
    if (!s) return;
    const g = h('div', { class: 'grid' }); el.appendChild(g);
    const counts = {}; s.rows.forEach((r) => { counts[r.category] = (counts[r.category] || 0) + 1; });
    g.appendChild(card('Slowest functions', table(s.rows, [
      { key: 'name', label: 'Function', render: (r) => h('a', { href: '#', onclick: (e) => { e.preventDefault(); post('revealFile', { file: r.abs, line: r.line }); } }, r.name) },
      { key: 'file', label: 'File' },
      { key: 'timeText', label: 'Time', sortValue: (r) => r.rank, render: (r) => badge(r.status, r.timeText) },
      { key: 'spaceText', label: 'Space' },
      { key: 'confidence', label: 'Confidence', render: (r) => badge(CONF[r.confidence], r.confidence) }
    ], { sort: { key: 'timeText', dir: 'desc' }, maxHeight: 520 }), { span: 8 }));
    g.appendChild(card('Complexity classes', Charts.donut(ORDER.filter((k) => counts[k]).map((k) => ({ label: k, value: counts[k], color: CAT_COLOR[k] })), { sort: false }), { span: 4 }));
  }

  function cheatCard() {
    return card('Which complexity fits which input size? (≈1 second)', table(d.cheatsheet, [
      { key: 'n', label: 'Input size' }, { key: 'c', label: 'Target complexity', render: (r) => h('code', null, r.c) }, { key: 'e', label: 'Typical techniques' }
    ], { search: false }), { class: 'mt-16' });
  }
  function parseNum(s) {
    const t = String(s).replace(/[,_\s]/g, '').replace(/[×x·]/g, '*').replace(/\*\*/g, '^');
    let m = /^(\d+(?:\.\d+)?)\*10\^(\d+)$/.exec(t); if (m) return +m[1] * Math.pow(10, +m[2]);
    m = /^10\^(\d+)$/.exec(t); if (m) return Math.pow(10, +m[1]);
    const v = Number(t); return isFinite(v) ? v : 0;
  }
})();
