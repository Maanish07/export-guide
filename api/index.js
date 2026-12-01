import { get } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
import { PRICE, captured, createDownloadToken, readDownloadToken, validSignature } from '../security.js';

const env = process.env;
const downloadTokenLifetimeSeconds = 30 * 60;

function isReady() {
  return Boolean(
    env.RAZORPAY_KEY_ID
    && env.RAZORPAY_KEY_SECRET
    && env.DOWNLOAD_TOKEN_SECRET?.length >= 32
    && env.BLOB_PDF_PATH
    && (env.BLOB_STORE_ID || env.BLOB_READ_WRITE_TOKEN),
  );
}

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

async function razor(endpoint, body) {
  const response = await fetch(`https://api.razorpay.com/v1/${endpoint}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('Razorpay request failed');
  return response.json();
}

async function parseBody(request) {
  const text = await request.text();
  if (text.length > 8192) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function createOrder() {
  if (!isReady()) return json({ error: 'Checkout is not configured. No payment was started.' }, 503);
  const order = await razor('orders', {
    amount: PRICE,
    currency: 'INR',
    receipt: randomUUID(),
  });
  if (order.amount !== PRICE || order.currency !== 'INR' || !/^order_[A-Za-z0-9]+$/.test(order.id || '')) {
    throw new Error('Razorpay returned an invalid order');
  }
  return json({ orderId: order.id, key: env.RAZORPAY_KEY_ID, amount: PRICE, currency: 'INR' });
}

async function verifyPayment(request) {
  if (!isReady()) return json({ error: 'Checkout is not configured.' }, 503);
  const body = await parseBody(request);
  const orderId = body?.razorpay_order_id;
  const paymentId = body?.razorpay_payment_id;
  const signature = body?.razorpay_signature;
  if (
    typeof orderId !== 'string'
    || !/^order_[A-Za-z0-9]+$/.test(orderId)
    || typeof paymentId !== 'string'
    || !/^pay_[A-Za-z0-9]+$/.test(paymentId)
    || !validSignature(env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`, signature)
  ) {
    return json({ error: 'Payment verification failed.' }, 400);
  }

  const [payment, order] = await Promise.all([
    razor(`payments/${encodeURIComponent(paymentId)}`),
    razor(`orders/${encodeURIComponent(orderId)}`),
  ]);
  if (
    payment.id !== paymentId
    || order.id !== orderId
    || order.status !== 'paid'
    || order.amount !== PRICE
    || order.currency !== 'INR'
    || !captured(payment, { id: orderId, amount: PRICE })
  ) {
    return json({ error: 'Payment is not captured for this product.' }, 402);
  }

  const expiresAt = Math.floor(Date.now() / 1000) + downloadTokenLifetimeSeconds;
  const token = createDownloadToken(env.DOWNLOAD_TOKEN_SECRET, orderId, paymentId, expiresAt);
  return json({ token, expiresAt });
}

async function downloadGuide(request) {
  if (!isReady()) return json({ error: 'Product download is not configured.' }, 503);
  const body = await parseBody(request);
  const entitlement = readDownloadToken(env.DOWNLOAD_TOKEN_SECRET, body?.token);
  if (!entitlement) return json({ error: 'This download link is invalid or expired.' }, 401);

  const payment = await razor(`payments/${encodeURIComponent(entitlement.paymentId)}`);
  if (!captured(payment, { id: entitlement.orderId, amount: PRICE })) {
    return json({ error: 'The verified payment could not be confirmed.' }, 403);
  }

  const blob = await get(env.BLOB_PDF_PATH, { access: 'private' });
  if (!blob || blob.statusCode !== 200 || !blob.stream) {
    return json({ error: 'The product PDF is not available. Please contact support.' }, 503);
  }
  return new Response(blob.stream, {
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Disposition': 'attachment; filename="Indian-Product-Export-Guide.pdf"',
      'Content-Length': String(blob.blob.size),
      'Content-Type': 'application/pdf',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const requestOrigin = request.headers.get('origin');
    if (request.method === 'POST' && requestOrigin) {
      try {
        if (new URL(requestOrigin).origin !== url.origin) return json({ error: 'Invalid origin.' }, 403);
      } catch {
        return json({ error: 'Invalid origin.' }, 403);
      }
    }

    try {
      const endpoint = url.searchParams.get('endpoint') || url.pathname.slice('/api/'.length);
      if (request.method === 'GET' && endpoint === 'config') {
        return json({
          ready: isReady(),
          testMode: (env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_'),
          support: env.SUPPORT_EMAIL || '',
        });
      }
      if (request.method === 'POST' && endpoint === 'orders') return await createOrder();
      if (request.method === 'POST' && endpoint === 'verify') return await verifyPayment(request);
      if (request.method === 'POST' && endpoint === 'download') return await downloadGuide(request);
      return json({ error: 'Not found.' }, 404);
    } catch (error) {
      console.error('API request failed:', error.message);
      return json({ error: 'The request could not be completed. Please try again or contact support.' }, 502);
    }
  },
};
