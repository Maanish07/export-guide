import { test } from 'node:test';
import assert from 'node:assert/strict';
import api from './api/index.js';
import { createDownloadToken } from './security.js';

test('checkout readiness needs payment, token and a valid Google Drive link', async () => {
  const keys = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'DOWNLOAD_TOKEN_SECRET', 'GUIDE_DRIVE_URL'];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    RAZORPAY_KEY_ID: 'rzp_test_example',
    RAZORPAY_KEY_SECRET: 'test-secret',
    DOWNLOAD_TOKEN_SECRET: 'x'.repeat(32),
    GUIDE_DRIVE_URL: 'https://drive.google.com/file/d/example/view?usp=sharing',
  });
  try {
    const response = await api.fetch(new Request('https://example.test/api/index?endpoint=config'));
    assert.deepEqual(await response.json(), { ready: true, testMode: true, support: '' });
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test('checkout is not ready when the configured guide link is not a trusted Google Drive URL', async () => {
  const keys = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'DOWNLOAD_TOKEN_SECRET', 'GUIDE_DRIVE_URL'];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    RAZORPAY_KEY_ID: 'rzp_test_example',
    RAZORPAY_KEY_SECRET: 'test-secret',
    DOWNLOAD_TOKEN_SECRET: 'x'.repeat(32),
    GUIDE_DRIVE_URL: 'https://example.com/guide.pdf',
  });
  try {
    const response = await api.fetch(new Request('https://example.test/api/config'));
    assert.equal((await response.json()).ready, false);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test('invalid guide-link tokens are rejected before contacting Razorpay', async () => {
  const keys = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'DOWNLOAD_TOKEN_SECRET', 'GUIDE_DRIVE_URL'];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, {
    RAZORPAY_KEY_ID: 'rzp_test_example',
    RAZORPAY_KEY_SECRET: 'test-secret',
    DOWNLOAD_TOKEN_SECRET: 'x'.repeat(32),
    GUIDE_DRIVE_URL: 'https://drive.google.com/file/d/example/view?usp=sharing',
  });
  globalThis.fetch = async () => {
    throw new Error('Razorpay should not be contacted for an invalid token.');
  };
  try {
    const response = await api.fetch(new Request('https://example.test/api/index?endpoint=guide-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'invalid' }),
    }));
    assert.equal(response.status, 401);
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test('a verified captured payment reveals the configured Google Drive link', async () => {
  const keys = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'DOWNLOAD_TOKEN_SECRET', 'GUIDE_DRIVE_URL'];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const driveUrl = 'https://drive.google.com/file/d/example/view?usp=sharing';
  Object.assign(process.env, {
    RAZORPAY_KEY_ID: 'rzp_test_example',
    RAZORPAY_KEY_SECRET: 'test-secret',
    DOWNLOAD_TOKEN_SECRET: 'x'.repeat(32),
    GUIDE_DRIVE_URL: driveUrl,
  });
  globalThis.fetch = async (url) => {
    assert.equal(url, 'https://api.razorpay.com/v1/payments/pay_example');
    return Response.json({
      id: 'pay_example',
      order_id: 'order_example',
      amount: 4900,
      currency: 'INR',
      status: 'captured',
      captured: true,
      amount_refunded: 0,
    });
  };
  try {
    const token = createDownloadToken(
      process.env.DOWNLOAD_TOKEN_SECRET,
      'order_example',
      'pay_example',
      Math.floor(Date.now() / 1000) + 60,
    );
    const response = await api.fetch(new Request('https://example.test/api/index?endpoint=guide-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { url: driveUrl });
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
