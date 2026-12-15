# Load test

A ready-to-run k6 script for the cloned site.

```powershell
# Local mirror
npm run serve
k6 run loadtest/k6.js

# Deployed Worker
k6 run -e BASE_URL=https://tacloban-clone.<account>.workers.dev loadtest/k6.js
```

The script mixes page requests (70%) and static assets (70% of iterations), ramps to 50 virtual users, and fails if:

- more than 1% of requests fail,
- p95 latency exceeds 2 seconds.

Warm the cache first (open the site once) so the test measures steady-state performance, not cold starts.

> Only load-test the clone. Do not point k6 at the real `tacloban.gov.ph`.
