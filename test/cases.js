'use strict';
/** Classic snippets with their expected complexity (shared by the unit tests). */
module.exports = [
  { lang: 'python', name: 'minSubArrayLen', time: 'O(n)', src: `
def minSubArrayLen(target, nums):
    l = 0
    s = 0
    best = float('inf')
    for r in range(len(nums)):
        s += nums[r]
        while s >= target:
            best = min(best, r - l + 1)
            s -= nums[l]
            l += 1
    return 0 if best == float('inf') else best` },
  { lang: 'python', name: 'dailyTemperatures', time: 'O(n)', src: `
def dailyTemperatures(t):
    ans = [0] * len(t)
    stack = []
    for i, x in enumerate(t):
        while stack and t[stack[-1]] < x:
            j = stack.pop()
            ans[j] = i - j
        stack.append(i)
    return ans` },
  { lang: 'cpp', name: 'lowerBound', time: 'O(log n)', src: `
int lowerBound(const vector<int>& a, int x) {
    int l = 0, r = a.size();
    while (l < r) {
        int m = l + (r - l) / 2;
        if (a[m] < x) l = m + 1; else r = m;
    }
    return l;
}` },
  { lang: 'javascript', name: 'intersect', time: 'O(n·m)', src: `
function intersect(a, b) {
  const out = [];
  for (let i = 0; i < a.length; i++) {
    if (b.indexOf(a[i]) !== -1) out.push(a[i]);
  }
  return out;
}` },
  { lang: 'java', name: 'transpose', time: 'O(n·m)', space: 'O(n·m)', src: `
public int[][] transpose(int[][] matrix) {
    int[][] t = new int[matrix[0].length][matrix.length];
    for (int i = 0; i < matrix.length; i++) {
        for (int j = 0; j < matrix[0].length; j++) {
            t[j][i] = matrix[i][j];
        }
    }
    return t;
}` },
  { lang: 'kotlin', name: 'sumTo', time: 'O(n)', src: `
fun sumTo(n: Int): Long {
    var s = 0L
    for (i in 1..n) {
        s += i
    }
    return s
}` },
  { lang: 'python', name: 'pairsAcross', time: 'O(n·m)', src: `
def pairsAcross(nums1, nums2):
    c = 0
    for x in nums1:
        for y in nums2:
            if x == y:
                c += 1
    return c` },
  { lang: 'python', name: 'constLoops', time: 'O(n)', src: `
def constLoops(grid):
    for r in range(len(grid)):
        for dr, dc in [(0, 1), (1, 0), (0, -1), (-1, 0)]:
            pass
        for ch in 'abcdefghijklmnopqrstuvwxyz':
            pass` },
  { lang: 'python', name: 'hanoi', time: 'O(2ⁿ)', src: `
def hanoi(n, a, b, c):
    if n == 0:
        return
    hanoi(n - 1, a, c, b)
    hanoi(n - 1, c, b, a)` },
  { lang: 'python', name: 'binsearch_rec', time: 'O(log n)', src: `
def binsearch_rec(a, x, lo, hi):
    if lo > hi:
        return -1
    mid = (lo + hi) // 2
    if a[mid] == x:
        return mid
    if a[mid] < x:
        return binsearch_rec(a, x, mid + 1, hi)
    return binsearch_rec(a, x, lo, mid - 1)` },
  { lang: 'python', name: 'twoSumBrute', time: 'O(n²)', src: `
def twoSumBrute(nums, target):
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            if nums[i] + nums[j] == target:
                return [i, j]
    return []` },
  { lang: 'python', name: 'twoSum', time: 'O(n)', space: 'O(n)', src: `
def twoSum(nums, target):
    seen = {}
    for i, x in enumerate(nums):
        if target - x in seen:
            return [seen[target - x], i]
        seen[x] = i` },
  { lang: 'python', name: 'binary_search', time: 'O(log n)', src: `
def binary_search(arr, x):
    lo, hi = 0, len(arr) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if arr[mid] == x:
            return mid
        if arr[mid] < x:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1` },
  { lang: 'python', name: 'merge_sort', time: 'O(n log n)', src: `
def merge_sort(a):
    if len(a) <= 1:
        return a
    mid = len(a) // 2
    left = merge_sort(a[:mid])
    right = merge_sort(a[mid:])
    out = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            out.append(left[i]); i += 1
        else:
            out.append(right[j]); j += 1
    return out + left[i:] + right[j:]` },
  { lang: 'python', name: 'fib', time: 'O(2ⁿ)', src: `
def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)` },
  { lang: 'python', name: 'fib_memo', time: 'O(n)', src: `
from functools import lru_cache
@lru_cache(None)
def fib_memo(n):
    if n < 2:
        return n
    return fib_memo(n - 1) + fib_memo(n - 2)` },
  { lang: 'python', name: 'bfs', time: 'O(v + e)', src: `
def bfs(adj, s):
    dist = {s: 0}
    q = deque([s])
    while q:
        u = q.popleft()
        for v in adj[u]:
            if v not in dist:
                dist[v] = dist[u] + 1
                q.append(v)
    return dist` },
  { lang: 'python', name: 'permute', time: 'O(n! · n)', src: `
def permute(nums):
    res = []
    used = [False] * len(nums)
    def bt(path):
        pass
    def go(path):
        if len(path) == len(nums):
            res.append(path[:])
            return
        for i in range(len(nums)):
            if used[i]:
                continue
            used[i] = True
            path.append(nums[i])
            go(path)
            path.pop()
            used[i] = False
    go([])
    return res`, fn: 'go' },
  { lang: 'python', name: 'sieve', time: 'O(n log n)', src: `
def sieve(n):
    is_p = [True] * (n + 1)
    for i in range(2, n + 1):
        for j in range(i * i, n + 1, i):
            is_p[j] = False
    return is_p` },
  { lang: 'python', name: 'lcs', time: 'O(n·m)', space: 'O(n·m)', src: `
def lcs(a, b):
    dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                dp[i][j] = dp[i - 1][j - 1] + 1
            else:
                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])
    return dp[-1][-1]` },
  { lang: 'python', name: 'sortedLoop', time: 'O(n² log n)', src: `
def sortedLoop(nums):
    for i in range(len(nums)):
        nums.sort()` },
  { lang: 'python', name: 'is_prime', time: 'O(√n)', src: `
def is_prime(n):
    i = 2
    while i * i <= n:
        if n % i == 0:
            return False
        i += 1
    return True` },
  { lang: 'cpp', name: 'countPairs', time: 'O(n²)', src: `
int countPairs(vector<int>& a) {
    int n = a.size(), c = 0;
    for (int i = 0; i < n; i++)
        for (int j = i + 1; j < n; j++)
            if (a[i] + a[j] == 0) c++;
    return c;
}` },
  { lang: 'cpp', name: 'power', time: 'O(log n)', src: `
long long power(long long b, long long e) {
    long long r = 1;
    while (e > 0) {
        if (e & 1) r = r * b % MOD;
        b = b * b % MOD;
        e >>= 1;
    }
    return r;
}` },
  { lang: 'cpp', name: 'solve', time: 'O(n log n)', src: `
void solve() {
    int n; cin >> n;
    vector<int> a(n);
    for (auto &x : a) cin >> x;
    sort(a.begin(), a.end());
    long long s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    cout << s << "\\n";
}` },
  { lang: 'cpp', name: 'floyd', time: 'O(n³)', src: `
void floyd(int n, vector<vector<int>>& d) {
    for (int k = 0; k < n; k++) {
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) {
                d[i][j] = min(d[i][j], d[i][k] + d[k][j]);
            }
        }
    }
}` },
  { lang: 'java', name: 'contains', time: 'O(n²)', src: `
public boolean hasDup(int[] nums) {
    List<Integer> seen = new ArrayList<>();
    for (int x : nums) {
        if (seen.contains(x)) return true;
        seen.add(x);
    }
    return false;
}`, fn: 'hasDup' },
  { lang: 'javascript', name: 'maxProfit', time: 'O(n)', src: `
function maxProfit(prices) {
  let best = 0, lo = Infinity;
  for (const p of prices) {
    lo = Math.min(lo, p);
    best = Math.max(best, p - lo);
  }
  return best;
}` },
  { lang: 'javascript', name: 'dedupe', time: 'O(n²)', src: `
const dedupe = (arr) => {
  const out = [];
  arr.forEach((x) => {
    if (!out.includes(x)) out.push(x);
  });
  return out;
};` },
  { lang: 'go', name: 'sumGrid', time: 'O(n·m)', src: `
func sumGrid(grid [][]int) int {
	s := 0
	for i := 0; i < len(grid); i++ {
		for j := 0; j < len(grid[0]); j++ {
			s += grid[i][j]
		}
	}
	return s
}` },
  { lang: 'rust', name: 'count', time: 'O(n)', src: `
fn count(v: &Vec<i32>) -> usize {
    let mut c = 0;
    for x in v.iter() {
        if *x > 0 { c += 1; }
    }
    c
}` },
  { lang: 'python', name: 'subsets', time: 'O(2ⁿ · n)', src: `
def subsets(nums):
    res = []
    def bt(start, path):
        res.append(path[:])
        for i in range(start, len(nums)):
            path.append(nums[i])
            bt(i + 1, path)
            path.pop()
    bt(0, [])
    return res`, fn: 'bt' },
  { lang: 'python', name: 'dfs', time: 'O(v + e)', src: `
def dfs(u, adj, visited):
    visited.add(u)
    for v in adj[u]:
        if v not in visited:
            dfs(v, adj, visited)` },
  { lang: 'python', name: 'knap', time: 'O(n·capacity)', src: `
def knap(i, capacity):
    if i == len(w):
        return 0
    if (i, capacity) in memo:
        return memo[(i, capacity)]
    best = knap(i + 1, capacity)
    if w[i] <= capacity:
        best = max(best, v[i] + knap(i + 1, capacity - w[i]))
    memo[(i, capacity)] = best
    return best` },
  { lang: 'python', name: 'dijkstra', time: 'O(v log v + e log e)', src: `
def dijkstra(graph, src):
    dist = {src: 0}
    pq = [(0, src)]
    while pq:
        d, u = heapq.heappop(pq)
        for v, w in graph[u]:
            if d + w < dist.get(v, float('inf')):
                dist[v] = d + w
                heapq.heappush(pq, (d + w, v))
    return dist` }
];
