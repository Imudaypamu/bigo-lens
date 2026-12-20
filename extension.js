'use strict';
/* Big-O Lens · © 2026 Imudaypamu · https://github.com/Imudaypamu/bigo-lens */
const vscode = require('vscode');
const B = require('./lib/bigo');
const { createPanel, saveText } = require('./lib/panel');
const { createPremium } = require('./lib/premium');

const SECTION = 'bigoLens';
const VIEW = 'bigoLens.dashboard';
const SUPPORTED = Object.keys(B.LANGS);
const SELECTOR = SUPPORTED.map((language) => ({ language }));
let ctx; let premium; let dash = null; let status; let diags; let lensEmitter; let lastDoc = null; let lastScan = null;
const cache = new Map();
const cfg = () => vscode.workspace.getConfiguration(SECTION);
const pro = () => premium && premium.isPro();

// ------------------------------------------------------------------ analysis cache
function analysis(doc) {
  if (!doc || !SUPPORTED.includes(doc.languageId)) return null;
  if (doc.getText().length > (cfg().get('maxFileKB', 512) * 1024)) return null;
  const key = doc.uri.toString(); const hit = cache.get(key);
  if (hit && hit.version === doc.version) return hit.result;
  let result;
  try { result = B.analyse(doc.getText(), doc.languageId); } catch (e) { console.error('[Big-O Lens]', e); result = { lang: doc.languageId, functions: [], worst: null, constraints: { sizes: {}, timeLimit: 0 } }; }
  cache.set(key, { version: doc.version, result });
  if (cache.size > 50) cache.delete(cache.keys().next().value);
  return result;
}
function budgetOpts() {
  const saved = ctx.workspaceState.get('bigoLens.budget') || {};
  return { defaultN: saved.n || cfg().get('defaultN', 100000), sizes: saved.n ? { n: saved.n } : undefined, timeLimit: saved.timeLimit || cfg().get('timeLimit', 0) || undefined, opsPerSecond: cfg().get('opsPerSecond', 0) || undefined };
}
const fmtNum = (n) => (n >= 1e15 ? n.toExponential(1) : n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(Math.round(n)));
const VERDICT = { fits: '✓ fits', tight: '⚠ tight', 'too slow': '✗ too slow' };

// ------------------------------------------------------------------ CodeLens, hover, inline, diagnostics
class Lens {
  constructor() { this.onDidChangeCodeLenses = lensEmitter.event; }
  provideCodeLenses(doc) {
    if (!cfg().get('codeLens', true)) return [];
    const r = analysis(doc); if (!r) return [];
    const bud = pro() && Object.keys(r.constraints.sizes).length ? B.budget(r, budgetOpts()) : null;
    return r.functions.map((f) => {
      const range = new vscode.Range(f.line, 0, f.line, 0);
      const row = bud && bud.rows.find((x) => x.line === f.line);
      const title = `⏱ ${f.timeText}  ·  💾 ${f.spaceText}${f.confidence === 'low' ? '  · rough estimate' : ''}${row ? `  ·  ${VERDICT[row.verdict]} (~${fmtNum(row.ops)} ops)` : ''}`;
      return new vscode.CodeLens(range, { title, tooltip: 'Why? Open the explanation in Big-O Lens', command: 'bigoLens.explain', arguments: [doc.uri, f.line] });
    });
  }
}
function hover(doc, pos) {
  const r = analysis(doc); if (!r) return null;
  const f = r.functions.find((x) => x.line === pos.line);
  if (f) {
    const md = new vscode.MarkdownString();
    md.appendMarkdown(`**Big-O Lens · ${f.name}**\n\n| | |\n|---|---|\n| Time | \`${f.timeText}\` (${f.category}) |\n| Space | \`${f.spaceText}\` |\n| Confidence | ${f.confidence} |\n\n`);
    if (f.model) md.appendMarkdown(`*${f.model}*\n\n`);
    f.reasons.filter((x) => !x.space).slice(0, 8).forEach((x) => md.appendMarkdown(`- line ${x.line + 1}: ${x.text.replace(/[`*_]/g, '')}\n`));
    md.appendMarkdown(`\n[Open the full explanation](command:bigoLens.explain?${encodeURIComponent(JSON.stringify([doc.uri.toString(), f.line]))})`);
    md.isTrusted = true;
    return new vscode.Hover(md);
  }
  for (const fn of r.functions) {
    const loop = fn.reasons.find((x) => x.loop && x.line === pos.line);
    if (loop) {
      const md = new vscode.MarkdownString(`**Big-O Lens** · this loop runs **× ${loop.c}**${loop.total ? ` · running total here **${loop.total}**` : ''}\n\n${loop.why || ''}\n\nWhole function \`${fn.name}\`: \`${fn.timeText}\``);
      return new vscode.Hover(md);
    }
  }
  return null;
}
let decoType;
function decorate(editor) {
  if (!editor || !decoType) return;
  const on = pro() && cfg().get('inlineMultipliers', true);
  const r = on ? analysis(editor.document) : null;
  if (!r) { editor.setDecorations(decoType, []); return; }
  const opts = [];
  for (const f of r.functions) for (const x of f.reasons) if (x.loop) {
    const line = editor.document.lineAt(x.line);
    opts.push({ range: new vscode.Range(x.line, line.text.length, x.line, line.text.length), renderOptions: { after: { contentText: `  × ${x.c}${x.total ? '  ⟶ ' + x.total : ''}` } } });
  }
  editor.setDecorations(decoType, opts);
}
function diagnose(doc) {
  if (!diags) return;
  const r = pro() && cfg().get('hints', true) ? analysis(doc) : null;
  if (!r) { diags.delete(doc.uri); return; }
  const list = [];
  for (const f of r.functions) for (const h of f.hints) {
    const line = doc.lineAt(Math.min(h.line, doc.lineCount - 1));
    const d = new vscode.Diagnostic(new vscode.Range(h.line, line.firstNonWhitespaceCharacterIndex, h.line, line.text.length), `${h.text} (in ${f.name}, ${f.timeText})`, vscode.DiagnosticSeverity.Information);
    d.source = 'Big-O Lens'; list.push(d);
  }
  diags.set(doc.uri, list);
}

// ------------------------------------------------------------------ status bar
function updateStatus() {
  const ed = vscode.window.activeTextEditor; const r = ed && cfg().get('statusBar', true) ? analysis(ed.document) : null;
  if (!r || !r.worst) { status.hide(); return; }
  status.text = `$(pulse) ${r.worst.timeText}`;
  status.tooltip = `Big-O Lens: slowest function in this file is ${r.worst.name} (${r.worst.category}). Click for the full breakdown.`;
  status.show();
}

// ------------------------------------------------------------------ dashboard
function payload() {
  const doc = lastDoc; const r = doc ? analysis(doc) : null;
  const out = { pro: pro(), cheatsheet: B.CHEATSHEET, file: doc ? vscode.workspace.asRelativePath(doc.uri, false) : '', lang: doc ? doc.languageId : '', functions: [], worst: null, budget: null, scan: lastScan, sizes: {} };
  if (!r) return out;
  out.functions = r.functions.map((f) => Object.assign({}, f, { time: undefined, space: undefined, code: codeOf(doc, f), hints: pro() ? f.hints : f.hints.map((x) => ({ line: x.line, text: '' })) }));
  out.worst = r.worst; out.sizes = r.constraints.sizes;
  if (pro()) { const b = B.budget(r, budgetOpts()); out.budget = b; } else out.budget = null;
  out.budgetSaved = ctx.workspaceState.get('bigoLens.budget') || {};
  return out;
}
function codeOf(doc, f) {
  const lines = []; const last = Math.min(doc.lineCount - 1, f.end, f.line + 60);
  for (let i = f.line; i <= last; i++) lines.push({ n: i, text: doc.lineAt(i).text });
  return lines;
}
function refreshDash() { if (dash) dash.post('data', payload()); }
function openDashboard(focus) {
  const ed = vscode.window.activeTextEditor;
  if (ed && SUPPORTED.includes(ed.document.languageId)) lastDoc = ed.document;
  const { panel, reused, post } = createPanel(ctx, {
    viewType: VIEW, title: 'Big-O Lens', script: 'app.js', styles: ['app.css'], initial: { focus: focus || null },
    onMessage: async (msg) => {
      const p = msg.payload || {};
      if (msg.type === 'ready') post('data', payload());
      else if (msg.type === 'reveal' && lastDoc) {
        const editor = await vscode.window.showTextDocument(lastDoc, { viewColumn: vscode.ViewColumn.One, preserveFocus: false });
        const pos = new vscode.Position(p.line, 0); editor.selection = new vscode.Selection(pos, pos); editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
      } else if (msg.type === 'revealFile') {
        const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(p.file));
        const editor = await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.One });
        const pos = new vscode.Position(p.line, 0); editor.selection = new vscode.Selection(pos, pos); editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
      } else if (msg.type === 'setBudget') {
        await ctx.workspaceState.update('bigoLens.budget', { n: +p.n || 0, timeLimit: +p.timeLimit || 0 }); lensEmitter.fire(); refreshDash();
      } else if (msg.type === 'scanWorkspace') await scanWorkspace();
      else if (msg.type === 'exportReport') await exportReport();
    }
  });
  if (!reused) { dash = { post }; panel.onDidDispose(() => { dash = null; }); }
  else post('data', payload());
  if (focus !== undefined && focus !== null) post('focus', { line: focus });
}

// ------------------------------------------------------------------ workspace report (Premium)
async function scanWorkspace() {
  const files = await vscode.workspace.findFiles('**/*.{py,c,h,cc,cpp,cxx,hpp,java,cs,js,mjs,ts,jsx,tsx,go,rs,kt}', '**/{node_modules,.git,dist,build,out,venv,.venv,env,target,__pycache__,vendor,.next,coverage}/**', 3000);
  const rows = [];
  await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Big-O Lens: analysing the workspace', cancellable: true }, async (progress, token) => {
    let i = 0;
    for (const uri of files) {
      if (token.isCancellationRequested) break;
      i++; if (i % 25 === 0) progress.report({ message: `${i} / ${files.length} files`, increment: (25 / files.length) * 100 });
      try {
        const bytes = await vscode.workspace.fs.readFile(uri);
        if (bytes.length > cfg().get('maxFileKB', 512) * 1024) continue;
        const lang = B.langFromPath(uri.fsPath); if (!lang) continue;
        const r = B.analyse(Buffer.from(bytes).toString('utf8'), lang);
        for (const f of r.functions) rows.push({ file: vscode.workspace.asRelativePath(uri, false), abs: uri.fsPath, name: f.name, line: f.line, timeText: f.timeText, spaceText: f.spaceText, category: f.category, status: f.status, rank: f.rank, confidence: f.confidence, hints: f.hints.length });
      } catch (e) { /* unreadable file */ }
    }
  });
  rows.sort((a, b) => b.rank - a.rank || a.file.localeCompare(b.file));
  lastScan = { at: Date.now(), files: files.length, rows };
  refreshDash();
  return lastScan;
}
async function exportReport() {
  if (!lastScan) await scanWorkspace();
  if (!lastScan) return;
  const by = {}; lastScan.rows.forEach((r) => { by[r.category] = (by[r.category] || 0) + 1; });
  const md = [`# Complexity report`, '', `${lastScan.rows.length} functions in ${lastScan.files} files · generated by Big-O Lens on ${new Date().toISOString().slice(0, 10)}`, '',
    '| Class | Functions |', '|---|---:|', ...Object.entries(by).map(([k, v]) => `| ${k} | ${v} |`), '',
    '| Function | File | Time | Space | Confidence |', '|---|---|---|---|---|',
    ...lastScan.rows.map((r) => `| \`${r.name}\` | ${r.file}:${r.line + 1} | ${r.timeText} | ${r.spaceText} | ${r.confidence} |`), '',
    '_Estimates come from static analysis of loops, library calls and recursion; check the hot paths against real inputs._', ''].join('\n');
  await saveText(md, 'complexity-report.md', { Markdown: ['md'] });
}

// ------------------------------------------------------------------ activate
function activate(context) {
  ctx = context;
  premium = createPremium(context, require('./lib/tiers'));
  lensEmitter = new vscode.EventEmitter();
  status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 90);
  status.command = 'bigoLens.dashboard';
  diags = vscode.languages.createDiagnosticCollection('bigo-lens');
  decoType = vscode.window.createTextEditorDecorationType({ after: { color: new vscode.ThemeColor('editorCodeLens.foreground'), fontStyle: 'italic', margin: '0 0 0 1em' } });
  context.subscriptions.push(status, diags, decoType, lensEmitter);

  const reg = (id, fn) => context.subscriptions.push(vscode.commands.registerCommand(id, fn));
  reg('bigoLens.dashboard', () => openDashboard());
  reg('bigoLens.explain', async (uri, line) => {
    if (uri) { const u = typeof uri === 'string' ? vscode.Uri.parse(uri) : uri; lastDoc = await vscode.workspace.openTextDocument(u); }
    else if (vscode.window.activeTextEditor) { lastDoc = vscode.window.activeTextEditor.document; const ed = vscode.window.activeTextEditor; const r = analysis(lastDoc); const f = r && [...r.functions].reverse().find((x) => x.line <= ed.selection.active.line); line = f ? f.line : undefined; }
    openDashboardFor(line);
  });
  reg('bigoLens.scanWorkspace', premium.guard('workspace', async () => { await scanWorkspace(); openDashboard(); if (dash) dash.post('tab', { tab: 'workspace' }); }));
  reg('bigoLens.exportReport', premium.guard('workspace', exportReport));
  reg('bigoLens.setBudget', premium.guard('budget', async () => {
    const saved = ctx.workspaceState.get('bigoLens.budget') || {};
    const n = await vscode.window.showInputBox({ title: 'Big-O Lens: input size', prompt: 'Largest n (e.g. 200000, 2e5 or 2*10^5). Empty = read it from the comments in each file.', value: saved.n ? String(saved.n) : '' });
    if (n === undefined) return;
    const t = await vscode.window.showInputBox({ title: 'Big-O Lens: time limit (seconds)', prompt: 'Empty = 1 second, or the limit written in the file', value: saved.timeLimit ? String(saved.timeLimit) : '' });
    if (t === undefined) return;
    await ctx.workspaceState.update('bigoLens.budget', { n: n.trim() ? B.parseNum(n) || 0 : 0, timeLimit: +t || 0 });
    lensEmitter.fire(); refreshDash();
  }));
  reg('bigoLens.toggleInline', premium.guard('inline', async () => { await cfg().update('inlineMultipliers', !cfg().get('inlineMultipliers', true), vscode.ConfigurationTarget.Global); }));

  context.subscriptions.push(
    vscode.languages.registerCodeLensProvider(SELECTOR, new Lens()),
    vscode.languages.registerHoverProvider(SELECTOR, { provideHover: hover }),
    vscode.window.onDidChangeActiveTextEditor((ed) => {
      if (ed && SUPPORTED.includes(ed.document.languageId)) { lastDoc = ed.document; refreshDash(); decorate(ed); diagnose(ed.document); }
      updateStatus();
    }),
    vscode.workspace.onDidChangeTextDocument(debounce((e) => {
      if (!SUPPORTED.includes(e.document.languageId)) return;
      const ed = vscode.window.activeTextEditor;
      if (ed && ed.document === e.document) { decorate(ed); updateStatus(); }
      diagnose(e.document);
      if (lastDoc && e.document === lastDoc) refreshDash();
    }, 400)),
    vscode.workspace.onDidOpenTextDocument((d) => diagnose(d)),
    vscode.workspace.onDidCloseTextDocument((d) => { cache.delete(d.uri.toString()); diags.delete(d.uri); }),
    vscode.workspace.onDidChangeConfiguration((e) => { if (e.affectsConfiguration(SECTION)) { lensEmitter.fire(); updateStatus(); vscode.window.visibleTextEditors.forEach(decorate); vscode.workspace.textDocuments.forEach(diagnose); } }),
    premium.onDidChange(() => { lensEmitter.fire(); vscode.window.visibleTextEditors.forEach(decorate); vscode.workspace.textDocuments.forEach(diagnose); refreshDash(); })
  );
  const ed = vscode.window.activeTextEditor;
  if (ed) { decorate(ed); diagnose(ed.document); }
  updateStatus();
  return { analyse: B.analyse };
}
function openDashboardFor(line) { openDashboard(line); }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function deactivate() {}

module.exports = { activate, deactivate };
