# ⏱ Big-O Lens: Time & Space Complexity

> See the time and space complexity of every function as you write it, with a step-by-step explanation of where it comes from.

© 2026 Imudaypamu · Source: [github.com/Imudaypamu/bigo-lens](https://github.com/Imudaypamu/bigo-lens)

![VS Code](https://img.shields.io/badge/VS%20Code-%5E1.85-007ACC?logo=visualstudiocode) ![License](https://img.shields.io/badge/license-MIT-green) ![Dependencies](https://img.shields.io/badge/runtime%20deps-0-brightgreen) ![Offline](https://img.shields.io/badge/works-offline-6a4ce2)

**Big-O Lens** reads your code the way an examiner or interviewer would. It looks at loop bounds, nested loops, library calls (sorting, heaps, list searches), recursion and memoisation. Above each function it shows

```
⏱ O(n log n)  ·  💾 O(n)
```

Click it (or press **Ctrl+Alt+O**) to see *why*: every loop with its multiplier, the running total, the recursion model and the lines that dominate the running time.

Built for students preparing for exams, placements and contests: LeetCode, Codeforces, CodeChef, GFG and AtCoder.

## What it understands

| Pattern | Example | Result |
|---|---|---|
| Nested loops | `for i in range(n): for j in range(i, n)` | `O(n²)` |
| Two different inputs | `for x in nums1: for y in nums2` | `O(n·m)` |
| Halving loops, binary search | `while lo <= hi: mid = …`, `e >>= 1` | `O(log n)` |
| `i * i <= n` | trial division | `O(√n)` |
| Harmonic loops | sieve: `for j in range(i*i, n, i)` | `O(n log n)` |
| Amortised pointers | sliding window, monotonic stack | `O(n)` (not n²) |
| Library calls | `sorted()`, `heapq`, `bisect`, `list.index`, `in list`, `std::sort`, `Arrays.sort`, `.includes` | priced per call |
| Divide and conquer | merge sort, recursive binary search (master theorem) | `O(n log n)`, `O(log n)` |
| Branching recursion | `fib(n-1) + fib(n-2)`, Tower of Hanoi | `O(2ⁿ)` |
| Memoisation | `@lru_cache`, `memo[…]`, `dp[…] != -1` | states × work per state |
| Backtracking | subsets, permutations | `O(2ⁿ · n)`, `O(n! · n)` |
| Graphs | BFS / DFS / Dijkstra over adjacency lists | `O(v + e)`, `O(v log v + e log e)` |
| Space | `[0] * n`, 2-D DP tables, `new int[n][m]`, growing maps, recursion depth | `O(n)`, `O(n·m)` |

Languages: **Python, C, C++, Java, C#, JavaScript, TypeScript, Go, Rust and Kotlin.**

Each result carries a **confidence** (high / medium / low), so you know when a loop bound was guessed.

## Features

### Basic (free)
- Time and space complexity above every function (CodeLens)
- **Explain view**: each loop, library call and recursive step, with running totals
- **Hot lines**: the statements that set the running time, highlighted
- Hover a loop to see its multiplier and the running total at that point
- Status bar: the slowest function in the current file
- Cheat sheet: which complexity fits which input size in about 1 second

### Premium ✦
| Feature | What you get |
|---|---|
| **Time-limit check** | Reads constraints such as `1 ≤ n ≤ 2·10⁵` and `time limit: 2 seconds` from your comments. Estimates each function's operations and marks it **✓ fits / ⚠ tight / ✗ too slow** for your language. |
| **Optimisation hints** | Flags list lookups inside loops, sorting inside loops, `pop(0)` / `shift()`, pair-sum double loops, string `+=` in loops and uncached exponential recursion, and suggests the faster pattern. Hints also appear as editor diagnostics. |
| **Inline multipliers** | Ghost text after each loop: `× n ⟶ O(n²)` |
| **Workspace report** | Every function in the project, the slowest first, with a Markdown export for your notes or a pull request. |

Open **Big-O Lens: Basic & Premium…** to see the plans or enter a licence key. One key works on up to 5 devices; the **All-Access** key unlocks every Imudaypamu student tool. Keys are checked with Lemon Squeezy or Gumroad when you activate them and then about once a week; Premium keeps working offline for 30 days.

## Try it

1. Install the extension and open [`samples/complexity_tour.py`](samples/complexity_tour.py) or [`samples/cp_solution.cpp`](samples/cp_solution.cpp).
2. Read the line above each function, then click it.
3. Change a loop (for example make `two_sum` use a list instead of a dict) and watch the estimate change.

## Commands

| Command | Shortcut |
|---|---|
| Big-O Lens: Explain This Function's Complexity | `Ctrl+Alt+O` / `Cmd+Alt+O` |
| Big-O Lens: Open Dashboard | |
| Big-O Lens: Set Input Size & Time Limit… ✦ | |
| Big-O Lens: Toggle Inline Loop Multipliers ✦ | |
| Big-O Lens: Analyse Workspace ✦ | |
| Big-O Lens: Export Complexity Report (Markdown) ✦ | |
| Big-O Lens: Basic & Premium… | |

## Settings

| Setting | Default | |
|---|---|---|
| `bigoLens.codeLens` | `true` | Complexity above functions |
| `bigoLens.statusBar` | `true` | Slowest function in the status bar |
| `bigoLens.inlineMultipliers` | `true` | Premium: ghost text after loops |
| `bigoLens.hints` | `true` | Premium: hints as diagnostics |
| `bigoLens.defaultN` | `100000` | Premium: n when the file has no constraint comment |
| `bigoLens.timeLimit` | `0` | Premium: seconds (0 = from the file, else 1) |
| `bigoLens.opsPerSecond` | `0` | Premium: operations per second (0 = by language) |
| `bigoLens.maxFileKB` | `512` | Skip larger files |

## How accurate is it?

Big-O Lens does static analysis, not a proof. It is right for the patterns students meet in DSA courses and contests (the test suite covers 35 classic algorithms across 7 languages). It can be fooled by loops whose bounds depend on data, by early `break`s and by complexity hidden inside your own classes. When it has to guess, it says so with a **low** confidence badge.

## Privacy

Everything runs locally. Your code never leaves VS Code. The only network request is the Premium licence check, and only if you enter a key.

<!-- common:start -->
## Installation

**From a release (recommended)**

1. Download `bigo-lens-x.y.z.vsix` from the [Releases](https://github.com/Imudaypamu/bigo-lens/releases) page.
2. In VS Code, open the Extensions view → `⋯` menu → **Install from VSIX…** and pick the file.
   Or from a terminal: `code --install-extension bigo-lens-1.0.0.vsix`

**From source**

```bash
git clone https://github.com/Imudaypamu/bigo-lens.git
cd bigo-lens
code .        # then press F5 to launch an Extension Development Host
```

The extension is written in plain JavaScript with **zero runtime dependencies**. There's no `npm install` and no build step.

## Development

| Task | Command |
|---|---|
| Run unit tests | `node test/run.js` (or `npm test`) |
| Debug the extension | Open the folder in VS Code and press **F5** |
| Build a `.vsix` | `npx @vscode/vsce package` |
| Publish to the Marketplace | `npx @vscode/vsce publish` (requires a publisher + PAT) |

Project layout:

```
extension.js      # activation, commands, providers
lib/              # analysis engine (unit-tested, no VS Code dependency) + webview helper
media/            # dashboard UI: app.js, ui.css and charts.js (self-contained SVG charts, no CDN)
samples/          # example inputs to try the extension instantly
test/             # zero-dependency unit tests
```

## Branching model

| Branch | Purpose |
|---|---|
| `main` | Stable, released code. Every commit is tagged and shippable. |
| `develop` | Integration branch. Feature branches merge here first. |
| `release` | Release staging: version bumps, changelog and final QA before merging into `main`. |

Workflow: `feature/*` → `develop` → `release` → `main` (tagged `vX.Y.Z`).

## License

[MIT](LICENSE) · © 2026 Imudaypamu · Source: [github.com/Imudaypamu/bigo-lens](https://github.com/Imudaypamu/bigo-lens)
<!-- common:end -->
