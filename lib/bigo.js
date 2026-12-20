'use strict';
/**
 * Big-O Lens analyser: estimates the time and space complexity of each function in a source file
 * from its loops, library calls and recursion, and explains how it got there.
 * Works on Python, C, C++, Java, C#, JavaScript, TypeScript, Go, Rust and Kotlin. No VS Code dependency.
 * © 2026 Imudaypamu · https://github.com/Imudaypamu/bigo-lens
 */
const C = require('./cx');

const LANGS = {
  python: 'py', c: 'c', cpp: 'c', java: 'java', csharp: 'java', javascript: 'js', typescript: 'js', javascriptreact: 'js', typescriptreact: 'js', go: 'go', rust: 'rust', kotlin: 'kotlin'
};
const EXT_LANG = { py: 'python', c: 'c', h: 'c', cc: 'cpp', cpp: 'cpp', cxx: 'cpp', hpp: 'cpp', java: 'java', cs: 'csharp', js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascriptreact', ts: 'typescript', tsx: 'typescriptreact', go: 'go', rs: 'rust', kt: 'kotlin' };
const family = (lang) => LANGS[lang] || 'c';
const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'function', 'else', 'do', 'sizeof', 'new', 'delete', 'throw', 'using', 'typedef', 'define', 'elif', 'match', 'when', 'synchronized', 'foreach', 'loop', 'try', 'with', 'lock', 'unsafe', 'defer', 'go', 'select', 'case']);

// ------------------------------------------------------------------ source cleanup
/** Blank out comments and string contents, keeping one output line per input line. */
function strip(text, lang) {
  const py = family(lang) === 'py';
  const out = []; let cur = ''; let i = 0; const s = text;
  let mode = ''; let quote = '';
  while (i < s.length) {
    const ch = s[i]; const two = s.slice(i, i + 2); const three = s.slice(i, i + 3);
    if (ch === '\r') { i++; continue; }
    if (ch === '\n') { out.push(cur); cur = ''; i++; if (mode === 'line') mode = ''; if (mode === 'str' && !py) mode = ''; continue; }
    if (mode === 'line') { i++; continue; }
    if (mode === 'block') { if (two === '*/') { mode = ''; i += 2; } else i++; continue; }
    if (mode === 'str') {
      if (ch === '\\') { i += 2; continue; }
      if (quote.length === 3 ? three === quote : ch === quote) { cur += quote; i += quote.length; mode = ''; continue; }
      i++; continue;
    }
    if (py && ch === '#') { mode = 'line'; i++; continue; }
    if (!py && two === '//') { mode = 'line'; i += 2; continue; }
    if (!py && two === '/*') { mode = 'block'; i += 2; continue; }
    if (py && (three === '"""' || three === "'''")) { quote = three; mode = 'str'; cur += three; i += 3; continue; }
    if (ch === '"' || ch === '`' || (ch === "'" && !(lang === 'rust' && /^'[a-z_]\w*[^']/.test(s.slice(i, i + 4))))) { quote = ch; mode = 'str'; cur += ch; i++; continue; }
    cur += ch; i++;
  }
  out.push(cur);
  return out;
}

// ------------------------------------------------------------------ functions
function indentOf(line) { const m = /^[ \t]*/.exec(line)[0]; return m.replace(/\t/g, '    ').length; }
function matchParen(str, open) {
  const pair = { '(': ')', '[': ']', '{': '}' }; const close = pair[str[open]]; let d = 0;
  for (let i = open; i < str.length; i++) { if (str[i] === str[open]) d++; else if (str[i] === close) { d--; if (!d) return i; } }
  return -1;
}
/** Find the line/column of the brace that closes the one at (li, ci). */
function closeBrace(lines, li, ci) {
  let d = 0;
  for (let l = li; l < lines.length; l++) {
    const s = lines[l];
    for (let c = l === li ? ci : 0; c < s.length; c++) {
      if (s[c] === '{') d++;
      else if (s[c] === '}') { d--; if (!d) return { line: l, col: c }; }
    }
  }
  return { line: lines.length - 1, col: (lines[lines.length - 1] || '').length };
}

const FN_PATTERNS = [
  /^\s*(?:export\s+)?(?:async\s+)?function\s*\*?\s*(\w+)\s*\(([^)]*)\)?/,
  /^\s*(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?(?:function\b[^(]*\(([^)]*)\)|\(([^)]*)\)\s*(?::\s*[^=]+)?=>|(\w+)\s*=>)/,
  /^\s*func\s+(?:\([^)]*\)\s*)?(\w+)\s*\(([^)]*)\)/,
  /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:const\s+)?(?:unsafe\s+)?fn\s+(\w+)\s*(?:<[^>]*>)?\s*\(([^)]*)\)/,
  /^\s*(?:(?:private|public|internal|protected|override|open|inline|suspend|tailrec)\s+)*fun\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?(\w+)\s*\(([^)]*)\)/,
  /^\s*(?:auto|std::function<[^>]*>|function<[^>]*>)\s+(\w+)\s*=\s*\[[^\]]*\]\s*\(([^)]*)\)/,
  /^\s*(?:(?:public|private|protected|static|final|virtual|inline|constexpr|override|async|unsafe|extern|friend|explicit|synchronized|abstract|internal|sealed|readonly|template\s*<[^>]*>)\s+)*(?:[\w:<>,.\[\]*&?]+\s+)+[*&]*(\w+)\s*\(([^;{}]*)\)\s*(?:const\s*)?(?:noexcept\s*)?(?:override\s*)?(?:throws\s+[\w.,\s]+)?(?:->\s*[\w:<>*&]+\s*)?\{?\s*$/,
  /^\s*(?:(?:public|private|protected|static|async|get|set)\s+)*(\w+)\s*\(([^)]*)\)\s*(?::\s*[\w<>[\]|, ]+)?\s*\{\s*$/
];

function findFunctions(lines, lang) {
  const fns = [];
  if (family(lang) === 'py') {
    for (let i = 0; i < lines.length; i++) {
      const m = /^(\s*)(?:async\s+)?def\s+(\w+)\s*\(([^)]*)\)?/.exec(lines[i]);
      if (!m) continue;
      const ind = indentOf(lines[i]); let end = i;
      // a signature may span lines; the body starts after the line ending with ':'
      let bodyStart = i; while (bodyStart < lines.length && !/:\s*$/.test(lines[bodyStart])) bodyStart++;
      for (let j = bodyStart + 1; j < lines.length; j++) { if (!lines[j].trim()) continue; if (indentOf(lines[j]) <= ind) break; end = j; }
      const decorators = []; for (let j = i - 1; j >= 0 && /^\s*@/.test(lines[j]); j--) decorators.push(lines[j].trim());
      const params = splitTop(m[3] || '').map((p) => p.split(/[:=]/)[0].replace(/^\*+/, '').trim()).filter((p) => p && p !== 'self' && p !== 'cls');
      fns.push({ name: m[2], line: i, bodyStart: bodyStart + 1, end, params, decorators, indent: ind });
    }
    return fns;
  }
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i];
    if (!s.trim() || /^\s*(?:if|for|while|switch|return|else|catch|do|case|#)\b/.test(s)) continue;
    let m = null;
    for (const re of FN_PATTERNS) { m = re.exec(s); if (m) break; }
    if (!m || KEYWORDS.has(m[1])) continue;
    // find the opening brace on this or the next two lines
    let li = i; let ci = s.indexOf('{', m[0].length - 1 >= 0 ? s.indexOf(m[1]) : 0);
    if (/=>\s*[^{\s]/.test(s) && !/=>\s*\{/.test(s)) { fns.push({ name: m[1], line: i, bodyStart: i, end: i, params: params(m), inline: s.slice(s.indexOf('=>') + 2), decorators: [] }); continue; }
    while (ci < 0 && li < i + 2 && li + 1 < lines.length) { li++; if (/^\s*\{/.test(lines[li]) || (/^\s*(?:const|throws|->|where|:)/.test(lines[li]) && lines[li].includes('{'))) ci = lines[li].indexOf('{'); else if (lines[li].trim()) break; }
    if (ci < 0) continue;
    const close = closeBrace(lines, li, ci);
    if (close.line === li && lines[li].slice(ci).trim() === '{}') continue;
    fns.push({ name: m[1], line: i, bodyStart: li, bodyCol: ci + 1, end: close.line, endCol: close.col, params: params(m), decorators: [] });
  }
  return fns;
  function params(m) {
    const raw = m[2] || m[3] || m[4] || '';
    return splitTop(raw).map((p) => {
      const t = p.replace(/=.*$/, '').replace(/:[^,]*$/, '').trim();
      const w = t.split(/[\s*&]+/).filter(Boolean); return (w[w.length - 1] || '').replace(/[^\w]/g, '');
    }).filter((p) => p && !['self', 'this', 'mut'].includes(p));
  }
}
function splitTop(s) {
  const out = []; let d = 0; let cur = '';
  for (const ch of s) {
    if ('([{<'.includes(ch)) d++; else if (')]}>'.includes(ch)) d--;
    if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim());
}

// ------------------------------------------------------------------ block tree
const PY_LOOP = /^\s*(?:async\s+)?(for|while)\b(.*):\s*(.*)$/;
const ADJ = /^(?:adj|graph|g|edges|neighbors|neighbours|nbrs|children|tree|G|adjList|adjacency)\w*\s*[[(.]/;

function pyTree(lines, from, to, skip) {
  const nodes = []; let i = from;
  while (i <= to) {
    const s = lines[i];
    if (!s.trim() || skip.has(i)) { i++; continue; }
    const ind = indentOf(s);
    if (/^\s*(?:async\s+)?def\s/.test(s) || /^\s*class\s/.test(s)) { let j = i + 1; while (j <= to && (!lines[j].trim() || indentOf(lines[j]) > ind)) j++; i = j; continue; }
    const m = PY_LOOP.exec(s);
    if (m) {
      let j = i + 1; let end = i;
      while (j <= to) { if (lines[j].trim()) { if (indentOf(lines[j]) <= ind) break; end = j; } j++; }
      const children = m[3].trim() ? [{ kind: 'stmt', line: i, text: m[3] }] : [];
      nodes.push({ kind: 'loop', line: i, header: s.trim(), word: m[1], cond: m[2].trim(), children: children.concat(pyTree(lines, i + 1, end, skip)), bodyText: lines.slice(i + 1, end + 1).join('\n') });
      i = end + 1; continue;
    }
    nodes.push({ kind: 'stmt', line: i, text: s.trim() });
    i++;
  }
  return nodes;
}

const C_LOOP = /^\s*(?:\}\s*)?(?:else\s+)?(?:\w+\s*:\s*)?(for|while|foreach)\s*(\(|\s)/;
const GO_RUST_LOOP = /^\s*(?:\}\s*)?(?:'\w+\s*:\s*)?(for|while|loop)\b(.*)\{\s*$/;
const JS_ITER = /^(?:.*?)([\w.$\][)]+?)\.(forEach|map|filter|reduce|reduceRight|some|every|flatMap|find|findIndex)\s*\(\s*(?:async\s*)?(?:\(?[\w\s,{}[\]]*\)?\s*=>|function\s*\([^)]*\))\s*\{\s*$/;

function cTree(lines, from, to, lang) {
  const nodes = []; let i = from;
  while (i <= to) {
    const s = lines[i];
    if (!s.trim()) { i++; continue; }
    let m = C_LOOP.exec(s); let g = null; let it = null;
    if (!m && (lang === 'go' || lang === 'rust' || lang === 'kotlin')) g = GO_RUST_LOOP.exec(s);
    if (!m && !g) it = JS_ITER.exec(s);
    if (m || g || it) {
      let cond = ''; let rest = ''; let word = '';
      if (m) {
        word = m[1] === 'foreach' ? 'for' : m[1];
        const p = s.indexOf('(', s.indexOf(m[1]) + m[1].length);
        if (p >= 0 && /^\s*\(/.test(s.slice(s.indexOf(m[1]) + m[1].length))) { const q = matchParen(s, p); cond = s.slice(p + 1, q < 0 ? s.length : q); rest = q < 0 ? '' : s.slice(q + 1); }
        else { const b = s.lastIndexOf('{'); cond = s.slice(s.indexOf(m[1]) + m[1].length, b < 0 ? s.length : b).trim(); rest = b < 0 ? '' : s.slice(b); }
      } else if (g) { word = g[1] === 'loop' ? 'while' : g[1]; cond = g[1] === 'loop' ? 'true' : g[2].trim(); rest = '{'; }
      else { word = 'iter'; cond = it[1] + '.' + it[2]; rest = '{'; }
      const node = { kind: 'loop', line: i, header: s.trim(), word, cond, children: [] };
      const restTrim = rest.trim();
      let end = i;
      if (restTrim.startsWith('{')) {
        const close = closeBrace(lines, i, s.indexOf('{', s.length - rest.length));
        end = close.line;
        if (end === i) node.children = [{ kind: 'stmt', line: i, text: restTrim.slice(1, -1) }];
        else node.children = cTree(lines, i + 1, end - (lines[end].trim().startsWith('}') ? 1 : 0), lang).concat(end > i && !lines[end].trim().startsWith('}') ? [{ kind: 'stmt', line: end, text: lines[end].slice(0, close.col) }] : []);
      } else if (restTrim && restTrim !== ';') {
        node.children = [{ kind: 'stmt', line: i, text: restTrim }];
      } else if (!restTrim) {
        let j = i + 1; while (j <= to && !lines[j].trim()) j++;
        if (j <= to && /^\s*\{/.test(lines[j])) { const close = closeBrace(lines, j, lines[j].indexOf('{')); end = close.line; node.children = cTree(lines, j + 1, end - 1, lang); }
        else if (j <= to) { const sub = cTree(lines, j, nextStatementEnd(lines, j, to), lang); node.children = sub; end = Math.max(j, ...sub.map(lastLine)); }
      }
      node.bodyText = lines.slice(i + 1, end + 1).join('\n') + '\n' + node.children.filter((c) => c.kind === 'stmt').map((c) => c.text).join('\n');
      nodes.push(node); i = end + 1; continue;
    }
    if (/^\s*do\s*\{?\s*$/.test(s)) {
      const bl = s.includes('{') ? i : i + 1; const close = closeBrace(lines, bl, lines[bl].indexOf('{'));
      const wm = /while\s*\((.*)\)/.exec(lines[close.line].slice(close.col));
      nodes.push({ kind: 'loop', line: i, header: 'do … while (' + (wm ? wm[1] : '') + ')', word: 'while', cond: wm ? wm[1] : '', children: cTree(lines, bl + 1, close.line - 1, lang), bodyText: lines.slice(bl + 1, close.line).join('\n') });
      i = close.line + 1; continue;
    }
    nodes.push({ kind: 'stmt', line: i, text: s.trim() });
    i++;
  }
  return nodes;
}
function nextStatementEnd(lines, j, to) {
  if (C_LOOP.test(lines[j])) { // nested loop without braces: its own body decides
    const sub = cTree(lines, j, to, ''); return sub.length ? lastLine(sub[0]) : j;
  }
  let k = j; while (k < to && !/[;}]\s*$/.test(lines[k])) k++; return k;
}
function lastLine(n) { return n.kind === 'loop' && n.children.length ? Math.max(n.line, ...n.children.map(lastLine)) : n.line; }

// ------------------------------------------------------------------ sizes
/** Gives each distinct collection a size letter: the first is n, the next m, then k. */
function sizeRegistry(params) {
  // each collection parameter gets its own size (n, m, k); local collections derive from the input (n);
  // the second dimension of a grid is m
  const letters = ['n', 'm', 'k']; const own = new Map(); let next = 0;
  return {
    of(coll) {
      const key = String(coll).replace(/\s+/g, '').replace(/^(?:self|this)\./, '').replace(/\[(?:i|j|k|r|row|u|v|x|idx|node|0|1|-1)\]$/, '[0]');
      if (/\[0\]$/.test(key)) return 'm';
      const base = key.replace(/[.[(].*$/, '');
      if (!params.has(base)) return 'n';
      if (!own.has(base)) own.set(base, letters[Math.min(next++, 2)]);
      return own.get(base);
    }
  };
}

const UPPER_N = /^(?:MAX_?N|MAXN|MAX|MX|LIM|LIMIT|SZ|SIZE|N|NN)$/;
/**
 * The size an expression stands for, as a complexity: `n`, `len(arr)` → n; `int(n ** 0.5)` → √n; `10` → 1;
 * `i` (an enclosing loop variable) → that loop's size.
 */
function sizeOf(expr, ctx) {
  let e = String(expr || '').trim();
  while (e.startsWith('(') && matchParen(e, 0) === e.length - 1) e = e.slice(1, -1).trim();
  if (!e) return C.ONE();
  if (/\b(?:sqrt|isqrt)\s*\(|\*\*\s*0?\.5|\*\*\s*\(1\s*\/\s*2\)|\.sqrt\(\)/.test(e)) { const inner = sizeOf(e.replace(/.*?(?:sqrt|isqrt)\s*\(/, '').replace(/\*\*.*$/, '').replace(/\.sqrt\(\).*$/, ''), ctx); return pow(inner, 0.5); }
  if (/\blog2?\s*\(|bit_length|__lg|Integer\.numberOfLeadingZeros|bits\.Len/.test(e)) return C.LOG();
  // product of two sizes: n * m, rows * cols
  const prod = splitTopOp(e, '*');
  if (prod.length > 1) return prod.map((p) => sizeOf(p, ctx)).reduce((a, b) => C.mul(a, b));
  const pw = /^(.+?)\s*(?:\*\*|\^)\s*(\d)$/.exec(e);
  if (pw && !/^\d+$/.test(pw[1].trim())) return pow(sizeOf(pw[1], ctx), +pw[2]);
  let best = C.ONE();
  const atoms = atomsOf(e);
  for (const a of atoms) { const c = atomSize(a, ctx); if (C.rank(c) > C.rank(best)) best = c; }
  return best;
}
function pow(c, d) { return c.map((t) => C.T(Object.fromEntries(Object.entries(t.v).map(([k, v]) => [k, v * d])), t.l * d, t.x, t.f)); }
function splitTopOp(e, op) {
  const out = []; let d = 0; let cur = '';
  for (let i = 0; i < e.length; i++) {
    const ch = e[i];
    if ('([{'.includes(ch)) d++; else if (')]}'.includes(ch)) d--;
    if (ch === op && d === 0 && e[i + 1] !== op && e[i - 1] !== op) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}
function atomsOf(e) {
  const atoms = [];
  const re = /(?:len|size|length|count|std::size)\s*\(\s*([^()]+?(?:\([^()]*\))?(?:\[[^\]]*\])*)\s*\)|([\w.$]+(?:\[[^\]]*\])*)\s*\.\s*(?:size|length|len|Length|Count|count|size_)\s*(?:\(\s*\))?|(?:range|xrange)\s*\(|([A-Za-z_$][\w$]*)|(\d[\d_]*(?:\.\d+)?(?:e\d+)?)/g;
  let m;
  while ((m = re.exec(e))) {
    if (m[1]) atoms.push({ coll: m[1] }); else if (m[2]) atoms.push({ coll: m[2] }); else if (m[3]) atoms.push({ id: m[3] }); else if (m[4]) atoms.push({ num: +m[4].replace(/_/g, '') });
  }
  return atoms;
}
function atomSize(a, ctx) {
  if (a.num !== undefined) return a.num > 1000 ? C.N('n') : C.ONE();
  if (a.coll) return C.N(ctx.reg.of(a.coll));
  const id = a.id;
  if (['int', 'long', 'float', 'abs', 'min', 'max', 'True', 'False', 'None', 'true', 'false', 'null', 'nullptr', 'Math', 'math', 'std', 'begin', 'end', 'self', 'this', 'auto', 'let', 'const', 'var', 'mut', 'usize', 'i32', 'i64', 'u32', 'u64', 'Int', 'Long', 'it', 'as', 'in', 'of', 'size', 'len', 'length'].includes(id)) return C.ONE();
  if (ctx.loopVars.has(id)) return ctx.loopVars.get(id);
  if (ctx.consts && ctx.consts.has(id)) return ctx.consts.get(id);
  if (/^[nmkqvewlNMKQVEWL]$/.test(id)) return C.N(id.toLowerCase());
  if (UPPER_N.test(id)) return C.N('n');
  if (/^(?:rows?|R|height|h|H)$/.test(id)) return C.N('n');
  if (/^(?:cols?|columns|width|w|W)$/.test(id)) return C.N('m');
  if (/^(?:hi|high|right|r|end|last|j|i|lo|low|left|l|start|mid|idx|pos|cur|ptr|top)$/.test(id)) return C.N('n');
  if (/^[a-z][a-zA-Z0-9]{1,11}$/.test(id) && ctx.paramSet.has(id)) return C.N(ctx.collections.has(id) ? ctx.reg.of(id) : sizeName(id, ctx));
  if (/^[A-Z][A-Z0-9_]+$/.test(id)) return C.N('n');
  if (ctx.collections.has(id)) return C.N(ctx.reg.of(id));
  return C.ONE();
}
function sizeName(id, ctx) {
  if (/^(?:nums?|arr|array|a|b|s|t|text|word|str|string|list|lst|data|values|vals|items|xs|ys|points|intervals|prices|heights|matrix|grid|board|coins|stones|piles|tasks|people|queries)$/i.test(id)) return ctx.reg.of(id);
  return id.length > 10 ? id.slice(0, 10) : id;
}

// ------------------------------------------------------------------ loops
function loopFactor(node, ctx, lang) {
  const cond = node.cond; const body = node.bodyText || '';
  const why = (c, text, conf = 'high', extra) => Object.assign({ c, why: text, conf }, extra || {});
  if (node.word === 'iter') { const recv = cond.replace(/\.\w+$/, ''); return why(C.N(ctx.reg.of(recv)), `.${cond.split('.').pop()}() callback over ${recv}`); }
  if (node.word === 'for') {
    // Python, Rust, Kotlin, Go range, JS for-of/in, C++ range-for, Java enhanced for, C# foreach
    let m = /^(.*?)\s+(?:in|of)\s+(.+)$/.exec(cond) || (/^[^;]*:[^;:]*$/.test(cond) && !/::/.test(cond.replace(/:[^:]*$/, '')) ? /^(.*?):\s*(.+)$/.exec(cond) : null) || /^(.*?):=\s*range\s+(.+)$/.exec(cond);
    if (m && !cond.includes(';')) {
      const vars = m[1].replace(/\b(?:const|let|var|auto|int|long|final|val|char|String|&|mut|\(|\)|_)\b|[&()]/g, ' ').split(/[\s,]+/).filter(Boolean);
      const it = m[2].trim().replace(/\{\s*$/, '').trim();
      const r = iterSize(it, ctx, lang, vars);
      r.vars = vars;
      return r;
    }
    // C-style  for (init; cond; update)
    const parts = cond.split(';');
    if (parts.length >= 3) {
      const [init, test, update] = parts.map((p) => p.trim());
      const v = (/(\w+)\s*(?:=|:=)/.exec(init) || /([A-Za-z_]\w*)/.exec(test) || [])[1] || 'i';
      const growth = /(\w+)\s*(?:\*=|\/=|>>=|<<=)\s*\w+|(\w+)\s*=\s*\1\s*[*/]\s*\w+|(\w+)\s*\+=\s*\3\b/.exec(update);
      if (growth && !/(\w+)\s*\+=\s*1\b/.test(update)) return why(C.LOG(), `\`${v}\` is multiplied or divided each step → log n`, 'high', { vars: [v] });
      const step = /\+=\s*(\w+)|-=\s*(\w+)/.exec(update);
      if (step && ctx.loopVars.has(step[1] || step[2]) && !/^\d+$/.test(step[1] || step[2])) return why(C.LOG(), `step grows with the outer loop (harmonic sum n/1 + n/2 + … ) → log n amortised`, 'medium', { vars: [v], harmonic: true });
      if (new RegExp(`\\b${v}\\s*\\*\\s*${v}\\b`).test(test)) return why(C.N('n', 0.5), `runs while ${v}² ≤ n → √n`, 'high', { vars: [v] });
      const bound = boundOf(test, v, init);
      const size = sizeOf(bound, ctx);
      return why(size, `${v} goes up to ${bound.trim() || '?'} → ${label(size)}`, C.rank(size) ? 'high' : 'high', { vars: [v] });
    }
    if (lang === 'go') return whileFactor(cond || 'true', body, ctx);
  }
  return whileFactor(cond, body, ctx);
}
function boundOf(test, v, init) {
  const m = new RegExp(`\\b${v}\\b\\s*(<=|<|!=|>=|>)\\s*(.+)$`).exec(test) || new RegExp(`(.+?)\\s*(<=|<|!=|>=|>)\\s*\\b${v}\\b`).exec(test);
  if (!m) return test;
  if (m[1] === '>=' || m[1] === '>') { // counting down: size is the start value
    const s = new RegExp(`${v}\\s*=\\s*(.+)$`).exec(init); return s ? s[1] : m[2];
  }
  return new RegExp(`^\\s*${v}\\b`).test(test) ? m[2] : m[1];
}
function iterSize(it, ctx, lang, vars) {
  const r = (c, text, conf = 'high', extra) => Object.assign({ c, why: text, conf }, extra || {});
  const rng = /^(?:reversed\s*\(\s*)?range\s*\((.*)\)\s*\)?$/.exec(it);
  if (rng) {
    const args = splitTop(rng[1]);
    if (args.length === 3 && ctx.loopVars.has(args[2].trim())) return r(C.LOG(), `step ${args[2]} grows with the outer loop (harmonic) → log n amortised`, 'medium', { harmonic: true });
    const bound = args.length === 1 ? args[0] : args[1];
    const c = args.length === 3 && /^-/.test(args[2].trim()) ? sizeOf(args[0], ctx) : sizeOf(bound, ctx);
    if (args.length === 3 && /^\d+$/.test(args[2].trim()) && +args[2] > 1) return r(c, `range(${rng[1]}) with a constant step → ${label(c)}`);
    return r(c, `range(${rng[1]}) → ${label(c)}`);
  }
  const rs = /^\(?\s*(.+?)\s*\.\.=?\s*(.+?)\s*\)?(?:\.rev\(\))?(?:\.step_by\(\s*\d+\s*\))?$/.exec(it) || /^(.+?)\s+(?:until|downTo|\.\.)\s+(.+?)(?:\s+step\s+\d+)?$/.exec(it);
  if (rs && !/^\[/.test(it)) { const a = sizeOf(rs[1], ctx); const b = sizeOf(rs[2], ctx); const c = C.rank(a) > C.rank(b) ? a : b; return r(c, `${it} → ${label(c)}`); }
  if (/^\w+\s*\.\s*indices$/.test(it)) return r(C.N(ctx.reg.of(it.split('.')[0])), `${it} → n`);
  const target = it.replace(/^(?:enumerate|sorted|reversed|list|set|tuple|zip|iter|Object\.(?:keys|values|entries)|std::views::\w+)\s*\(/, '').replace(/\)\s*$/, '')
    .replace(/\.(?:items|keys|values|iter|iter_mut|into_iter|chars|bytes|entrySet|keySet|values|enumerate|lines|split\w*|windows\(\d+\)|indices)\s*\([^)]*\)/g, '').replace(/^&(?:mut\s+)?/, '').trim();
  const first = splitTop(target)[0] || target;
  if (ADJ.test(first) || /\b(?:adj|graph|neighbors|neighbours|nbrs|edges)\b\s*[[(.]/.test(first) || /\.get\s*\(\s*\w+\s*(?:,|\))/.test(first) && /adj|graph|g\b/.test(first))
    return r(C.N('e'), `neighbours of a node (over the whole run: every edge once) → e`, 'medium', { adj: true });
  if (/^\d+$/.test(first)) return r(C.ONE(), 'fixed count');
  if (/^\[[^\]]*\]$|^\(\s*[^()]*\)$|^\{[^}]*\}$/.test(first) && !/for\b/.test(first)) return r(C.ONE(), 'fixed list of values (for example the 4 directions)');
  if (/^(?:dirs|directions|DIRS|DIRECTIONS|moves|deltas|d4|d8|dx|dy|delta)\b/.test(first)) return r(C.ONE(), 'fixed list of directions');
  if (/^['"`]/.test(first) || /^string\.ascii|^ascii_|^'abcdefghijklmnopqrstuvwxyz'/.test(first)) return r(C.ONE(), 'fixed alphabet');
  const cost = /^sorted\s*\(/.test(it) ? C.NLOGN(ctx.reg.of(first)) : null;
  const c = C.N(ctx.reg.of(first.replace(/\[[^\]]*:[^\]]*\]$/, '')));
  return r(c, `each item of ${first} → ${label(c)}`, 'high', cost ? { headerCost: cost, headerWhy: `sorted(${first}) → ${C.format(cost)}` } : null);
}
function whileFactor(cond, body, ctx) {
  const r = (c, text, conf = 'high', extra) => Object.assign({ c, why: text, conf }, extra || {});
  const c = cond.replace(/^\(|\)$/g, '').trim();
  if (/\bmid\b|\(\s*\w+\s*\+\s*\w+\s*\)\s*(?:\/\/|\/|>>)\s*(?:2|1)\b|\w+\s*\+\s*\(\s*\w+\s*-\s*\w+\s*\)\s*(?:\/|>>|\/\/)/.test(body) && /\b(?:lo|hi|low|high|left|right|l|r|start|end|first|last|b|e)\b/.test(c)) return r(C.LOG(), 'binary search: the range halves every step → log n');
  const vm = /([A-Za-z_]\w*)/.exec(c); const v = vm ? vm[1] : '';
  if (v && new RegExp(`\\b${v}\\s*\\*\\s*${v}\\b\\s*(?:<=|<)`).test(c)) return r(C.N('n', 0.5), `runs while ${v}² ≤ n → √n`);
  if (v && new RegExp(`\\b${v}\\s*(?://=|/=|>>=|\\*=|<<=)|\\b${v}\\s*=\\s*${v}\\s*(?://|/|>>|\\*|<<)\\s*\\w+|\\b${v}\\s*&=\\s*${v}\\s*-\\s*1|\\b${v}\\s*[-+]=\\s*${v}\\s*&\\s*[-(~]|\\b${v}\\s*=\\s*${v}\\s*&\\s*\\(?\\s*${v}\\s*-\\s*1`).test(body)) return r(C.LOG(), `\`${v}\` is halved (or multiplied) each step → log n`);
  if (/^(?:q|queue|dq|deque|stack|st|stk|heap|pq|pqueue|frontier|todo|bfs|que|open|minHeap|maxHeap)\b|^!?\s*(?:q|queue|dq|deque|stack|st|stk|heap|pq|que|frontier)\s*\.\s*(?:empty|isEmpty|is_empty|length|size|len)|^len\s*\(\s*(?:q|queue|dq|deque|stack|st|stk|heap|pq|frontier)\s*\)|\.(?:isEmpty|empty|is_empty)\s*\(\s*\)|^(?:Some|let\s+Some)\(.*\)\s*=\s*\w+\.pop/.test(c))
    return r(C.N(ctx.hasAdj ? 'v' : 'n'), ctx.hasAdj ? 'queue/stack loop: every node is processed once → v' : 'runs until the queue/stack is empty (each item pushed once) → n', 'medium', { queue: true });
  if (/^(?:true|True|1|)$/.test(c)) return r(C.N('n'), 'loop with no condition: assumed to run about n times', 'low');
  const two = /^(\w+)\s*<=?\s*(\w+)$/.exec(c);
  if (two && new RegExp(`\\b${two[1]}\\s*(?:\\+=\\s*1|\\+\\+)|\\+\\+\\s*${two[1]}`).test(body) && new RegExp(`\\b${two[2]}\\s*(?:-=\\s*1|--)|--\\s*${two[2]}`).test(body)) return r(C.N('n'), 'two pointers moving towards each other → n');
  const lt = /^(\w+)\s*(<=|<|!=|>=|>)\s*(.+)$/.exec(c);
  if (lt) { const s = sizeOf(lt[3], ctx); if (C.rank(s)) return r(s, `${lt[1]} moves towards ${lt[3].trim()} → ${label(s)}`, 'medium'); }
  if (v && new RegExp(`\\b${v}\\s*(?:-=|--)|--\\s*${v}`).test(body)) return r(sizeOf(v, ctx).length && C.rank(sizeOf(v, ctx)) ? sizeOf(v, ctx) : C.N('n'), `\`${v}\` counts down → n`, 'medium');
  return r(C.N('n'), `while ${c}: assumed to run about n times`, 'low');
}
const label = (c) => C.format(c).slice(2, -1);

// ------------------------------------------------------------------ statements
/** Cost of the library calls on one line. */
function stmtCost(text, ctx, lang) {
  const out = []; const t = text;
  const add = (c, what, hint) => out.push({ c, what, hint });
  const recv = (re) => { const m = re.exec(t); return m ? m[1] : ''; };
  const sz = (name) => C.N(name ? ctx.reg.of(name) : 'n');
  const py = family(lang) === 'py';
  // comprehensions and generator expressions: one factor per `for … in …`
  if (py) {
    const fors = [...t.matchAll(/\bfor\s+[\w,\s()]+?\s+in\s+([^\]\)]+?)(?=\s+(?:for|if)\b|\s*[\])}]|$)/g)];
    if (fors.length && !/^\s*for\b/.test(t)) {
      let c = C.ONE(); for (const f of fors) c = C.mul(c, iterSize(f[1].trim(), ctx, lang, []).c);
      if (C.rank(c)) add(c, `comprehension over ${fors.map((f) => f[1].trim()).join(' × ')}`);
    }
  }
  const sortRe = py ? /\bsorted\s*\(\s*([\w.]+)|([\w.]+)\.sort\s*\(/ : /\b(?:std::)?(?:sort|stable_sort)\s*\(\s*([\w.]+)|Arrays\.sort\s*\(\s*([\w.]+)|Collections\.sort\s*\(\s*([\w.]+)|([\w.]+)\.(?:sort|sort_by|sort_unstable|sort_by_key|sortWith|sortBy|sorted)\s*[({]|sort\.(?:Slice|Ints|Strings|Sort)\s*\(\s*([\w.]+)|slices\.Sort\s*\(\s*([\w.]+)/;
  const sm = sortRe.exec(t);
  if (sm) { const name = (sm.slice(1).find(Boolean) || '').replace(/\.(?:begin|end)\(\)/, ''); add(C.NLOGN(ctx.reg.of(name || 'n')), `sort ${name} → n log n`, ctx.depth ? { text: 'Sorting inside a loop: sort once before the loop, or keep the data in a heap or sorted structure.' } : null); }
  if (/\bheapq\.(?:heappush|heappop|heappushpop|heapreplace)|\bheap(?:push|pop)\s*\(|\bheap\.(?:Push|Pop)\s*\(|\b(?:pq|heap|minHeap|maxHeap|pque|q)\.(?:push|pop|offer|poll|add|remove|top)\s*\(|\.(?:pollFirst|pollLast|ceiling|floor|higher|lower|headMap|tailMap|firstKey|lastKey)\s*\(|\b(?:bisect(?:_left|_right)?|bisect\.bisect\w*|lower_bound|upper_bound|binary_search|equal_range|Collections\.binarySearch|Arrays\.binarySearch|binarySearch|partition_point)\s*\(/.test(t) && !/\binsort/.test(t))
    add(C.LOG(), 'heap / binary search / balanced tree operation → log n');
  if (ctx.trees.size && new RegExp(`\\b(?:${[...ctx.trees].join('|')})\\s*\\.\\s*(?:insert|erase|find|count|lower_bound|upper_bound|put|get|remove|containsKey|contains|add|emplace)\\s*\\(`).test(t)) add(C.LOG(), 'ordered set/map operation → log n');
  if (/\bheapify\s*\(|\bheap\.Init\s*\(/.test(t)) add(sz(recv(/heapify\s*\(\s*(\w+)/)), 'heapify → n');
  const linear = [];
  if (py) {
    if (/\.(?:index|count|remove)\s*\(/.test(t) && !/\b(?:str|s|text|word|line)\.count/.test(t)) linear.push(['list search (.index / .count / .remove) → n', 'Searching a list scans it: keep a dict of positions or a Counter instead.']);
    if (/\.pop\s*\(\s*0\s*\)|\.insert\s*\(\s*0\s*,|\bdel\s+\w+\[\s*0\s*\]/.test(t)) linear.push(['removing or inserting at the front of a list shifts every item → n', 'Use collections.deque: popleft() and appendleft() are O(1).']);
    if (/\b(?:sum|max|min|any|all|list|tuple|set|dict|Counter|frozenset|deepcopy|copy\.copy)\s*\(\s*[\w.]+(?:\[[^\]]*\])?\s*\)/.test(t) && !/\b(?:max|min)\s*\([^()]*,/.test(t)) linear.push(['builtin over a whole collection (sum / max / min / list / set …) → n', 'Recomputing over the whole list each time: keep a running total or use prefix sums.']);
    if (/\w\[\s*[\w+\-]*\s*:\s*[\w+\-]*\s*\]/.test(t)) linear.push(['slice copies the list → n', 'Slicing copies: pass start/end indices instead of slices.']);
    if (/['"]{2}\.join\s*\(|\.join\s*\(|\.copy\s*\(\s*\)|\.extend\s*\(|\.reverse\s*\(\s*\)|\[::\s*-1\s*\]/.test(t)) linear.push(['join / copy / extend / reverse → n']);
    const inm = /\bif\b.*\b(?:not\s+)?in\s+([A-Za-z_]\w*)\s*:?/.exec(t) || /\b(?:not\s+)?in\s+([A-Za-z_]\w*)\s*(?:and|or|\)|$)/.exec(t);
    if (inm && ctx.lists.has(inm[1]) && !/\bfor\b/.test(t)) linear.push([`\`in ${inm[1]}\` scans a list → n`, `Membership in a list is O(n): make ${inm[1]} a set for O(1) lookups.`]);
    if (/\[\s*[^\]]*\]\s*\*\s*\(?\s*[\w.()+\-]+/.test(t) && !/\]\s*\*\s*\d+\b/.test(t.replace(/\]\s*\*\s*\(?\s*\d+\s*\)?\s*$/, ''))) linear.push(['builds a list of size n → n']);
  } else {
    if (/\.(?:indexOf|lastIndexOf|includes|slice|splice|concat|join|reverse|fill|toArray|toCharArray|substring|substr|clone|copyOf|copyOfRange|repeat|split|trim)\s*\(|\.shift\s*\(\s*\)|\.unshift\s*\(|\.\.\.\w+|Array\.from\s*\(|\bnew\s+(?:Set|Map|ArrayList|HashSet|HashMap|LinkedList|ArrayDeque|TreeSet|PriorityQueue)\s*(?:<[^>]*>)?\s*\(\s*[A-Za-z_]\w*\s*\)|Object\.(?:keys|values|entries)\s*\(|JSON\.(?:stringify|parse)\s*\(|\b(?:std::)?(?:reverse|fill|accumulate|count|find|min_element|max_element|memset|memcpy|copy|unique|iota|next_permutation|prev_permutation|rotate|count_if|find_if|all_of|any_of|none_of|partial_sum|max|min)\s*\(\s*[\w.]+\.begin\(\)|\bmemset\s*\(|\bmemcpy\s*\(|Arrays\.(?:fill|copyOf|stream|asList|equals|toString)\s*\(|System\.arraycopy|String\.(?:join|valueOf)\s*\(|strings\.(?:Contains|Index|Join|Split|Repeat|Count)|bytes\.(?:Contains|Index)|\bcopy\s*\(\s*\w+\s*,|\.iter\(\)\s*\.\s*(?:sum|max|min|count|collect|position|any|all|fold|rev)|\.to_vec\(\)|\.to_string\(\)|\.contains\s*\(/.test(t))
      if (!(ctx.hashes.size && new RegExp(`\\b(?:${[...ctx.hashes].join('|')})\\s*\\.\\s*(?:contains|includes|has|find|count)\\s*\\(`).test(t)) && !/\b(?:Math\.)?(?:max|min)\s*\([^,()]+,[^()]+\)/.test(t)) {
        const front = /\.shift\s*\(\s*\)|\.unshift\s*\(|\.erase\s*\(\s*\w+\.begin\(\)\s*\)|\.insert\s*\(\s*\w+\.begin\(\)|\.remove\s*\(\s*0\s*\)|\.add\s*\(\s*0\s*,/.test(t);
        const search = /\.(?:indexOf|lastIndexOf|includes|contains)\s*\(|\b(?:std::)?(?:find|count)\s*\(/.test(t);
        linear.push([front ? 'shifting the front of an array moves every item → n' : search ? 'linear search → n' : 'copies or scans a whole collection → n',
          front ? 'Use a deque (ArrayDeque, collections.deque, std::deque) or a moving start index.' : search ? 'A hash set (HashSet, Set, unordered_set) answers membership in O(1).' : null]);
      }
    if (/\.(?:erase|insert)\s*\(\s*\w+\.begin\(\)/.test(t) && !linear.length) linear.push(['erase/insert at the front of a vector → n', 'Use a deque, or erase from the back.']);
  }
  for (const [what, hint] of linear) add(sz(firstColl(t)), what, ctx.depth && hint ? { text: hint } : null);
  // calls to other functions in the same file
  for (const [name, fn] of ctx.calls) {
    if (name === ctx.self) continue;
    const re = new RegExp(`(?:^|[^.\\w])(?:self\\.|this\\.)?${name}\\s*\\(`);
    if (re.test(t) && fn.time) add(fn.time, `calls ${name}() → ${C.format(fn.time)}`);
  }
  return out;
}
function firstColl(t) {
  const m = /([A-Za-z_]\w*)\s*\.\s*\w+\s*\(|\(\s*([A-Za-z_]\w*)/.exec(t);
  return m ? (m[1] || m[2]) : '';
}

// ------------------------------------------------------------------ analysis of one function
function analyseFunction(fn, lines, raw, lang, all) {
  const py = family(lang) === 'py';
  const bodyLines = [];
  for (let i = fn.bodyStart; i <= fn.end; i++) bodyLines.push(lines[i]);
  const bodyText = bodyLines.join('\n');
  const ctx = {
    nest: 0, reg: sizeRegistry(new Set(fn.params.filter((p) => isCollectionParam(p)))), loopVars: new Map(), consts: new Map(), self: fn.name, calls: all, depth: 0,
    paramSet: new Set(fn.params), collections: new Set(), lists: new Set(), hashes: new Set(), trees: new Set(),
    hasAdj: /\b(?:adj|graph|neighbors|neighbours|nbrs|edges|G)\w*\s*\[|\.get\s*\(\s*\w+\s*,\s*\[\]\s*\)/.test(bodyText) || /\bfor\b[^\n]*\b(?:adj|graph|g|G)\s*\[/.test(bodyText)
  };
  // what kind of collection each name is (helps tell list membership from set membership)
  for (const s of bodyLines) {
    let m;
    const listRe = /\b(\w+)\s*(?::\s*list[^=]*)?=\s*(?:\[|list\s*\(|\w+\[:\]|sorted\s*\()|\b(?:vector|ArrayList|List|LinkedList|Vec|Array|ArrayDeque|deque)\s*(?:<[^>]*>)?\s+(\w+)|\b(?:let|const|var)\s+(\w+)\s*=\s*(?:\[|new\s+Array|Array\()/g;
    while ((m = listRe.exec(s))) { const n = m[1] || m[2] || m[3]; ctx.lists.add(n); ctx.collections.add(n); }
    const hashRe = /\b(\w+)\s*=\s*(?:set\s*\(|\{|dict\s*\(|defaultdict|Counter|collections\.)|\b(?:unordered_set|unordered_map|HashSet|HashMap|Set|Map|map\[|HashSet<|dict)\s*(?:<[^>]*>)?\s+(\w+)|\b(?:let|const|var)\s+(\w+)\s*=\s*new\s+(?:Set|Map)|\b(\w+)\s*:?=\s*(?:make\s*\(\s*map|map\[)/g;
    while ((m = hashRe.exec(s))) { const n = m[1] || m[2] || m[3] || m[4]; ctx.hashes.add(n); ctx.lists.delete(n); }
    const treeRe = /\b(?:std::)?(?:set|map|multiset|multimap|TreeSet|TreeMap|BTreeMap|BTreeSet|SortedList|SortedDict|SortedSet)\s*(?:<[^>]*>)?\s+(\w+)|\b(\w+)\s*=\s*(?:SortedList|SortedDict|SortedSet)\s*\(/g;
    while ((m = treeRe.exec(s))) ctx.trees.add(m[1] || m[2]);
  }
  for (const p of fn.params) if (/^(?:nums?|arr|array|a|b|s|t|text|word|str|string|list|lst|data|values|vals|items|xs|points|intervals|prices|heights|matrix|grid|board|coins|stones|piles|tasks|people|queries|edges|words|strs)$/i.test(p)) ctx.collections.add(p);
  for (const p of fn.params) if (/^(?:nums?|arr|array|list|lst|points|intervals|prices|heights|coins|words|strs|stones|piles|tasks|queries)$/i.test(p) && py) ctx.lists.add(p);
  const reasons = []; const hints = []; const leaves = [];
  let confidence = 'high';
  const lower = (conf) => { const order = { high: 0, medium: 1, low: 2 }; if (order[conf] > order[confidence]) confidence = conf; };

  const tree = fn.inline !== undefined ? [{ kind: 'stmt', line: fn.line, text: fn.inline }]
    : py ? pyTree(lines, fn.bodyStart, fn.end, new Set())
      : cTree(lines.map((l, i) => (i === fn.bodyStart ? ' '.repeat(fn.bodyCol || 0) + l.slice(fn.bodyCol || 0) : i === fn.end && fn.endCol !== undefined ? l.slice(0, fn.endCol) : l)), fn.bodyStart, fn.end, lang);

  // recursion
  const selfCall = new RegExp(`(?:^|[^.\\w])(?:self\\.|this\\.|Self::)?${fn.name}\\s*\\(`, 'g');
  const callLines = [];
  for (let i = fn.bodyStart; i <= fn.end; i++) {
    if (i === fn.line && !fn.inline) continue;
    const s = i === fn.line && fn.inline !== undefined ? fn.inline : lines[i];
    const n = (s.match(selfCall) || []).length;
    if (n) callLines.push({ line: i, n, text: s.trim() });
  }
  const recursive = callLines.length > 0;
  let callsInLoop = false;

  function cost(nodes, enclosing) {
    let total = C.ONE().slice(0, 0);
    for (const node of nodes) {
      if (node.kind === 'stmt') {
        const items = stmtCost(node.text, Object.assign(ctx, { depth: ctx.nest }), lang);
        let c = C.ONE();
        for (const it of items) {
          c = C.add(c, it.c);
          reasons.push({ line: node.line, text: it.what, c: C.format(it.c) });
          if (it.hint) hints.push({ line: node.line, text: it.hint.text });
        }
        if (recursive && callLines.some((cl) => cl.line === node.line) && ctx.nest) callsInLoop = true;
        trackGrowth(node, enclosing);
        leaves.push({ line: node.line, c: C.mul(enclosing, c) });
        total = C.add(total, c);
        continue;
      }
      const f = loopFactor(node, ctx, lang);
      lower(f.conf);
      reasons.push({ line: node.line, text: `${node.header.length > 80 ? node.header.slice(0, 77) + '…' : node.header} → × ${label(f.c)}`, why: f.why, c: label(f.c), loop: true, total: C.format(C.mul(enclosing, f.c)) });
      const saved = new Map(ctx.loopVars); ctx.nest++;
      for (const v of f.vars || []) ctx.loopVars.set(v, f.adj ? C.N('v') : f.c);
      let inner;
      const amort = node.children.filter((ch) => ch.kind === 'loop' && ch.word === 'while' && amortised(ch, node, f));
      if (amort.length) {
        // amortised: the inner loop's pointer (or stack) only moves forward, so over the whole outer loop it runs ~n times in total
        const others = node.children.filter((ch) => !amort.includes(ch));
        inner = C.mul(f.c, cost(others, C.mul(enclosing, f.c)));
        for (const a of amort) {
          reasons.push({ line: a.line, text: `${a.header.slice(0, 80)} → + ${label(f.c)} in total (amortised: ${a.amortWhy})`, c: label(f.c), loop: true });
          inner = C.add(inner, C.mul(f.c, cost(a.children, C.mul(enclosing, f.c))));
        }
      } else if (node.children.some((ch) => ch.kind === 'loop' && loopIsAdj(ch))) {
        // amortised: the neighbour loops run e times in total, not e times per iteration
        const adjLoops = node.children.filter((ch) => ch.kind === 'loop' && loopIsAdj(ch));
        const others = node.children.filter((ch) => !adjLoops.includes(ch));
        const own = cost(others, C.mul(enclosing, f.c));
        let adjCost = [];
        for (const a of adjLoops) {
          const af = loopFactor(a, ctx, lang);
          reasons.push({ line: a.line, text: `${a.header.slice(0, 80)} → + e in total`, why: af.why, c: 'e', loop: true });
          for (const v of af.vars || []) ctx.loopVars.set(v, C.N('v'));
          adjCost = C.add(adjCost, C.mul(C.N('e'), cost(a.children, C.mul(enclosing, C.N('e')))));
        }
        inner = C.add(C.mul(f.c, own), adjCost);
        lower('medium');
      } else {
        inner = C.mul(f.c, cost(node.children, C.mul(enclosing, f.c)));
      }
      if (f.headerCost) { inner = C.add(inner, f.headerCost); reasons.push({ line: node.line, text: f.headerWhy, c: C.format(f.headerCost) }); }
      if (!node.children.length) leaves.push({ line: node.line, c: C.mul(enclosing, f.c) });
      ctx.loopVars = saved; ctx.nest--;
      total = C.add(total, inner);
    }
    return total.length ? total : C.ONE();
  }
  function amortised(ch, parent, pf) {
    const cf = whileFactor(ch.cond, ch.bodyText || '', ctx);
    if (C.rank(cf.c) && C.rank(cf.c) < 100) return false; // halving loops really multiply
    const body = ch.bodyText || ''; const outer = (parent.bodyText || '').replace(body, '');
    const pop = /(\w+)\s*\.\s*(?:pop|popleft|pop_back|pop_front|popBack|popFront|removeLast|removeFirst|pollLast|pollFirst|poll)\s*\(/.exec(body);
    if (pop && new RegExp(`\\b${pop[1]}\\b`).test(ch.cond) && new RegExp(`\\b${pop[1]}\\s*\\.\\s*(?:append|push|push_back|add|addLast|offer|emplace_back)\\s*\\(`).test(outer)) { ch.amortWhy = `each item is pushed onto ${pop[1]} once, so it can be popped only once`; return true; }
    const incs = [...body.matchAll(/\b([A-Za-z_]\w*)\s*(?:\+=\s*1\b|-=\s*1\b|\+\+|--)|(?:\+\+|--)\s*([A-Za-z_]\w*)/g)].map((m) => m[1] || m[2]);
    for (const v of incs) {
      if ((pf.vars || []).includes(v)) continue;
      if (new RegExp(`\\b${v}\\s*=(?!=)`).test(parent.bodyText || '')) continue;
      ch.amortWhy = `\`${v}\` only moves forward and is never reset`; return true;
    }
    return false;
  }
  function loopIsAdj(node) { if (node.word !== 'for') return false; const f = loopFactor(node, ctx, lang); return !!f.adj; }

  // space: allocations and growth
  const space = [];
  function trackGrowth(node, enclosing) {
    const t = node.text;
    const alloc = allocSize(t, ctx, lang);
    if (alloc) { space.push(C.mul(enclosing.length ? C.ONE() : C.ONE(), alloc.c)); reasons.push({ line: node.line, text: alloc.what, c: C.format(alloc.c), space: true }); }
    const hashSet = ctx.hashes.size ? new RegExp(`\\b(?:${[...ctx.hashes].join('|')})\\s*\\[[^\\]]+\\]\\s*(?:=|\\+=)(?!=)`) : null;
    if (C.rank(enclosing) && (/\.(?:append|push_back|emplace_back|push|add|put|insert|appendleft|setdefault|offer|addLast|addFirst|enqueue)\s*\(|\bappend\s*\(\s*\w+\s*,/.test(t) || (hashSet && hashSet.test(t)))) {
      const enc = enclosing.filter(Boolean);
      space.push(enc);
      reasons.push({ line: node.line, text: `grows a collection inside the loop → ${C.format(enc)} space`, c: C.format(enc), space: true });
    }
  }

  let time; let depth = C.ONE(); let model = '';
  const local = cost(tree, C.ONE());
  if (!recursive) time = local;
  else {
    const r = recursionModel(fn, callLines, ctx, lines, bodyText, local, callsInLoop, py, lang);
    time = r.time; depth = r.depth; model = r.model; lower(r.conf);
    reasons.unshift({ line: callLines[0].line, text: r.model, c: C.format(r.time), recursion: true });
    if (r.hint) hints.push({ line: fn.line, text: r.hint });
  }
  let spaceC = space.reduce((a, b) => C.add(a, b), C.ONE());
  if (recursive) { spaceC = C.add(spaceC, depth); reasons.push({ line: fn.line, text: `recursion depth → ${C.format(depth)} stack space`, c: C.format(depth), space: true }); }

  // hints that need the whole picture
  const T2 = C.worst(time);
  const deg = Object.values(T2.v).reduce((a, d) => a + d, 0);
  if (!recursive && deg >= 2 && /(\w+)\s*\[\s*i\s*\]\s*\+\s*\1\s*\[\s*j\s*\]\s*(?:==|===)|nums\[i\]\s*\+\s*nums\[j\]/.test(bodyText)) hints.push({ line: fn.line, text: 'Checking every pair for a sum: a hash map of seen values (or sorting + two pointers) does it in O(n) / O(n log n).' });
  if (py && /(\w+)\s*\+=\s*(?:str\(|["'])/.test(bodyText) && C.rank(local) >= 100) hints.push({ line: fn.line, text: 'Building a string with += in a loop can be quadratic: collect parts in a list and "".join() them once.' });
  if (py && recursive && /\bdepth\b|10\s*\*\*\s*[5-9]|\b\d{5,}\b/.test(raw.join('\n')) && C.rank(depth) >= 100) hints.push({ line: fn.line, text: 'Python recursion stops at about 1000 levels by default: raise sys.setrecursionlimit or rewrite it with an explicit stack.' });

  // hot lines: the leaves whose cost reaches the dominant term
  const dom = C.worst(C.simplify(time));
  const hot = [...new Set(leaves.filter((l) => C.same(C.worst(C.simplify(l.c)), dom) && C.score(dom) > 0).map((l) => l.line))].sort((a, b) => a - b);

  return {
    name: fn.name, line: fn.line, end: fn.end, params: fn.params,
    time: C.simplify(time), space: C.simplify(spaceC), timeText: C.format(time), spaceText: C.format(spaceC),
    category: C.category(time), status: C.CATEGORY_STATUS[C.category(time)], rank: C.rank(time),
    confidence, recursive, model,
    reasons: dedupe(reasons).sort((a, b) => a.line - b.line), hints: dedupe(hints), hot
  };
}
function isCollectionParam(p) {
  return /^(?:nums?\d?|arr\d?|array|a|b|s|t|s1|s2|text\d?|word\d?|str\d?|string|list\d?|lst|data|values|vals|items|xs|ys|points|intervals|prices|heights|matrix|grid|board|coins|stones|piles|tasks|people|queries|words|strs|v|vec|edges|A|B|S|T|nums1|nums2|text1|text2|word1|word2)$/.test(p);
}
function dedupe(list) { const seen = new Set(); return list.filter((x) => { const k = x.line + '|' + x.text; if (seen.has(k)) return false; seen.add(k); return true; }); }

function allocSize(t, ctx, lang) {
  let m;
  if ((m = /\[\s*\[[^\]]*\]\s*\*\s*(.+?)\s+for\s+[\w,\s]+?\s+in\s+(.+?)\s*\]\s*(?:$|[;#,)])/.exec(t))) return { c: C.mul(sizeOf(m[1], ctx), iterSize(m[2].trim(), ctx, 'python', []).c), what: '2-D table → rows × columns space' };
  if ((m = /\[\s*[^\]\[]*\]\s*\*\s*\(?\s*([\w.()+\- ]+?)\s*\)?\s*(?:$|[,)#;])/.exec(t)) && !/^\d+$/.test(m[1].trim())) { const c = sizeOf(m[1], ctx); if (C.rank(c)) return { c, what: `list of size ${m[1].trim()} → ${label(c)} space` }; }
  if ((m = /new\s+\w+(?:<[^>]*>)?\s*\[/.exec(t))) {
    const dims = []; let p = m.index + m[0].length - 1;
    while (p >= 0 && t[p] === '[') { const q = matchParen(t, p); if (q < 0) break; dims.push(t.slice(p + 1, q)); p = q + 1; while (t[p] === ' ') p++; }
    const c = dims.filter((d) => d.trim()).map((d) => sizeOf(d, ctx)).reduce((a, b) => C.mul(a, b), C.ONE());
    if (C.rank(c)) return { c, what: `${dims.length > 1 ? dims.length + '-D array' : 'array of size ' + dims[0].trim()} → ${label(c)} space` };
  }
  if ((m = /vector\s*<\s*vector\s*<[^>]*>\s*>\s*\w+\s*\(\s*([^,()]+)\s*,\s*vector\s*<[^>]*>\s*\(\s*([^,()]+)/.exec(t))) return { c: C.mul(sizeOf(m[1], ctx), sizeOf(m[2], ctx)), what: '2-D vector → rows × columns space' };
  if ((m = /vector\s*<[^>]*>\s*\w+\s*\(\s*([^,()]+)/.exec(t))) { const c = sizeOf(m[1], ctx); if (C.rank(c)) return { c, what: `vector of size ${m[1].trim()} → ${label(c)} space` }; }
  if ((m = /(?:new\s+Array|Array)\s*\(\s*([^)]+)\)|Array\.from\s*\(\s*\{\s*length\s*:\s*([^}]+)\}|make\s*\(\s*\[\][\w\[\]]+\s*,\s*([^,)]+)|vec!\s*\[[^;\]]*;\s*([^\]]+)\]|(?:Int|Long|Boolean|Double|Char)Array\s*\(\s*([^)]+)\)/.exec(t))) {
    const c = sizeOf(m.slice(1).find(Boolean), ctx); if (C.rank(c)) return { c, what: `array of size ${m.slice(1).find(Boolean).trim()} → ${label(c)} space` };
  }
  if (/\b(?:sorted|list|set|dict)\s*\(\s*\w+\s*\)|\w\[\s*:\s*\]|\.copy\s*\(\s*\)|\.slice\s*\(\s*\)|\[\.\.\.\w+\]|\.clone\(\)|\.to_vec\(\)/.test(t)) return { c: C.N(ctx.reg.of(firstColl(t) || 'n')), what: 'copy of a collection → n space' };
  return null;
}

function recursionModel(fn, callLines, ctx, lines, body, local, inLoop, py, lang) {
  const memo = fn.decorators.some((d) => /lru_cache|cache\b|memoize|functools\.cache/.test(d))
    || /\b(?:memo|dp|cache|seen|computed|visited_states|mem)\s*(?:\[|\.get\s*\(|\.has\s*\(|\.containsKey\s*\(|\.count\s*\(|\.find\s*\(|\.contains\s*\(|\.contains_key\s*\()/.test(body) && /\breturn\s+(?:memo|dp|cache|mem)\b|\b(?:in|not in)\s+(?:memo|dp|cache|mem)\b|(?:memo|dp|cache|mem)\s*\[[^\]]*\]\s*(?:!=|>=|!==)\s*-?\s*1|\b(?:memo|dp|cache|mem)\s*\.\s*(?:has|containsKey|count|find|contains|contains_key|get)\s*\(/.test(body);
  const visited = /\b(?:visited|vis|seen|used|marked|color|colour)\b/.test(body);
  const adjCall = callLines.some((cl) => { for (let l = cl.line; l >= Math.max(fn.line, cl.line - 4); l--) if (/\bfor\b[^\n]*\b(?:adj|graph|g|G|neighbors|neighbours|nbrs|children|tree|edges)\w*\s*[[(.]/.test(lines[l])) return true; return false; });
  const args = callLines.map((cl) => { const m = new RegExp(`${fn.name}\\s*\\(`).exec(cl.text); if (!m) return ''; const p = cl.text.indexOf('(', m.index); const q = matchParen(cl.text, p); return cl.text.slice(p + 1, q < 0 ? undefined : q); });
  const halving = args.some((a) => /\bmid\b|\/\/\s*2|\/\s*2|>>\s*1|\bhalf\b|:\s*(?:mid|len\s*\([^)]*\)\s*\/\/\s*2)|n\s*\/\s*2/.test(a));
  const decrement = args.some((a) => /[-+]\s*\d+\b|\[\s*1\s*:\s*\]|\.slice\s*\(\s*1\s*\)|\.subList\s*\(\s*1|\bi\s*\+\s*1|\bstart\b|\bidx\b|\bpos\b/.test(a));
  const perLineMax = Math.max(...callLines.map((c) => c.n));
  const allReturn = callLines.every((c) => /^\s*(?:return\b|\w+\s*=\s*\w*\s*\?)|^\s*(?:else\s*)?(?:if|elif|else)\b.*(?:return)/.test(c.text) || /\breturn\b/.test(c.text));
  let a = callLines.length === 1 ? callLines[0].n : allReturn ? perLineMax : callLines.reduce((s, c) => s + c.n, 0);
  const localWork = local;
  const ldeg = Object.values(C.worst(localWork).v).reduce((s, d) => s + d, 0);
  const pathCopy = /\w+\[:\]|list\s*\(\s*(?:path|cur|curr|current|comb|perm|subset|state)\s*\)|\.copy\s*\(\s*\)|new\s+ArrayList\s*<[^>]*>\s*\(\s*\w+\s*\)|\[\.\.\.\w+\]|\.clone\(\)|\.to_vec\(\)/.test(body);
  const r = (time, depth, model, conf, hint) => ({ time: C.simplify(time), depth, model, conf, hint });

  if (adjCall && visited) return r(C.add(C.N('v'), C.N('e')), C.N('v'), 'graph DFS: each node is visited once and each edge followed once → O(v + e)', 'medium');
  if (memo) {
    const changing = new Set();
    for (const a2 of args) splitTop(a2).forEach((x, i) => { const p = fn.params[i]; if (p && x.replace(/\s+/g, '') !== p && !/^(?:self|this)$/.test(p)) changing.add(i); });
    const k = Math.max(1, changing.size);
    let states = C.ONE(); const letters = ['n', 'm', 'k'];
    [...changing].slice(0, 3).forEach((idx, j) => { const p = fn.params[idx]; const known = /^(?:target|amount|capacity|cap|w|W|sum|total|k|K|budget|time|t)$/.test(p || ''); states = C.mul(states, C.N(known ? (p.length > 1 ? p : p.toLowerCase()) : letters[j])); });
    if (!changing.size) states = C.N('n');
    const work = C.mul(states, C.rank(localWork) ? localWork : C.ONE());
    return r(work, C.N('n'), `memoised recursion: ${k} changing argument${k > 1 ? 's' : ''} → ${label(states)} states × ${label(C.rank(localWork) ? localWork : C.ONE())} work each`, 'medium');
  }
  if (inLoop) {
    const perm = /\b(?:used|visited|taken|chosen|vis|seen)\s*\[|\bswap\s*\(|\.remove\s*\(|not\s+in\s+(?:path|cur|perm|current)|\bpermut/.test(body);
    const growth = perm ? C.FACT('n') : C.EXP('n', 2);
    const time = pathCopy ? C.mul(growth, C.N('n')) : growth;
    return r(time, C.N('n'), perm ? `backtracking over orderings (each level picks an unused item) → n!${pathCopy ? ' × n to copy each result' : ''}` : `backtracking over subsets / combinations → 2ⁿ${pathCopy ? ' × n to copy each result' : ''}`, 'medium',
      'Exponential search: prune early (sort + break when the partial sum is too large) or look for a DP formulation if subproblems repeat.');
  }
  if (halving) {
    const crit = Math.log2(Math.max(1, a));
    let time;
    if (Math.abs(ldeg - crit) < 1e-9) time = C.mul(C.rank(localWork) ? localWork : C.ONE(), C.LOG());
    else if (ldeg > crit) time = localWork;
    else time = C.N('n', crit);
    if (a === 1 && !ldeg) time = C.mul(C.LOG(), C.rank(localWork) ? localWork : C.ONE());
    return r(time, C.LOG(), `divide and conquer: ${a} recursive call${a > 1 ? 's' : ''} on half the input, ${label(C.rank(localWork) ? localWork : C.ONE())} work per call (master theorem) → ${C.format(time)}`, a > 2 ? 'medium' : 'high');
  }
  const conf = decrement ? 'high' : 'low';
  if (a <= 1) { const time = C.mul(C.N('n'), C.rank(localWork) ? localWork : C.ONE()); return r(time, C.N('n'), `one recursive call, input shrinks by a constant → n levels × ${label(C.rank(localWork) ? localWork : C.ONE())} work → ${C.format(time)}`, conf); }
  const time = C.mul(C.EXP('n', a), C.rank(localWork) ? localWork : C.ONE());
  return r(time, C.N('n'), `${a} recursive calls, input shrinks by a constant → ${a}ⁿ calls`, decrement ? 'medium' : 'low',
    'Overlapping subproblems: cache results (@lru_cache / a memo map) to turn this exponential recursion into a polynomial one.');
}

// ------------------------------------------------------------------ file-level API
/** Analyse every function in a file. */
function analyse(text, lang) {
  lang = lang || 'python';
  const raw = String(text).split(/\r?\n/);
  const lines = strip(String(text), lang);
  const fns = findFunctions(lines, lang);
  // nested Python functions: keep them, and the parent skips their lines
  const results = new Map();
  const byName = new Map(fns.map((f) => [f.name, f]));
  const calls = new Map();
  const order = [];
  const visiting = new Set();
  const callees = (f) => fns.filter((g) => g !== f && new RegExp(`(?:^|[^.\\w])(?:self\\.|this\\.)?${g.name}\\s*\\(`).test(lines.slice(f.bodyStart, f.end + 1).join('\n')));
  function visit(f) { if (results.has(f) || visiting.has(f)) return; visiting.add(f); callees(f).forEach(visit); visiting.delete(f); order.push(f); results.set(f, true); }
  fns.forEach(visit);
  const out = [];
  for (const f of order) {
    const res = analyseFunction(f, lines, raw, lang, calls);
    calls.set(f.name, { time: res.time });
    out.push(res);
  }
  void byName;
  out.sort((a, b) => a.line - b.line);
  const worstFn = out.reduce((a, f) => (!a || f.rank > a.rank ? f : a), null);
  return { lang, functions: out, worst: worstFn ? { name: worstFn.name, timeText: worstFn.timeText, category: worstFn.category, status: worstFn.status } : null, constraints: constraints(raw.join('\n')) };
}

// ------------------------------------------------------------------ constraints and budget
const SUPERS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
function parseNum(s) {
  let t = String(s).trim().replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => '^' + m.split('').map((c) => SUPERS[c]).join('')).replace(/[,_\s]/g, '').replace(/[×⋅·x]/g, '*');
  t = t.replace(/\*\*/g, '^');
  let m = /^(\d+(?:\.\d+)?)\*10\^(\d+)$/.exec(t); if (m) return +m[1] * Math.pow(10, +m[2]);
  m = /^10\^(\d+)$/.exec(t); if (m) return Math.pow(10, +m[1]);
  m = /^(\d+(?:\.\d+)?)e(\d+)$/i.exec(t); if (m) return +m[1] * Math.pow(10, +m[2]);
  m = /^(\d+)$/.exec(t); if (m) return +m[1];
  return NaN;
}
/** Input sizes mentioned in comments, e.g. "1 <= n <= 2 * 10^5" or "N ≤ 1e5". */
function constraints(text) {
  const sizes = {}; let timeLimit = 0;
  const NUM = '(10\\s*(?:\\^|\\*\\*)\\s*\\d+|10[⁰¹²³⁴⁵⁶⁷⁸⁹]+|\\d+(?:\\.\\d+)?\\s*[×⋅·*]\\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹]+|\\d+(?:\\.\\d+)?\\s*[*×⋅·x]\\s*10\\s*(?:\\^|\\*\\*)\\s*\\d+|\\d+(?:\\.\\d+)?e\\d+|\\d[\\d,_]*)';
  const re = new RegExp(`(?:^|[^\\w.])([A-Za-z](?:\\w{0,5})?)(?:\\.length|\\.size\\(\\))?\\s*(?:<=|≤|<|=<)\\s*${NUM}`, 'g');
  let m;
  while ((m = re.exec(text))) {
    const name = m[1]; const v = parseNum(m[2]);
    if (!isFinite(v) || v < 1) continue;
    const key = /^[A-Za-z]$/.test(name) ? name.toLowerCase() : /^(?:nums|arr|s|t|word|str|text|a|b)$/i.test(name) ? 'n' : name;
    if (['i', 'j', 'x', 'y', 'ai', 'val', 'value'].includes(key.toLowerCase())) continue;
    sizes[key] = Math.max(sizes[key] || 0, v);
  }
  const tl = /time\s*limit[^\d]{0,12}(\d+(?:\.\d+)?)\s*(?:s|sec|second)/i.exec(text);
  if (tl) timeLimit = +tl[1];
  return { sizes, timeLimit };
}
const OPS_PER_SEC = { c: 2e8, cpp: 2e8, rust: 2e8, java: 1e8, csharp: 1e8, kotlin: 1e8, go: 1e8, javascript: 5e7, typescript: 5e7, javascriptreact: 5e7, typescriptreact: 5e7, python: 1e7 };
/** Does each function fit the time limit for these input sizes? */
function budget(result, opts = {}) {
  const sizes = Object.assign({}, result.constraints.sizes, opts.sizes || {});
  if (!sizes.n) { const first = Object.values(sizes)[0]; sizes.n = first || opts.defaultN || 1e5; }
  for (const k of ['m', 'k', 'v', 'e', 'q']) if (!sizes[k]) sizes[k] = k === 'e' ? sizes.n * 2 : sizes.n;
  const perSec = opts.opsPerSecond || OPS_PER_SEC[result.lang] || 1e8;
  const limit = opts.timeLimit || result.constraints.timeLimit || 1;
  const budgetOps = perSec * limit;
  const rows = result.functions.map((f) => {
    const n = C.ops(f.time, sizes);
    const ratio = n / budgetOps;
    return { name: f.name, line: f.line, timeText: f.timeText, ops: n, ratio, verdict: ratio <= 0.5 ? 'fits' : ratio <= 2 ? 'tight' : 'too slow', status: ratio <= 0.5 ? 'good' : ratio <= 2 ? 'warning' : 'critical', seconds: n / perSec };
  });
  return { sizes, perSec, limit, budgetOps, rows };
}

/** Classic "input size → acceptable complexity" table for a 1-second limit. */
const CHEATSHEET = [
  { n: 'n ≤ 10–11', c: 'O(n!) or O(n⁶)', e: 'all permutations, brute force' },
  { n: 'n ≤ 20–25', c: 'O(2ⁿ · n)', e: 'subsets, bitmask DP, meet in the middle (n ≤ 40)' },
  { n: 'n ≤ 100–500', c: 'O(n³)', e: 'Floyd–Warshall, interval DP, triple loops' },
  { n: 'n ≤ 5 000', c: 'O(n²)', e: 'pairs, 2-D DP (LCS, edit distance)' },
  { n: 'n ≤ 10⁵–10⁶', c: 'O(n log n)', e: 'sorting, heaps, binary search, segment trees' },
  { n: 'n ≤ 10⁷–10⁸', c: 'O(n)', e: 'prefix sums, two pointers, hashing, sliding window' },
  { n: 'n ≤ 10¹⁸', c: 'O(log n) or O(1)', e: 'binary exponentiation, maths, binary search on the answer' }
];

function langFromPath(p) { const ext = String(p).split('.').pop().toLowerCase(); return EXT_LANG[ext] || null; }

module.exports = { analyse, budget, constraints, parseNum, CHEATSHEET, OPS_PER_SEC, LANGS, EXT_LANG, langFromPath, strip, findFunctions, _sizeOf: sizeOf };
