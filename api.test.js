import { test } from 'node:test';
import assert from 'node:assert/strict';
import api from './api/index.js';

test('checkout readiness needs configured payment, token and private blob access', async () => {
  const keys = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'DOWNLOAD_TOKEN_SECRET', 'BLOB_PDF_PATH', 'BLOB_STORE_ID'];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    RAZORPAY_KEY_ID: 'rzp_test_example',
    RAZORPAY_KEY_SECRET: 'test-secret',
    DOWNLOAD_TOKEN_SECRET: 'x'.repeat(32),
    BLOB_PDF_PATH: 'product/guide.pdf',
    BLOB_STORE_ID: 'store_example',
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

test('invalid download tokens are rejected before accessing the product file', async () => {
  const previous = {
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    DOWNLOAD_TOKEN_SECRET: process.env.DOWNLOAD_TOKEN_SECRET,
    BLOB_PDF_PATH: process.env.BLOB_PDF_PATH,
    BLOB_STORE_ID: process.env.BLOB_STORE_ID,
  };
  Object.assign(process.env, {
    RAZORPAY_KEY_ID: 'rzp_test_example',
    RAZORPAY_KEY_SECRET: 'test-secret',
    DOWNLOAD_TOKEN_SECRET: 'x'.repeat(32),
    BLOB_PDF_PATH: 'product/guide.pdf',
    BLOB_STORE_ID: 'store_example',
  });
  try {
    const response = await api.fetch(new Request('https://example.test/api/index?endpoint=download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'invalid' }),
    }));
    assert.equal(response.status, 401);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
