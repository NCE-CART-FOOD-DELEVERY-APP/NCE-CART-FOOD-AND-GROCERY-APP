# Security Summary

**Reviewed Files**: 14 (server backend, Firestore security rules, Firebase config, checkout & payment services, admin/orders/catalog UI components, and lockfile dependencies)
**Issues Resolved**: 3

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Self-Marked Paid Order Spoofing | `firestore.rules` | 398 | The order creation rule permitted clients to submit `paymentStatus: 'Paid'` directly at order creation time, which could let a caller bypassing the UI create an unpaid order marked as paid. | High | Fixed | Restricted customer order creation to `incoming().paymentStatus == 'Pending'` so only verified admins (`isAdmin()`) can mark an order as `Paid` or `Refunded`. |
| Unverified Client Price Submission | `server.ts` / `src/components/CheckoutView.tsx` | 288 | When switching from the API-key gateway to the static `razorpay.me/@rajeshkumar3541` link, browser-only cart totals could otherwise be trusted without checking catalog prices on the server. | High | Fixed | Added an authenticated backend route (`POST /api/payments/razorpay-me/quote`) that recalculates item prices, coupons, and delivery fees from Firestore/catalog on the server and builds the exact `https://razorpay.me/@rajeshkumar3541?amount=...` URL. |
| Unsafe Image URI Schemes | `src/components/ProductImage.tsx` | 66 | Product and banner image `src` values were rendered without checking URL protocols (`javascript:` or SVG script payloads). | Medium | Fixed | Added `isSafeImageSrc()` allowlisting only relative paths, `https://`, `http://`, and raster `data:image/(png|jpeg|jpg|webp|gif);base64` strings, falling back to an icon card otherwise. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Authentication & Role Isolation | `firestore.rules` & `src/lib/firebase.ts` | Uses Google Sign-In with `email_verified == true` enforcement (`isVerifiedUser()`) and admin verification via allowlisted verified emails plus `/admins/{uid}` documents; private user profiles and addresses are readable only by the account owner or verified admins. |
| Backend Token Verification | `server.ts` | Every protected backend route verifies the caller's Firebase Bearer ID token (`RS256` signature check against Google's official public certificates, audience, issuer, and expiry). |
| No Exposed Secrets | `.env.example` & `server.ts` | Removed unused payment secret placeholders; zero private keys, passwords, or service account tokens are present in client bundles. |
| Safe Payment Link Redirects | `src/services/paymentService.ts` | Validates `razorpay.me` checkout links with `isSafeRazorpayMeUrl()` (`https://` protocol, `razorpay.me` host, `/@rajeshkumar3541` path) before rendering in `href`. |
| Safe Rendering | `src/components/*.tsx` | All customer inputs, cancellation notes, reviews, and transaction references use React JSX text bindings with zero `innerHTML` or raw HTML injection. |
| Dependency Audit | `package.json` / `bun.lock` | Checked with `bun audit`; advisories reported only in transitive dev/compat sub-packages (`eslint > cross-spawn` on Windows, and unused `firebase` compat packages `@grpc/grpc-js` and `websocket-driver`) not reachable in the Linux production runtime. |

---

## PoC Verification

### 1. Order Payment-Status Spoofing Blocked in Firestore Rules

#### Summary
| Field | Value |
|---|---|
| Issue Type | Client-Side Payment Status Forgery |
| Impact | High |
| Affected File | `firestore.rules:398` |
| Test Scenario | A signed-in user sends a direct Firestore `setDoc` write to `/orders/NCE_TEST_999` with `paymentMethod: "UPI"` and `paymentStatus: "Paid"`. |

#### How It Was Fixed
Tightened the `/orders/{orderId}` `allow create` rule from `incoming().paymentStatus in ['Paid', 'Pending']` to `incoming().paymentStatus == 'Pending'`, while keeping `paymentStatus` transitions restricted solely to `isAdmin()` in the `allow update` block.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Direct client write hits `match /orders/{orderId}` (`allow create`) | Enters rule validation |
| 2 | Passes `isValidOrder()` structural check (`paymentStatus` is `'Paid'`) | Reaches creation guard |
| 3 | Evaluated against `incoming().paymentStatus == 'Pending'` at `firestore.rules:398` | **Rejected (`PERMISSION_DENIED`)** |

#### Conclusion
**Fix Verified** — A customer can never create an order self-marked as `Paid`; seller verification via Admin is strictly enforced by Firestore security rules.

---

### 2. Tampered Cart Price Blocked Before Razorpay.me Checkout

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthenticated / Client-Tampered Pricing Quote |
| Impact | High |
| Affected File | `server.ts:288` |
| Test Scenario | Unauthenticated request `{}` or modified item price submitted to `POST /api/payments/razorpay-me/quote`. |

#### How It Was Fixed
Added Firebase RS256 Bearer token verification and authoritative catalog/Firestore price recalculation inside `POST /api/payments/razorpay-me/quote`, ignoring any client-supplied prices.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST` arrives at `server.ts:291` (`verifyFirebaseBearerToken`) | Returns `401 Unauthorized` |
| 2 | Authenticated `POST` with product IDs hits `computeValidatedOrderAmount` (`server.ts:226`) | Looks up true prices from Firestore/catalog |
| 3 | `CheckoutView.tsx:314` compares server `verifiedAmountInr` with UI total | **Blocks mismatch & enforces true total** |

#### Conclusion
**Fix Verified** — Unauthenticated callers are rejected with HTTP 401 and authenticated callers always receive server-computed prices and `https://razorpay.me/@rajeshkumar3541?amount=...` links.

---

### 3. Unsafe Image URL Protocol Blocked in `ProductImage`

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe URI Scheme in Image Source |
| Impact | Medium |
| Affected File | `src/components/ProductImage.tsx:66` |
| Test Scenario | `src="javascript:alert(1)"` or `src="data:image/svg+xml,<svg onload=alert(1)>"` passed to `<ProductImage />`. |

#### How It Was Fixed
Added `isSafeImageSrc()` in `src/components/ProductImage.tsx` allowing only safe relative app paths, `http:`/`https:` URLs, and base64 raster images (`png`, `jpeg`, `jpg`, `webp`, `gif`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malicious `src` enters `ProductImage` component | Passed to `isSafeImageSrc(src)` |
| 2 | Fails relative-path, raster data-URL regex, and `http:`/`https:` URL check (`ProductImage.tsx:66-80`) | Returns `false` |
| 3 | Component enters fallback branch (`ProductImage.tsx:94`) | **Renders safe `<CategoryIcon />` container (no `<img>` mounted)** |

#### Conclusion
**Fix Verified** — Executable or SVG script image URIs cannot be mounted in `<img>` elements.
