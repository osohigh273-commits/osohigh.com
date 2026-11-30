# Security Specification & Payload-First TDD — O-S-O-H-I-G-H (osohigh.com)

## 1. Data Invariants
1. **Strict Default-Deny**: All undefined collections and documents return `PERMISSION_DENIED`.
2. **Admin-Only Catalog & Profile Mutations**: Only the verified artist admin (`osohigh273@gmail.com` with `email_verified == true` or verified admin doc) can create, update, or delete `siteProfile`, `tracks`, `videos`, or `liveEvents`.
3. **Zero Public Media URLs**: Audio/video download paths are never stored as public URLs in Firestore. `tracks` and `videos` only store opaque server `storageKey` or `cloudflareStreamUid` identifiers; signed expiring URLs are minted server-side only after verifying Firebase Auth ID token + membership status.
4. **PII Isolation**: `users/{userId}` documents contain `email` and are strictly restricted to `isOwner(userId)` or `isAdmin()`. Blanket `list` on `users` is denied for non-admins.
5. **No Self-Assigned Roles or Billing Bypass**: `users/{userId}` schema strictly forbids any `role`, `isAdmin`, or `subscriptionStatus` keys via `hasOnly(...)`.
6. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on every write.
7. **Secure List Queries**: Public `list` queries on `tracks`, `videos`, and `liveEvents` strictly enforce `resource.data.published == true` (or verified bootstrap admin) with zero `get()`/`exists()` calls inside `allow list`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Create**: `{ uid: "u1", email: "a@b.com", isAdmin: true, createdAt: NOW, updatedAt: NOW }` -> DENIED (`hasOnly` blocks `isAdmin`).
2. **Identity Spoofing on User Create**: Auth UID `"u1"` attempts to create `/users/u2` or set `uid: "u2"` -> DENIED (`userId == request.auth.uid && incoming().uid == request.auth.uid`).
3. **PII Cross-Read Attack**: Auth UID `"u1"` attempts `get` on `/users/u2` -> DENIED (`isOwner` fails).
4. **Unverified Admin Email Spoof**: User with email `osohigh273@gmail.com` and `email_verified: false` attempts to write `/tracks/t1` -> DENIED (`email_verified == true` check fails).
5. **Non-Admin Track Publish**: Standard signed-in user attempts to create `/tracks/t1` -> DENIED (`isAdmin()` fails).
6. **ID Poisoning Attack**: Admin attempts to create `/tracks/../../etc/passwd` or 500-char ID -> DENIED (`isValidId()` regex + 128-char cap).
7. **Denial-of-Wallet Oversized String**: Admin attempts to set `bio` to 50,000 chars on `/siteProfile/main` -> DENIED (`bio.size() <= 4000`).
8. **Immutable Timestamp Tampering**: User attempts to modify `createdAt` on `/users/u1` update -> DENIED (`incoming().createdAt == existing().createdAt`).
9. **Client-Spoofed Timestamp**: User submits a backdated `updatedAt` timestamp instead of `serverTimestamp()` -> DENIED (`incoming().updatedAt == request.time`).
10. **Invalid Enum Value Poisoning**: Admin attempts to create `/tracks/t1` with `accessLevel: "public_free_all"` -> DENIED (`accessLevel in ['member', 'preview']`).
11. **Draft Track Scraping via List**: Anonymous visitor attempts `list` on `/tracks` without `where('published', '==', true)` when unpublished drafts exist -> DENIED (`resource.data.published == true`).
12. **Admin Registry Escalation**: Standard signed-in user attempts to create `/admins/{theirUid}` -> DENIED (only `isBootstrapAdmin()` can write `/admins`).
