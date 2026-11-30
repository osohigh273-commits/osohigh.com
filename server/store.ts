import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'private_data');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonFile<T>(filename: string, fallback: T): T {
  ensureDataDir();
  const fullPath = path.resolve(DATA_DIR, filename);
  if (!fullPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid data file path');
  }
  if (!fs.existsSync(fullPath)) {
    return fallback;
  }
  try {
    const raw = fs.readFileSync(fullPath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile<T>(filename: string, data: T): void {
  ensureDataDir();
  const fullPath = path.resolve(DATA_DIR, filename);
  if (!fullPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid data file path');
  }
  const tmpPath = `${fullPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, fullPath);
}

export interface MembershipRecord {
  uid: string;
  email: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'none';
  currentPeriodEnd?: string;
  updatedAt: string;
}

export interface LiveConfigRecord {
  owncastEmbedUrl: string;
  updatedAt: string;
}

export interface MediaAclRecord {
  storageKey: string;
  kind: 'audio' | 'video';
  accessLevel: 'member' | 'preview';
  title: string;
  updatedAt: string;
}

export function getAllMemberships(): Record<string, MembershipRecord> {
  return readJsonFile<Record<string, MembershipRecord>>('memberships.json', {});
}

export function getMembershipByUid(uid: string): MembershipRecord | null {
  const all = getAllMemberships();
  return all[uid] || null;
}

export function findMembershipByCustomerId(customerId: string): MembershipRecord | null {
  const all = getAllMemberships();
  for (const record of Object.values(all)) {
    if (record.stripeCustomerId === customerId) {
      return record;
    }
  }
  return null;
}

export function upsertMembership(record: MembershipRecord): void {
  const all = getAllMemberships();
  all[record.uid] = record;
  writeJsonFile('memberships.json', all);
}

export function isActiveMemberRecord(record: MembershipRecord | null): boolean {
  if (!record) return false;
  return record.status === 'active' || record.status === 'trialing';
}

export function getLiveConfig(): LiveConfigRecord {
  const stored = readJsonFile<LiveConfigRecord | null>('live-config.json', null);
  if (stored && stored.owncastEmbedUrl) {
    return stored;
  }
  return {
    owncastEmbedUrl: (process.env.OWNCAST_URL || '').trim(),
    updatedAt: stored?.updatedAt || '',
  };
}

export function saveLiveConfig(owncastEmbedUrl: string): LiveConfigRecord {
  const record: LiveConfigRecord = {
    owncastEmbedUrl: owncastEmbedUrl.trim(),
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile('live-config.json', record);
  return record;
}

export function getMediaAcl(storageKey: string): MediaAclRecord | null {
  const all = readJsonFile<Record<string, MediaAclRecord>>('media-acl.json', {});
  return all[storageKey] || null;
}

export function setMediaAcl(record: MediaAclRecord): void {
  const all = readJsonFile<Record<string, MediaAclRecord>>('media-acl.json', {});
  all[record.storageKey] = record;
  writeJsonFile('media-acl.json', all);
}

export function deleteMediaAcl(storageKey: string): void {
  const all = readJsonFile<Record<string, MediaAclRecord>>('media-acl.json', {});
  if (storageKey in all) {
    delete all[storageKey];
    writeJsonFile('media-acl.json', all);
  }
}

export function isSafeExternalHttpUrl(rawUrl: string): boolean {
  if (!rawUrl) return true;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
