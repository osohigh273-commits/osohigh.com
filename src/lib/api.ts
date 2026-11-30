import { auth } from './firebase';
import type { IntegrationStatus, MembershipStatus } from '../types/content';

async function getAuthHeaders(optional = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    if (optional) return {};
    throw new Error('Please sign in first.');
  }
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`;
    const err = new Error(message) as Error & { code?: string; status?: number };
    err.code = data?.code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function fetchMembershipStatus(sessionId?: string): Promise<MembershipStatus> {
  const headers = await getAuthHeaders();
  const qs = sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : '';
  const res = await fetch(`/api/membership/status${qs}`, { headers });
  return parseJsonResponse<MembershipStatus>(res);
}

export async function startStripeCheckout(): Promise<{ url: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/stripe/create-checkout-session', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
  return parseJsonResponse<{ url: string }>(res);
}

export async function openStripePortal(): Promise<{ url: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/stripe/create-portal-session', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
  return parseJsonResponse<{ url: string }>(res);
}

export async function requestSignedMediaUrl(params: {
  storageKey: string;
  kind: 'audio' | 'video';
  disposition: 'stream' | 'download';
  downloadName?: string;
}): Promise<{ url: string; expiresAt: string; ttlSeconds: number }> {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/media/sign', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<{ url: string; expiresAt: string; ttlSeconds: number }>(res);
}

export async function requestSignedVideoPlayback(params: {
  sourceType: 'cloudflare' | 'upload';
  cloudflareStreamUid?: string;
  storageKey?: string;
}): Promise<{ sourceType: 'cloudflare' | 'upload'; embedUrl?: string; streamUrl?: string; signed?: boolean }> {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/video/sign', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}

export async function fetchLiveAccess(): Promise<{ authorized: boolean; configured: boolean; embedUrl: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/live/access', { headers });
  return parseJsonResponse(res);
}

export async function uploadPublicImage(file: File): Promise<{ filename: string; url: string }> {
  const headers = await getAuthHeaders();
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/admin/upload/public-image', {
    method: 'POST',
    headers,
    body: form,
  });
  return parseJsonResponse(res);
}

export async function uploadPrivateAudio(
  file: File,
  meta: { title: string; accessLevel: 'member' | 'preview' }
): Promise<{ storageKey: string; formatLabel: string; sizeBytes: number }> {
  const headers = await getAuthHeaders();
  const form = new FormData();
  form.append('file', file);
  form.append('title', meta.title);
  form.append('accessLevel', meta.accessLevel);
  const res = await fetch('/api/admin/upload/private-audio', {
    method: 'POST',
    headers,
    body: form,
  });
  return parseJsonResponse(res);
}

export async function uploadPrivateVideo(
  file: File,
  meta: { title: string; accessLevel: 'member' | 'preview' }
): Promise<{ storageKey: string; sizeBytes: number }> {
  const headers = await getAuthHeaders();
  const form = new FormData();
  form.append('file', file);
  form.append('title', meta.title);
  form.append('accessLevel', meta.accessLevel);
  const res = await fetch('/api/admin/upload/private-video', {
    method: 'POST',
    headers,
    body: form,
  });
  return parseJsonResponse(res);
}

export async function syncMediaAcl(params: {
  storageKey: string;
  kind: 'audio' | 'video';
  accessLevel: 'member' | 'preview';
  title: string;
}): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/media-acl', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  await parseJsonResponse(res);
}

export async function deletePrivateMedia(kind: 'audio' | 'video', storageKey: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/admin/media/${kind}/${encodeURIComponent(storageKey)}`, {
    method: 'DELETE',
    headers,
  });
  await parseJsonResponse(res);
}

export async function fetchAdminLiveConfig(): Promise<{ owncastEmbedUrl: string; updatedAt: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/live-config', { headers });
  return parseJsonResponse(res);
}

export async function updateAdminLiveConfig(owncastEmbedUrl: string): Promise<{ owncastEmbedUrl: string; updatedAt: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/live-config', {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ owncastEmbedUrl }),
  });
  return parseJsonResponse(res);
}

export async function fetchAdminIntegrations(): Promise<IntegrationStatus> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/integrations', { headers });
  return parseJsonResponse(res);
}
