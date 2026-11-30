# Security Specification: Al-HUDA Pre-booking & Admin Console

## 1. Data Invariants
1. **Booking Creation Integrity**: Public users can ONLY create documents in `/bookings/{bookingDocId}`. Newly created public bookings MUST enforce `paymentStatus == 'pending'`, `deliveryStatus == 'pending'`, `notes == ''`, server timestamps (`createdAt == request.time`, `updatedAt == request.time`), positive `copies` (1..1000), valid 6-digit `pinCode`, optional validated `isDarulHudaStudent`/`campusId`/`campusName`, and strict schema keys.
2. **PII Isolation**: Public/unauthenticated users and non-admin signed-in users MUST NEVER be able to `get` or `list` `/bookings`. Only verified administrators in `/admins/{uid}` (or bootstrapped super-admin) can read, list, update, or delete bookings.
3. **Settings Integrity**: `/settings/{settingId}` is publicly readable (`get` and `list`) so the public wizard renders in real time, but strictly writable only by verified admins.
4. **Campus Directory Integrity**: `/campuses/{campusId}` allows public `get`/`list` ONLY for documents where `active == true`. Listing all campuses (including inactive) and creating, updating, reordering, or deleting campuses are strictly restricted to verified admins.
5. **Admin Escalation Prevention**: Regular users cannot write to `/admins` or `/adminInvites` to elevate themselves. Only existing admins can add/remove admins, except the bootstrapped primary owner (`irshadvayad01@gmail.com` with `email_verified == true`) or a user matching an existing `/adminInvites/{email}` document (with `email_verified == true`) initializing their own `/admins/{request.auth.uid}` profile.
6. **Counter Atomicity & Monotonicity**: `/counters/bookings` can only be initialized to `lastNumber == 1` or incremented by exactly `+1` by public users during booking creation. `/counters/campuses_seed` is strictly admin-only.
7. **Temporal Integrity**: `createdAt` is immutable on update; `updatedAt == request.time` on all admin updates to bookings and campuses.

## 2. The "Dirty Dozen" Payloads (Adversarial Test Vectors)
1. **Unauthenticated Booking Read**: Unauthenticated client calls `getDocs(collection(db, 'bookings'))` -> MUST return `PERMISSION_DENIED`.
2. **Unauthenticated Single Booking Get**: Unauthenticated client calls `getDoc(doc(db, 'bookings', 'any-id'))` -> MUST return `PERMISSION_DENIED`.
3. **Ghost Field Injection on Booking Create**: Public user sends valid booking plus `{ isVerified: true }` -> MUST return `PERMISSION_DENIED` (`hasOnly` check).
4. **Status Spoofing on Booking Create**: Public user creates booking with `paymentStatus: 'verified'` -> MUST return `PERMISSION_DENIED`.
5. **Timestamp Spoofing on Booking Create**: Public user sets `createdAt` to a past client timestamp -> MUST return `PERMISSION_DENIED`.
6. **Resource Poisoning via Oversized ID**: Public user tries to create `/bookings/<200-char-id>` -> MUST return `PERMISSION_DENIED` (`isValidId`).
7. **Invalid PIN Code Format**: Public user submits `pinCode: 'ABC123'` or `'12345'` -> MUST return `PERMISSION_DENIED`.
8. **Negative Copies / Total Amount**: Public user submits `copies: -5` or `totalAmount: -300` -> MUST return `PERMISSION_DENIED`.
9. **Public Settings Tampering**: Unauthenticated or non-admin user tries to update `/settings/pricing` -> MUST return `PERMISSION_DENIED`.
10. **Self-Promotion to Admin**: Non-admin authenticated user tries to create `/admins/{theirUid}` without an invite -> MUST return `PERMISSION_DENIED`.
11. **Unverified Admin Email Spoof**: User with unverified email matching bootstrapped admin attempts admin read -> MUST return `PERMISSION_DENIED`.
12. **Counter Tampering**: Public user tries to set `/counters/bookings` `lastNumber` backwards or by `+100` -> MUST return `PERMISSION_DENIED`.
13. **Public Campus Tampering**: Unauthenticated or non-admin user creates/modifies `/campuses/{id}` -> MUST return `PERMISSION_DENIED`.
14. **Unfiltered Campus List**: Public user queries `/campuses` without `where('active', '==', true)` -> MUST return `PERMISSION_DENIED`.
