import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const PORT = Number(process.env.PORT) || 3000;
const FREE_DELIVERY_THRESHOLD = 499;
const STANDARD_DELIVERY_FEE = 29;

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
}

interface PricedItemInput {
  productId: string;
  price: number;
  mrp: number;
  quantity: number;
}

function getRazorpayCredentials(): { keyId: string; keySecret: string; enabled: boolean } {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  return {
    keyId,
    keySecret,
    enabled: Boolean(keyId && keySecret),
  };
}

function computeOrderTotals(items: PricedItemInput[], rawCoupon?: string) {
  let subtotal = 0;
  let totalMrp = 0;

  for (const item of items) {
    const qty = Math.floor(Number(item.quantity));
    const price = Math.round(Number(item.price));
    const mrp = Math.max(price, Math.round(Number(item.mrp)));
    if (!Number.isFinite(qty) || qty < 1 || qty > 50 || !Number.isFinite(price) || price < 1 || price > 250_000) {
      throw new Error('Invalid order item pricing or quantity.');
    }
    subtotal += price * qty;
    totalMrp += mrp * qty;
  }

  const normalizedCoupon = typeof rawCoupon === 'string' ? rawCoupon.trim().toUpperCase() : '';
  let couponDiscount = 0;
  let couponCode: string | undefined;

  if (normalizedCoupon === 'NCE10') {
    couponDiscount = Math.min(150, Math.round(subtotal * 0.1));
    couponCode = 'NCE10';
  } else if (normalizedCoupon === 'FRESH50' && subtotal >= 299) {
    couponDiscount = 50;
    couponCode = 'FRESH50';
  } else if (normalizedCoupon === 'FREESHIP') {
    couponCode = 'FREESHIP';
  }

  const productDiscount = Math.max(0, totalMrp - subtotal);
  const deliveryCharge =
    couponCode === 'FREESHIP' || subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE;
  const finalAmount = Math.max(1, subtotal - couponDiscount + deliveryCharge);

  return {
    subtotal,
    totalMrp,
    productDiscount,
    couponDiscount,
    couponCode,
    deliveryCharge,
    finalAmount,
  };
}

async function verifyFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in first.' });
    return;
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 8192) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }

    const payload = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId) {
      res.status(401).json({ error: 'Could not verify authenticated user.' });
      return;
    }
    if (!user.emailVerified) {
      res.status(403).json({ error: 'Please verify your email address before placing online payments.' });
      return;
    }

    req.firebaseUser = {
      uid: user.localId,
      email: user.email || '',
      emailVerified: Boolean(user.emailVerified),
    };
    next();
  } catch {
    res.status(502).json({ error: 'Unable to reach authentication service. Please retry.' });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'nce-cart' });
  });

  app.get('/api/payments/config', (_req: Request, res: Response) => {
    const creds = getRazorpayCredentials();
    res.json({
      enabled: creds.enabled,
      keyId: creds.enabled ? creds.keyId : null,
      currency: 'INR',
      methods: ['UPI', 'Card', 'NetBanking', 'COD'],
    });
  });

  app.post('/api/orders/validate-totals', verifyFirebaseAuth, (req: AuthedRequest, res: Response) => {
    try {
      const items = Array.isArray(req.body?.items) ? (req.body.items as PricedItemInput[]) : [];
      if (items.length === 0 || items.length > 50) {
        res.status(400).json({ error: 'Order must include between 1 and 50 line items.' });
        return;
      }
      const totals = computeOrderTotals(items, req.body?.couponCode);
      res.json({
        uid: req.firebaseUser?.uid,
        ...totals,
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid order totals.' });
    }
  });

  app.post('/api/payments/razorpay/order', verifyFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const creds = getRazorpayCredentials();
    if (!creds.enabled) {
      res.status(503).json({
        error:
          'Online Razorpay checkout is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets, or choose Cash on Delivery.',
      });
      return;
    }

    try {
      const items = Array.isArray(req.body?.items) ? (req.body.items as PricedItemInput[]) : [];
      if (items.length === 0 || items.length > 50) {
        res.status(400).json({ error: 'Cart items are required to initiate payment.' });
        return;
      }

      const totals = computeOrderTotals(items, req.body?.couponCode);
      const amountPaise = Math.round(totals.finalAmount * 100);
      if (!Number.isFinite(amountPaise) || amountPaise < 100 || amountPaise > 25_000_000) {
        res.status(400).json({ error: 'Calculated payment amount is out of valid bounds.' });
        return;
      }

      const receipt = `NCE-${Date.now().toString(36).toUpperCase()}-${(req.firebaseUser?.uid || 'USR').slice(0, 6)}`;
      const basicAuth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');

      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            uid: req.firebaseUser?.uid || '',
            coupon: totals.couponCode || 'NONE',
          },
        }),
      });

      const rzpBody = (await rzpRes.json()) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string };
      };

      if (!rzpRes.ok || !rzpBody.id) {
        res.status(502).json({
          error: rzpBody.error?.description || 'Failed to create Razorpay payment order.',
        });
        return;
      }

      res.json({
        razorpayOrderId: rzpBody.id,
        amount: rzpBody.amount ?? amountPaise,
        currency: rzpBody.currency || 'INR',
        keyId: creds.keyId,
        totals,
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Payment order error.' });
    }
  });

  app.post('/api/payments/razorpay/verify', verifyFirebaseAuth, (req: AuthedRequest, res: Response) => {
    const creds = getRazorpayCredentials();
    if (!creds.enabled) {
      res.status(503).json({ error: 'Razorpay verification is not configured.' });
      return;
    }

    const razorpayOrderId =
      typeof req.body?.razorpay_order_id === 'string' ? req.body.razorpay_order_id.trim() : '';
    const razorpayPaymentId =
      typeof req.body?.razorpay_payment_id === 'string' ? req.body.razorpay_payment_id.trim() : '';
    const razorpaySignature =
      typeof req.body?.razorpay_signature === 'string' ? req.body.razorpay_signature.trim() : '';

    if (
      !/^[a-zA-Z0-9_-]{6,80}$/.test(razorpayOrderId) ||
      !/^[a-zA-Z0-9_-]{6,80}$/.test(razorpayPaymentId) ||
      !/^[a-fA-F0-9]{64}$/.test(razorpaySignature)
    ) {
      res.status(400).json({ error: 'Invalid Razorpay verification payload.' });
      return;
    }

    const expectedHex = crypto
      .createHmac('sha256', creds.keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    const providedBuf = Buffer.from(razorpaySignature.toLowerCase(), 'utf8');
    const expectedBuf = Buffer.from(expectedHex.toLowerCase(), 'utf8');

    if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      res.status(400).json({ error: 'Payment signature mismatch. Verification failed.' });
      return;
    }

    res.json({
      verified: true,
      razorpayOrderId,
      razorpayPaymentId,
    });
  });

  // Frontend middleware / static serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NCE CART server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
