import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import Stripe from 'stripe';
import { createServer as createViteServer } from 'vite';
import {
  ADMIN_EMAIL,
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './server/auth.ts';
import {
  ensureMediaDirs,
  isSafeStorageKey,
  PRIVATE_AUDIO_DIR,
  PRIVATE_VIDEO_DIR,
  PUBLIC_ASSETS_DIR,
  resolveConfinedPath,
  signCloudflareStreamToken,
  signMediaToken,
  verifyMediaToken,
} from './server/mediaSigning.ts';
import {
  deleteMediaAcl,
  findMembershipByCustomerId,
  getLiveConfig,
  getMediaAcl,
  getMembershipByUid,
  isActiveMemberRecord,
  isSafeExternalHttpUrl,
  saveLiveConfig,
  setMediaAcl,
  upsertMembership,
} from './server/store.ts';

ensureMediaDirs();

const app = express();
app.set('trust proxy', 1);

const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
const stripePriceId = process.env.STRIPE_PRICE_ID?.trim() || '';
const stripe = stripeSecretKey ? new Stripe(stripeSecretKey) : null;

function getAppOrigin(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && isSafeExternalHttpUrl(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

function mapStripeStatus(status?: string): 'active' | 'trialing' | 'past_due' | 'canceled' | 'none' {
  switch (status) {
    case 'active':
      return 'active';
    case 'trialing':
      return 'trialing';
    case 'past_due':
    case 'unpaid':
      return 'past_due';
    case 'canceled':
    case 'incomplete_expired':
      return 'canceled';
    default:
      return 'none';
  }
}

// ---------------------------------------------------------------------------
// 1. Stripe Webhook — MUST be mounted with raw body BEFORE express.json()
// ---------------------------------------------------------------------------
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!stripe || !stripeWebhookSecret) {
    res.status(503).json({ error: 'Stripe webhook is not configured.' });
    return;
  }

  const sig = req.headers['stripe-signature'];
  if (!sig || typeof sig !== 'string') {
    res.status(400).json({ error: 'Missing stripe-signature header.' });
    return;
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, stripeWebhookSecret);
  } catch (err) {
    console.error('Stripe webhook signature verification failed:', err);
    res.status(400).json({ error: 'Invalid Stripe signature.' });
    return;
  }

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const uid = session.metadata?.firebaseUid || session.client_reference_id;
      const email = session.customer_details?.email || session.metadata?.email || '';
      const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
      const subscriptionId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;

      if (uid) {
        upsertMembership({
          uid,
          email,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          status: 'active',
          updatedAt: new Date().toISOString(),
        });
      }
    } else if (
      event.type === 'customer.subscription.created' ||
      event.type === 'customer.subscription.updated' ||
      event.type === 'customer.subscription.deleted'
    ) {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id;
      const existing =
        (subscription.metadata?.firebaseUid ? getMembershipByUid(subscription.metadata.firebaseUid) : null) ||
        findMembershipByCustomerId(customerId);

      const uid = subscription.metadata?.firebaseUid || existing?.uid;
      if (uid) {
        const periodEndUnix = subscription.items?.data?.[0]?.current_period_end;
        upsertMembership({
          uid,
          email: existing?.email || subscription.metadata?.email || '',
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscription.id,
          status: mapStripeStatus(subscription.status),
          currentPeriodEnd: periodEndUnix ? new Date(periodEndUnix * 1000).toISOString() : existing?.currentPeriodEnd,
          updatedAt: new Date().toISOString(),
        });
      }
    } else if (event.type === 'invoice.payment_failed') {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
      if (customerId) {
        const existing = findMembershipByCustomerId(customerId);
        if (existing) {
          upsertMembership({
            ...existing,
            status: 'past_due',
            updatedAt: new Date().toISOString(),
          });
        }
      }
    }
  } catch (err) {
    console.error('Error processing Stripe webhook:', err);
    res.status(500).json({ error: 'Webhook processing error.' });
    return;
  }

  res.json({ received: true });
});

app.use(express.json({ limit: '2mb' }));

// ---------------------------------------------------------------------------
// 2. Membership & Stripe Billing Routes
// ---------------------------------------------------------------------------
app.get('/api/membership/status', requireAuth, async (req: AuthRequest, res) => {
  const uid = req.user!.uid;
  const isAdmin = Boolean(req.isAdmin);
  let record = getMembershipByUid(uid);

  // Optionally reconcile immediately after Stripe Checkout redirect
  const sessionId = typeof req.query.session_id === 'string' ? req.query.session_id.trim() : '';
  if (stripe && sessionId && sessionId.startsWith('cs_')) {
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ['subscription'],
      });
      const sessionUid = session.metadata?.firebaseUid || session.client_reference_id;
      if (sessionUid === uid && (session.payment_status === 'paid' || session.status === 'complete')) {
        const subObj = typeof session.subscription === 'object' && session.subscription ? session.subscription : null;
        const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
        const periodEndUnix = subObj?.items?.data?.[0]?.current_period_end;
        upsertMembership({
          uid,
          email: req.user?.email || session.customer_details?.email || '',
          stripeCustomerId: customerId,
          stripeSubscriptionId: subObj?.id || (typeof session.subscription === 'string' ? session.subscription : undefined),
          status: subObj ? mapStripeStatus(subObj.status) : 'active',
          currentPeriodEnd: periodEndUnix ? new Date(periodEndUnix * 1000).toISOString() : undefined,
          updatedAt: new Date().toISOString(),
        });
        record = getMembershipByUid(uid);
      }
    } catch (err) {
      console.error('Failed to verify checkout session:', err);
    }
  }

  const isMember = isAdmin || isActiveMemberRecord(record);
  res.json({
    isMember,
    isAdmin,
    status: isAdmin ? 'active' : record?.status || 'none',
    currentPeriodEnd: record?.currentPeriodEnd || null,
    hasBillingPortal: Boolean(stripe && record?.stripeCustomerId),
    stripeConfigured: Boolean(stripe),
  });
});

app.post('/api/stripe/create-checkout-session', requireAuth, async (req: AuthRequest, res) => {
  if (!stripe) {
    res.status(503).json({
      code: 'STRIPE_NOT_CONFIGURED',
      error: 'Stripe checkout is not configured yet. Add STRIPE_SECRET_KEY in environment secrets to enable live $5.99/mo billing.',
    });
    return;
  }

  const uid = req.user!.uid;
  const email = req.user?.email || '';
  const origin = getAppOrigin(req);
  const existing = getMembershipByUid(uid);

  try {
    const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = stripePriceId
      ? { price: stripePriceId, quantity: 1 }
      : {
          price_data: {
            currency: 'usd',
            unit_amount: 599,
            recurring: { interval: 'month' },
            product_data: {
              name: 'osohigh Direct Membership',
              description: "This month's releases, private lossless/MP3 downloads, gated videos, and members-only live streams on osohigh.com.",
            },
          },
          quantity: 1,
        };

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      client_reference_id: uid,
      customer: existing?.stripeCustomerId || undefined,
      customer_email: existing?.stripeCustomerId ? undefined : email || undefined,
      line_items: [lineItem],
      metadata: { firebaseUid: uid, email },
      subscription_data: {
        metadata: { firebaseUid: uid, email },
      },
      success_url: `${origin}/?tab=membership&checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?tab=membership&checkout=canceled`,
      allow_promotion_codes: true,
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error('Stripe checkout creation failed:', err);
    res.status(500).json({ error: 'Unable to start checkout right now. Please verify your Stripe configuration.' });
  }
});

app.post('/api/stripe/create-portal-session', requireAuth, async (req: AuthRequest, res) => {
  if (!stripe) {
    res.status(503).json({ error: 'Stripe billing portal is not configured.' });
    return;
  }
  const existing = getMembershipByUid(req.user!.uid);
  if (!existing?.stripeCustomerId) {
    res.status(404).json({ error: 'No Stripe billing account found for this user.' });
    return;
  }

  try {
    const origin = getAppOrigin(req);
    const portal = await stripe.billingPortal.sessions.create({
      customer: existing.stripeCustomerId,
      return_url: `${origin}/?tab=membership`,
    });
    res.json({ url: portal.url });
  } catch (err) {
    console.error('Stripe billing portal creation failed:', err);
    res.status(500).json({ error: 'Unable to open Stripe Customer Portal.' });
  }
});

// ---------------------------------------------------------------------------
// 3. Admin Upload Endpoints (Private Audio/Video + Public Art/Photos)
// ---------------------------------------------------------------------------
function makeUniqueSafeFilename(originalName: string, prefix: string): string {
  const rawExt = path.extname(originalName || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
  const ext = rawExt && rawExt.length <= 10 ? rawExt : '';
  const id = crypto.randomBytes(12).toString('hex');
  return `${prefix}-${Date.now()}-${id}${ext}`;
}

const publicImageUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, PUBLIC_ASSETS_DIR),
    filename: (_req, file, cb) => cb(null, makeUniqueSafeFilename(file.originalname, 'img')),
  }),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, WebP, or AVIF images are allowed.'));
    }
  },
});

const privateAudioUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, PRIVATE_AUDIO_DIR),
    filename: (_req, file, cb) => cb(null, makeUniqueSafeFilename(file.originalname, 'trk')),
  }),
  limits: { fileSize: 120 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/x-wav',
      'audio/wave',
      'audio/flac',
      'audio/x-flac',
      'audio/mp4',
      'audio/x-m4a',
      'audio/ogg',
      'audio/aac',
    ];
    const ext = path.extname(file.originalname || '').toLowerCase();
    const allowedExts = ['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.aac'];
    if (allowed.includes(file.mimetype) || allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only MP3, WAV, FLAC, M4A, OGG, or AAC audio files are allowed.'));
    }
  },
});

const privateVideoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, PRIVATE_VIDEO_DIR),
    filename: (_req, file, cb) => cb(null, makeUniqueSafeFilename(file.originalname, 'vid')),
  }),
  limits: { fileSize: 300 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['video/mp4', 'video/webm', 'video/quicktime'];
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (allowed.includes(file.mimetype) || ['.mp4', '.webm', '.mov'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only MP4, WebM, or MOV video files are allowed.'));
    }
  },
});

app.post('/api/admin/upload/public-image', requireAdmin, (req, res) => {
  publicImageUpload.single('file')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Image upload failed.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No image file provided.' });
      return;
    }
    res.json({
      filename: req.file.filename,
      url: `/api/assets/public/${encodeURIComponent(req.file.filename)}`,
    });
  });
});

app.get('/api/assets/public/:filename', (req, res) => {
  const filename = req.params.filename;
  const resolved = resolveConfinedPath(PUBLIC_ASSETS_DIR, filename);
  if (!resolved || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Asset not found.' });
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(resolved);
});

app.post('/api/admin/upload/private-audio', requireAdmin, (req, res) => {
  privateAudioUpload.single('file')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Audio upload failed.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No audio file provided.' });
      return;
    }
    const ext = path.extname(req.file.originalname || '').replace('.', '').toUpperCase() || 'AUDIO';
    const accessLevel = req.body?.accessLevel === 'preview' ? 'preview' : 'member';
    const title = typeof req.body?.title === 'string' ? req.body.title.slice(0, 160) : req.file.originalname;

    setMediaAcl({
      storageKey: req.file.filename,
      kind: 'audio',
      accessLevel,
      title,
      updatedAt: new Date().toISOString(),
    });

    res.json({
      storageKey: req.file.filename,
      formatLabel: ext,
      sizeBytes: req.file.size,
    });
  });
});

app.post('/api/admin/upload/private-video', requireAdmin, (req, res) => {
  privateVideoUpload.single('file')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Video upload failed.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No video file provided.' });
      return;
    }
    const accessLevel = req.body?.accessLevel === 'preview' ? 'preview' : 'member';
    const title = typeof req.body?.title === 'string' ? req.body.title.slice(0, 160) : req.file.originalname;

    setMediaAcl({
      storageKey: req.file.filename,
      kind: 'video',
      accessLevel,
      title,
      updatedAt: new Date().toISOString(),
    });

    res.json({
      storageKey: req.file.filename,
      sizeBytes: req.file.size,
    });
  });
});

app.post('/api/admin/media-acl', requireAdmin, (req, res) => {
  const { storageKey, kind, accessLevel, title } = req.body || {};
  if (!isSafeStorageKey(storageKey) || (kind !== 'audio' && kind !== 'video')) {
    res.status(400).json({ error: 'Invalid media metadata.' });
    return;
  }
  setMediaAcl({
    storageKey,
    kind,
    accessLevel: accessLevel === 'preview' ? 'preview' : 'member',
    title: typeof title === 'string' ? title.slice(0, 160) : storageKey,
    updatedAt: new Date().toISOString(),
  });
  res.json({ ok: true });
});

app.delete('/api/admin/media/:kind/:storageKey', requireAdmin, (req, res) => {
  const kind = req.params.kind === 'video' ? 'video' : req.params.kind === 'audio' ? 'audio' : null;
  const storageKey = req.params.storageKey;
  if (!kind || !isSafeStorageKey(storageKey)) {
    res.status(400).json({ error: 'Invalid media identifier.' });
    return;
  }
  const baseDir = kind === 'audio' ? PRIVATE_AUDIO_DIR : PRIVATE_VIDEO_DIR;
  const resolved = resolveConfinedPath(baseDir, storageKey);
  if (resolved && fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
  deleteMediaAcl(storageKey);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 4. Signed Expiring Media Links (Private Storage — Zero Public MP3 URLs)
// ---------------------------------------------------------------------------
function getAudioMimeType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case '.mp3':
      return 'audio/mpeg';
    case '.wav':
      return 'audio/wav';
    case '.flac':
      return 'audio/flac';
    case '.m4a':
      return 'audio/mp4';
    case '.ogg':
      return 'audio/ogg';
    case '.aac':
      return 'audio/aac';
    case '.mp4':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.mov':
      return 'video/quicktime';
    default:
      return 'application/octet-stream';
  }
}

app.post('/api/media/sign', optionalAuth, (req: AuthRequest, res) => {
  const { storageKey, kind, disposition, downloadName } = req.body || {};
  if (!isSafeStorageKey(storageKey) || (kind !== 'audio' && kind !== 'video')) {
    res.status(400).json({ error: 'Invalid media request.' });
    return;
  }
  const requestedDisposition: 'stream' | 'download' = disposition === 'download' ? 'download' : 'stream';

  const baseDir = kind === 'audio' ? PRIVATE_AUDIO_DIR : PRIVATE_VIDEO_DIR;
  const resolved = resolveConfinedPath(baseDir, storageKey);
  if (!resolved || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Audio or video file not found in private storage.' });
    return;
  }

  // Authoritative server-side ACL check (default: member-only!)
  const acl = getMediaAcl(storageKey);
  const isPreviewAllowed = acl?.accessLevel === 'preview' && requestedDisposition === 'stream';

  const uid = req.user?.uid || '';
  const isAdmin = Boolean(req.isAdmin);
  const membership = uid ? getMembershipByUid(uid) : null;
  const hasMemberAccess = isAdmin || isActiveMemberRecord(membership);

  if (!hasMemberAccess && !isPreviewAllowed) {
    res.status(403).json({
      code: 'MEMBERSHIP_REQUIRED',
      error: "Active osohigh membership ($5.99/mo) is required to stream or download this month's releases.",
    });
    return;
  }

  const ttlSeconds = requestedDisposition === 'download' ? 300 : 900; // 5 min download, 15 min stream
  const safeName =
    typeof downloadName === 'string' && downloadName.trim()
      ? downloadName.trim().replace(/[^a-zA-Z0-9 ._-]/g, '').slice(0, 120)
      : acl?.title?.replace(/[^a-zA-Z0-9 ._-]/g, '').slice(0, 120) || 'osohigh-track';

  const { token, expiresAt } = signMediaToken(
    {
      storageKey,
      kind,
      disposition: requestedDisposition,
      uid: uid || 'preview',
      downloadName: safeName,
    },
    ttlSeconds
  );

  const route = requestedDisposition === 'download' ? 'download' : 'stream';
  res.json({
    url: `/api/media/${route}/${encodeURIComponent(token)}`,
    expiresAt,
    ttlSeconds,
  });
});

function serveSignedPrivateMedia(expectedDisposition: 'stream' | 'download') {
  return (req: express.Request, res: express.Response) => {
    const payload = verifyMediaToken(req.params.token);
    if (!payload || payload.disposition !== expectedDisposition) {
      res.status(403).json({ error: 'Signed link is invalid or has expired.' });
      return;
    }

    const baseDir = payload.kind === 'audio' ? PRIVATE_AUDIO_DIR : PRIVATE_VIDEO_DIR;
    const resolved = resolveConfinedPath(baseDir, payload.storageKey);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }

    const stat = fs.statSync(resolved);
    const mimeType = getAudioMimeType(resolved);
    const ext = path.extname(resolved);

    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (expectedDisposition === 'download') {
      const filename = `${payload.downloadName || 'osohigh-release'}${ext}`;
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', stat.size);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      fs.createReadStream(resolved).pipe(res);
      return;
    }

    // Stream with HTTP Range support for audio/video scrubbing
    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
      if (isNaN(start) || isNaN(end) || start > end || start >= stat.size) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Length', end - start + 1);
      res.setHeader('Content-Type', mimeType);
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Content-Type', mimeType);
    fs.createReadStream(resolved).pipe(res);
  };
}

app.get('/api/media/stream/:token', serveSignedPrivateMedia('stream'));
app.get('/api/media/download/:token', serveSignedPrivateMedia('download'));

// ---------------------------------------------------------------------------
// 5. Gated Video (Cloudflare Stream Signed Token + Private Upload Fallback)
// ---------------------------------------------------------------------------
app.post('/api/video/sign', optionalAuth, (req: AuthRequest, res) => {
  const { sourceType, cloudflareStreamUid, storageKey } = req.body || {};
  const uid = req.user?.uid || '';
  const isAdmin = Boolean(req.isAdmin);
  const membership = uid ? getMembershipByUid(uid) : null;
  const hasMemberAccess = isAdmin || isActiveMemberRecord(membership);

  if (sourceType === 'upload') {
    if (!isSafeStorageKey(storageKey)) {
      res.status(400).json({ error: 'Invalid video asset key.' });
      return;
    }
    const acl = getMediaAcl(storageKey);
    const isPreviewAllowed = acl?.accessLevel === 'preview';
    if (!hasMemberAccess && !isPreviewAllowed) {
      res.status(403).json({ code: 'MEMBERSHIP_REQUIRED', error: 'Membership required to watch this video.' });
      return;
    }
    const resolved = resolveConfinedPath(PRIVATE_VIDEO_DIR, storageKey);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Video file not found in private storage.' });
      return;
    }
    const { token, expiresAt } = signMediaToken(
      { storageKey, kind: 'video', disposition: 'stream', uid: uid || 'preview' },
      1800
    );
    res.json({
      sourceType: 'upload',
      streamUrl: `/api/media/stream/${encodeURIComponent(token)}`,
      expiresAt,
    });
    return;
  }

  if (sourceType === 'cloudflare') {
    if (!hasMemberAccess) {
      res.status(403).json({ code: 'MEMBERSHIP_REQUIRED', error: 'Active membership required to watch gated video.' });
      return;
    }
    if (typeof cloudflareStreamUid !== 'string' || !/^[a-zA-Z0-9_-]{8,120}$/.test(cloudflareStreamUid)) {
      res.status(400).json({ error: 'Invalid Cloudflare Stream video UID.' });
      return;
    }

    const signedToken = signCloudflareStreamToken(cloudflareStreamUid, 3600);
    const subdomain = process.env.CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN?.trim();
    const baseHost = subdomain
      ? `https://customer-${subdomain.replace(/^customer-/, '').replace(/\.cloudflarestream\.com$/, '')}.cloudflarestream.com`
      : 'https://iframe.videodelivery.net';

    const playbackTokenOrId = signedToken || cloudflareStreamUid;
    res.json({
      sourceType: 'cloudflare',
      signed: Boolean(signedToken),
      embedUrl: `${baseHost}/${encodeURIComponent(playbackTokenOrId)}/iframe`,
    });
    return;
  }

  res.status(400).json({ error: 'Unsupported video source type.' });
});

// ---------------------------------------------------------------------------
// 6. Members-Only Owncast Live Stream Gating & Admin Config
// ---------------------------------------------------------------------------
app.get('/api/live/access', requireAuth, (req: AuthRequest, res) => {
  const uid = req.user!.uid;
  const isAdmin = Boolean(req.isAdmin);
  const membership = getMembershipByUid(uid);
  const hasMemberAccess = isAdmin || isActiveMemberRecord(membership);

  if (!hasMemberAccess) {
    res.status(403).json({
      authorized: false,
      code: 'MEMBERSHIP_REQUIRED',
      error: 'Live broadcasts are members-only ($5.99/mo).',
    });
    return;
  }

  const config = getLiveConfig();
  const embedUrl = config.owncastEmbedUrl;
  if (!embedUrl || !isSafeExternalHttpUrl(embedUrl)) {
    res.json({ authorized: true, configured: false, embedUrl: '' });
    return;
  }

  // Normalize standard Owncast URL to /embed/video if user pasted root URL
  let normalizedEmbed = embedUrl.replace(/\/+$/, '');
  if (!normalizedEmbed.includes('/embed/')) {
    normalizedEmbed = `${normalizedEmbed}/embed/video`;
  }

  res.json({
    authorized: true,
    configured: true,
    embedUrl: normalizedEmbed,
  });
});

app.get('/api/admin/live-config', requireAdmin, (_req, res) => {
  res.json(getLiveConfig());
});

app.put('/api/admin/live-config', requireAdmin, (req, res) => {
  const owncastEmbedUrl = typeof req.body?.owncastEmbedUrl === 'string' ? req.body.owncastEmbedUrl.trim() : '';
  if (owncastEmbedUrl && !isSafeExternalHttpUrl(owncastEmbedUrl)) {
    res.status(400).json({ error: 'Owncast URL must start with https:// or http://.' });
    return;
  }
  const saved = saveLiveConfig(owncastEmbedUrl);
  res.json(saved);
});

app.get('/api/admin/integrations', requireAdmin, (_req, res) => {
  const liveCfg = getLiveConfig();
  res.json({
    adminEmail: ADMIN_EMAIL,
    stripeConfigured: Boolean(stripe),
    stripeWebhookConfigured: Boolean(stripeWebhookSecret),
    stripePriceConfigured: Boolean(stripePriceId),
    cloudflareStreamConfigured: Boolean(
      process.env.CLOUDFLARE_STREAM_SIGNING_KEY_ID?.trim() && process.env.CLOUDFLARE_STREAM_SIGNING_KEY_PEM?.trim()
    ),
    owncastConfigured: Boolean(liveCfg.owncastEmbedUrl),
  });
});

// ---------------------------------------------------------------------------
// 7. Vite Dev / Static Production Serving on Port 3000
// ---------------------------------------------------------------------------
async function startServer() {
  const PORT = 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`O-S-O-H-I-G-H server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
