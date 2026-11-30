import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const PRIVATE_AUDIO_DIR = path.resolve(process.cwd(), 'private_media', 'audio');
export const PRIVATE_VIDEO_DIR = path.resolve(process.cwd(), 'private_media', 'video');
export const PUBLIC_ASSETS_DIR = path.resolve(process.cwd(), 'public_assets');

export function ensureMediaDirs() {
  for (const dir of [PRIVATE_AUDIO_DIR, PRIVATE_VIDEO_DIR, PUBLIC_ASSETS_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

const SAFE_KEY_REGEX = /^[a-zA-Z0-9._-]+$/;

// Ephemeral per-process fallback secret if MEDIA_SIGNING_SECRET is unset
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.MEDIA_SIGNING_SECRET?.trim() || EPHEMERAL_SECRET;
}

export interface SignedMediaPayload {
  storageKey: string;
  kind: 'audio' | 'video';
  disposition: 'stream' | 'download';
  uid: string;
  downloadName?: string;
  exp: number;
}

export function isSafeStorageKey(key: string): boolean {
  return typeof key === 'string' && key.length >= 1 && key.length <= 200 && SAFE_KEY_REGEX.test(key) && !key.includes('..');
}

export function resolveConfinedPath(baseDir: string, filename: string): string | null {
  if (!isSafeStorageKey(filename)) {
    return null;
  }
  const normalizedBase = path.resolve(baseDir);
  const resolved = path.resolve(normalizedBase, filename);
  if (!resolved.startsWith(normalizedBase + path.sep)) {
    return null;
  }
  return resolved;
}

export function signMediaToken(
  payload: Omit<SignedMediaPayload, 'exp'>,
  expiresInSeconds = 900
): { token: string; expiresAt: string } {
  const exp = Date.now() + expiresInSeconds * 1000;
  const fullPayload: SignedMediaPayload = { ...payload, exp };
  const payloadB64 = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifyMediaToken(token: string): SignedMediaPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SignedMediaPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    if (!isSafeStorageKey(parsed.storageKey)) {
      return null;
    }
    if (parsed.kind !== 'audio' && parsed.kind !== 'video') {
      return null;
    }
    if (parsed.disposition !== 'stream' && parsed.disposition !== 'download') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function signCloudflareStreamToken(videoUid: string, expiresInSeconds = 3600): string | null {
  const keyId = process.env.CLOUDFLARE_STREAM_SIGNING_KEY_ID?.trim();
  const rawPem = process.env.CLOUDFLARE_STREAM_SIGNING_KEY_PEM?.trim();
  if (!keyId || !rawPem) {
    return null;
  }
  const pem = rawPem.includes('-----BEGIN')
    ? rawPem.replace(/\\n/g, '\n')
    : Buffer.from(rawPem, 'base64').toString('utf8');

  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: keyId }), 'utf8').toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);
  const claims = Buffer.from(
    JSON.stringify({
      sub: videoUid,
      kid: keyId,
      exp: nowSec + expiresInSeconds,
      nbf: nowSec - 30,
      accessRules: [{ type: 'any', action: 'allow' }],
    }),
    'utf8'
  ).toString('base64url');

  const signingInput = `${header}.${claims}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(pem).toString('base64url');
  return `${signingInput}.${signature}`;
}
