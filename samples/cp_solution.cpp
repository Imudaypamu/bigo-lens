// Big-O Lens tour (C++). Constraints: 1 <= n <= 10^5, time limit: 1 second
#include <bits/stdc++.h>
using namespace std;

long long power(long long b, long long e, long long mod) {
    long long r = 1;
    while (e > 0) {
        if (e & 1) r = r * b % mod;
        b = b * b % mod;
        e >>= 1;
    }
    return r;
}

int countInversionsSlow(vector<int>& a) {
    int n = a.size(), c = 0;
    for (int i = 0; i < n; i++)
        for (int j = i + 1; j < n; j++)
            if (a[i] > a[j]) c++;
    return c;
}

vector<int> sieve(int n) {
    vector<bool> composite(n + 1, false);
    vector<int> primes;
    for (int i = 2; i <= n; i++) {
        if (composite[i]) continue;
        primes.push_back(i);
        for (long long j = 1LL * i * i; j <= n; j += i) composite[j] = true;
    }
    return primes;
}

int main() {
    int n; cin >> n;
    vector<int> a(n);
    for (auto &x : a) cin >> x;
    sort(a.begin(), a.end());
    cout << countInversionsSlow(a) << "\n";
}
