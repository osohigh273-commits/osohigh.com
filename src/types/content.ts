export type NavSection = 'home' | 'music' | 'video' | 'live' | 'membership' | 'admin';

export interface SiteProfile {
  artistName: string;
  domain: string;
  tagline: string;
  bio: string;
  heroImageUrl: string;
  galleryImage1Url: string;
  galleryImage2Url: string;
  galleryImage3Url: string;
  galleryImage4Url: string;
  instagramUrl: string;
  youtubeUrl: string;
  xUrl: string;
  tiktokUrl: string;
  contactEmail: string;
  isLiveNow: boolean;
  liveHeadline: string;
}

export const OSOHIGH_UPLOADED_ART = {
  heroHowCouldI:
    '/assets/aistudio/IMG_0710-that-says-how-could-i-lets-go-trippy-on-this-one-a_f3e22cef.jpg',
  zbcNeonAlley:
    '/assets/aistudio/gallery_image_20261101_002002-change-these-to-say-osohigh-make-the-zooted-booted-and-colluded-make-a_7a90d087.jpg',
  oldMoves:
    '/assets/aistudio/image_20261101_004223-do-a-white-t-shirt-put-a-mustache-say-old-moves-on-the-use-the-same-font-that_b5739883.jpg',
  allergicToTheFake:
    '/assets/aistudio/ChatGPT_Image_Jul_25__2026__12_33_18_AM_6cf2aa55.png',
  osodarulerEmblem:
    '/assets/aistudio/image_20261007_223956_d01b4c9a.jpg',
} as const;

export const DEFAULT_SITE_PROFILE: SiteProfile = {
  artistName: 'osohigh',
  domain: 'osohigh.com',
  tagline: '',
  bio: '',
  heroImageUrl: OSOHIGH_UPLOADED_ART.heroHowCouldI,
  galleryImage1Url: OSOHIGH_UPLOADED_ART.zbcNeonAlley,
  galleryImage2Url: OSOHIGH_UPLOADED_ART.oldMoves,
  galleryImage3Url: OSOHIGH_UPLOADED_ART.allergicToTheFake,
  galleryImage4Url: OSOHIGH_UPLOADED_ART.osodarulerEmblem,
  instagramUrl: '',
  youtubeUrl: '',
  xUrl: '',
  tiktokUrl: '',
  contactEmail: '',
  isLiveNow: false,
  liveHeadline: '',
};

export interface TrackItem {
  id: string;
  title: string;
  releaseTitle: string;
  releaseYear: string;
  trackNumber: number;
  duration: string;
  formatLabel: string;
  coverUrl: string;
  storageKey: string;
  accessLevel: 'member' | 'preview';
  published: boolean;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VideoItem {
  id: string;
  title: string;
  description: string;
  duration: string;
  releaseDate: string;
  thumbnailUrl: string;
  sourceType: 'cloudflare' | 'upload';
  cloudflareStreamUid: string;
  storageKey: string;
  accessLevel: 'member' | 'preview';
  published: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveEventItem {
  id: string;
  title: string;
  description: string;
  scheduledFor: string;
  status: 'scheduled' | 'live' | 'ended';
  published: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MembershipStatus {
  isMember: boolean;
  isAdmin: boolean;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'none';
  currentPeriodEnd: string | null;
  hasBillingPortal: boolean;
  stripeConfigured: boolean;
}

export interface IntegrationStatus {
  adminEmail: string;
  stripeConfigured: boolean;
  stripeWebhookConfigured: boolean;
  stripePriceConfigured: boolean;
  cloudflareStreamConfigured: boolean;
  owncastConfigured: boolean;
}

export const BLUEPRINT_LIMITS = {
  artistName: 120,
  domain: 120,
  tagline: 240,
  bio: 4000,
  imageUrl: 500,
  socialUrl: 300,
  email: 200,
  liveHeadline: 200,
  title: 160,
  releaseTitle: 160,
  releaseYear: 16,
  duration: 20,
  formatLabel: 40,
  storageKey: 200,
  notes: 1000,
  videoDescription: 1500,
  cloudflareUid: 120,
  scheduledFor: 64,
  eventDescription: 1000,
} as const;

export function clipString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/api/assets/public/') || url.startsWith('/assets/aistudio/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
