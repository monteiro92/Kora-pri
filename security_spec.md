# ZUNET Firestore Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants & Relationship Mapping

1. **Master Source of Truth — Users & PII Isolation**:
   - `/users/{userId}` stores only non-PII metadata (`uid`, `displayName`, `role`, `cityId`, optional `storeId`, `createdAt`, `updatedAt`).
   - `/users/{userId}/private/{docId}` isolates PII (`email`, `phone`, `neighborhood`). Readable and writable strictly by `isOwner(userId)` or `isAdmin()`.
   - Self-registration forces `role == 'cliente'`. Non-admins can never self-elevate `role` to `'admin'` or `'lojista'`.
2. **Trusted Admin Lookup**:
   - `/admins/{userId}` is the trusted RBAC table; `isAdmin()` checks `request.auth.token.email_verified == true` AND either `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or verified bootstrap admin email (`kaciomtplay@gmail.com` / `kaciomt@gmail.com`).
3. **Stores & Master Gate**:
   - `/stores/{storeId}` public documents can only be created with `ownerId == request.auth.uid`, `status == 'em_analise'`, `verified == false`, `plan == 'gratis'`, `reviewCount == 0`.
   - Store owners can only update safe storefront fields (`name`, `initials`, `neighborhood`, `categoryLabel`, `isOpen`, `freeDelivery`, `etaText`, `updatedAt`); only admins can approve `status`, toggle `verified`, or change `plan`.
   - Subcollections `/stores/{storeId}/private/{docId}`, `/stores/{storeId}/services/{serviceId}`, and `/stores/{storeId}/products/{productId}` enforce the **Master Gate** (`get(/databases/$(database)/documents/stores/$(storeId)).data.ownerId == request.auth.uid`) on writes.
4. **Orders & Terminal State Locking**:
   - `/orders/{orderId}` can only be created by a verified user with `clientId == request.auth.uid`, `status == 'recebido'`, `reviewed == false`, referencing an existing store whose `ownerId` matches `incoming().storeOwnerId`.
   - `allow list` strictly evaluates `resource.data.clientId == request.auth.uid || resource.data.storeOwnerId == request.auth.uid || isAdmin()` with zero `get()` calls.
   - Once `existing().status` reaches a terminal state (`'entregue'` or `'cancelado'`), all non-admin updates are blocked.
5. **Reviews**:
   - `/reviews/{reviewId}` can only be created by the verified customer who owns the referenced `/orders/{orderId}` (`order.clientId == request.auth.uid && order.storeId == incoming().storeId`).
6. **Temporal Integrity & Anti-Poisoning**:
   - Every `create` enforces `createdAt == request.time` (and `updatedAt == request.time` when present); every `update` preserves `createdAt` and enforces `updatedAt == request.time`.
   - Every document ID on single-doc operations enforces `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
   - Every string field enforces `.size()` bounds matching `firebase-blueprint.json` verbatim.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Malicious Payload | Expected Result |
|---|--------------|-------------|-------------------|-----------------|
| 1 | **Privilege Escalation (Self-Admin)** | `/users/user_a` (create) | `{ "uid": "user_a", "displayName": "Attacker", "role": "admin", "cityId": "city-balsas-ma", "createdAt": "<SERVER_TIME>", "updatedAt": "<SERVER_TIME>" }` | `PERMISSION_DENIED` |
| 2 | **Shadow Field Injection** | `/users/user_a` (create) | `{ "uid": "user_a", "displayName": "User", "role": "cliente", "cityId": "city-balsas-ma", "isVerified": true, "createdAt": "<SERVER_TIME>", "updatedAt": "<SERVER_TIME>" }` | `PERMISSION_DENIED` |
| 3 | **Cross-User PII Read** | `/users/user_b/private/info` (get as `user_a`) | N/A (`get` by non-owner) | `PERMISSION_DENIED` |
| 4 | **Email Spoofing (Unverified Email)** | `/banners/banner_1` (create with admin email but `email_verified: false`) | `{ "id": "banner_1", "title": "Spoof", ... }` | `PERMISSION_DENIED` |
| 5 | **Store Self-Approval & Plan Spoofing** | `/stores/store_x` (create) | `{ "id": "store_x", "ownerId": "user_a", "status": "ativa", "plan": "business", "verified": true, ... }` | `PERMISSION_DENIED` |
| 6 | **Value Poisoning on Allowed Update Key** | `/stores/store_a` (update by owner) | `{ "name": "<1000-char string>", "updatedAt": "<SERVER_TIME>" }` | `PERMISSION_DENIED` |
| 7 | **ID Poisoning (Invalid Characters / Huge ID)** | `/stores/bad$id..with..dots` (create) | `{ "id": "bad$id..with..dots", "ownerId": "user_a", ... }` | `PERMISSION_DENIED` |
| 8 | **Orphaned Order / StoreOwner Spoofing** | `/orders/ord_999` (create) | `{ "id": "ord_999", "clientId": "user_a", "storeId": "nonexistent_store", "storeOwnerId": "user_a", ... }` | `PERMISSION_DENIED` |
| 9 | **Order Identity Spoofing** | `/orders/ord_100` (create as `user_a`) | `{ "id": "ord_100", "clientId": "user_b", "storeId": "store_a", ... }` | `PERMISSION_DENIED` |
| 10 | **Terminal State Mutation** | `/orders/ord_delivered` (update by store owner when `status == 'entregue'`) | `{ "status": "cancelado", "updatedAt": "<SERVER_TIME>" }` | `PERMISSION_DENIED` |
| 11 | **Client-Forged Timestamp** | `/stores/store_a/services/srv_1` (create) | `{ "id": "srv_1", ..., "createdAt": "2020-01-01T00:00:00Z", "updatedAt": "2020-01-01T00:00:00Z" }` | `PERMISSION_DENIED` |
| 12 | **Blanket Order Scraping (`list` without owner filter)** | `/orders` (list as `user_a` without `where('clientId', '==', 'user_a')`) | Unfiltered `list` query | `PERMISSION_DENIED` |
