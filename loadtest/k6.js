import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

// Usage:
//   k6 run loadtest/k6.js
//   k6 run -e BASE_URL=https://your-worker.workers.dev loadtest/k6.js

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const errors = new Rate('errors');

export const options = {
  stages: [
    { duration: '30s', target: 10 },
    { duration: '1m', target: 30 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<2000'],
    errors: ['rate<0.01'],
  },
  userAgent: 'TaclobanCloneLoadTest/1.0 (school project)',
};

const pages = [
  '/',
  '/departments/',
  '/citizens-charter/',
  '/full-disclosure-board/',
  '/invitation-to-bid/',
  '/notice-of-award/',
  '/news-info/',
  '/city-profile-2/',
  '/vision-and-mission/',
  '/tacloban-citys-proposed-schedule-of-market-values/',
];

const assets = [
  '/wp-content/uploads/2026/05/tac-logo.png',
  '/wp-content/themes/gwt-wordpress-gwt-wordpress-26.0.0/css/font-awesome.min.css',
  '/wp-content/themes/gwt-wordpress-gwt-wordpress-26.0.0/theme.css',
];

export default function () {
  const page = pages[Math.floor(Math.random() * pages.length)];
  const res = http.get(BASE_URL + page, { tags: { type: 'page' } });
  const ok = check(res, {
    'page 200': (r) => r.status === 200,
    'page has html': (r) => (r.headers['Content-Type'] || '').includes('text/html'),
  });
  errors.add(!ok);

  if (Math.random() < 0.7) {
    const asset = assets[Math.floor(Math.random() * assets.length)];
    const a = http.get(BASE_URL + asset, { tags: { type: 'asset' } });
    check(a, { 'asset 200': (r) => r.status === 200 });
  }

  sleep(1 + Math.random() * 2);
}
