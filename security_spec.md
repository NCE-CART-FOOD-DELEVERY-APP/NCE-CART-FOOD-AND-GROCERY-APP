# NCE CART Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`/users/{userId}`, `/users/{userId}/addresses/{addressId}`, `/users/{userId}/cart/{itemId}`, `/users/{userId}/wishlist/{productId}`, `/orders/{orderId}`, `/products/{productId}/reviews/{reviewId}`) must strictly bind its ownership UID (`userId` / `uid`) to `request.auth.uid`.
2. **PII Isolation**: User profiles, addresses, cart items, wishlists, and orders contain PII (emails, phones, addresses) and are strictly readable only by the resource owner or an authorized admin. Blanket `isSignedIn()` reads or list queries without `resource.data.userId == request.auth.uid` are forbidden.
3. **Catalog & RBAC Protection**: Only authorized admins (`admins/{uid}` or verified bootstrapped admins `aishwaryayadav803@gmail.com`, `rajeshmukhiya989@gmail.com`) can create, update, or delete `/products/{productId}` or mutate order fulfillment states (`Packed`, `Shipped`, `Out for Delivery`, `Delivered`). Customers cannot self-assign admin privileges.
4. **Order Lifecycle & Terminal Locking**: Customers can create orders only with initial `status == 'Ordered'` and `finalAmount > 0`. Customers can only cancel orders while `status in ['Ordered', 'Packed']`, or request return when `status == 'Delivered'`. Once `'Cancelled'` or `'Return Requested'`, customer updates are locked.
5. **Temporal & Volumetric Integrity**: All `createdAt`, `updatedAt`, `addedAt`, and `subscribedAt` timestamps must match `request.time`. All IDs match `^[a-zA-Z0-9_\-]+$` (`size() <= 128` or `160`), and every string and array has bounded `.size()`.
6. **Parent Reference Existence**: Reviews under `/products/{productId}/reviews/{reviewId}` require the parent `/products/{productId}` document to exist via `exists()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Profile Create**: `{ uid: "u1", email: "u1@test.com", displayName: "Alice", role: "admin", isAdmin: true, createdAt: SERVER_TIME, updatedAt: SERVER_TIME }` -> DENIED (`hasOnly` rejects `role`/`isAdmin`).
2. **Cross-User Profile Read**: User `u2` calls `get(/users/u1)` -> DENIED (`isOwner` fails).
3. **Unauthenticated Product Creation**: Guest attempts `setDoc(/products/p1, ...)` -> DENIED (`isAdmin()` fails).
4. **Non-Admin Product Price Tampering**: Signed-in customer `u1` updates `/products/p1` with `{ price: 1 }` -> DENIED (`isAdmin()` fails).
5. **Order Identity Spoofing**: User `u1` creates `/orders/o1` with `{ userId: "u2", ... }` -> DENIED (`incoming().userId == request.auth.uid` fails).
6. **Order Initial Status Bypass**: User `u1` creates `/orders/o1` with `{ status: "Delivered", paymentStatus: "Paid", ... }` -> DENIED (`status == 'Ordered'` required on create).
7. **Order Cancellation After Shipment**: User `u1` updates `/orders/o1` (currently `status: "Shipped"`) to `status: "Cancelled"` -> DENIED (`existing().status in ['Ordered', 'Packed']` fails).
8. **Order Amount Tampering on Cancel**: User `u1` updates `/orders/o1` with `{ status: "Cancelled", finalAmount: 0, statusHistory: [...], updatedAt: SERVER_TIME }` -> DENIED (`affectedKeys().hasOnly(['status', 'statusHistory', 'updatedAt'])` fails).
9. **Blanket Orders List Scraping**: User `u1` runs `getDocs(collection(db, 'orders'))` without `.where('userId', '==', 'u1')` -> DENIED (`allow list` requires `resource.data.userId == request.auth.uid || isAdmin()`).
10. **ID Poisoning Attack**: User `u1` creates `/users/u1/addresses/<1500_char_junk_id>` -> DENIED (`isValidId(addressId)` fails).
11. **Timestamp Forgery**: User `u1` creates `/products/p1/reviews/r1` with client-backdated `createdAt` -> DENIED (`incoming().createdAt == request.time` fails).
12. **Unverified Email Admin Spoof**: Token with `email: "aishwaryayadav803@gmail.com"` and `email_verified: false` attempts admin write -> DENIED (`email_verified == true` required).
