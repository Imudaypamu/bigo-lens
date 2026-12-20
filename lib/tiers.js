'use strict';
/** Basic / Premium plan for Big-O Lens (used by lib/premium.js and the dashboard). © 2026 Imudaypamu */
module.exports = {
  id: 'bigo-lens',
  name: 'Big-O Lens',
  prefix: 'bigoLens',
  basic: [
    'Time and space complexity above every function (CodeLens)',
    'Step-by-step “why”: each loop, library call and recursion explained',
    'Hot lines: the statements that dominate the running time',
    'Hover a loop to see its multiplier and the running total',
    'Python, C, C++, Java, C#, JavaScript, TypeScript, Go, Rust and Kotlin',
    'Input-size cheat sheet: which complexity fits which n'
  ],
  premium: [
    { id: 'budget', label: 'Time-limit check', detail: 'Reads constraints such as “n ≤ 2·10⁵” from your comments and tells you whether each function fits the time limit' },
    { id: 'hints', label: 'Optimisation hints', detail: 'Spots list lookups in loops, sorting in loops, front-of-list removal, pair checks and exponential recursion, and suggests the faster pattern' },
    { id: 'inline', label: 'Inline loop multipliers', detail: 'Ghost text after each loop: × n, × log n and the running total' },
    { id: 'workspace', label: 'Workspace report', detail: 'Complexity of every function in the project, the slowest first, exportable as Markdown' }
  ],
  messages: { setBudget: 'budget', scanWorkspace: 'workspace', exportReport: 'workspace' }
};
