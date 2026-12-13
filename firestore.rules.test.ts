/**
 * NCE CART Security Rules Test Suite Specification (Phase 0 TDD)
 * Verifies the "Dirty Dozen" payloads fail with PERMISSION_DENIED.
 * Designed for Firebase Emulator (@firebase/rules-unit-testing).
 */

export interface SecurityTestCase {
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    name: 'Shadow Field Injection on User Profile Create',
    collectionPath: 'users/u1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'hasOnly() blocks arbitrary role or isAdmin shadow fields.',
  },
  {
    name: 'Cross-User Profile PII Read',
    collectionPath: 'users/u1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'Users can only read their own profile unless verified admin.',
  },
  {
    name: 'Unauthenticated Product Creation',
    collectionPath: 'products/p1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Only verified admins can mutate the product catalog.',
  },
  {
    name: 'Non-Admin Product Price Tampering',
    collectionPath: 'products/p1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Customers cannot modify product price or stock.',
  },
  {
    name: 'Order Identity Spoofing',
    collectionPath: 'orders/o1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().userId must strictly equal request.auth.uid.',
  },
  {
    name: 'Order Initial Status Bypass',
    collectionPath: 'orders/o1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Newly created orders must start in Ordered state.',
  },
  {
    name: 'Customer Cancel After Shipment',
    collectionPath: 'orders/o1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Customer cancellation locked once order is Shipped.',
  },
  {
    name: 'Order Amount Tampering During Cancel',
    collectionPath: 'orders/o1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'affectedKeys().hasOnly() forbids mutating finalAmount on cancel.',
  },
  {
    name: 'Blanket Orders List Scraping',
    collectionPath: 'orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'allow list requires resource.data.userId == request.auth.uid or isAdmin().',
  },
  {
    name: 'Document ID Poisoning (>160 chars)',
    collectionPath: 'users/u1/addresses/' + 'a'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId() rejects oversized or invalid document IDs.',
  },
  {
    name: 'Review Timestamp Forgery',
    collectionPath: 'products/p1/reviews/r1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt must equal request.time.',
  },
  {
    name: 'Unverified Email Admin Spoof',
    collectionPath: 'products/p1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isAdmin() requires request.auth.token.email_verified == true.',
  },
  {
    name: 'Order Feedback on Uncompleted Order',
    collectionPath: 'orders/o1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Customer feedback is only allowed when status is Delivered or Return Requested and not yet rated.',
  },
  {
    name: 'Non-Admin Promotional Banner Injection',
    collectionPath: 'banners/b1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Only verified admins can create, update, or delete promotional banners.',
  },
  {
    name: 'Customer Delivery PIN Forgery',
    collectionPath: 'orders/o1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Customers cannot set or verify deliveryCode or deliveryCodeVerified.',
  },
  {
    name: 'Malformed Delivery PIN Injection',
    collectionPath: 'orders/o1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'deliveryCode must strictly match 4 digits ^[0-9]{4}$.',
  },
  {
    name: 'Competing Shop Claim Hijack',
    collectionPath: 'orders/o1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Once acceptedByShopId is set, other shops cannot claim or modify that order.',
  },
  {
    name: 'Shop Self-Unsuspend Escalation',
    collectionPath: 'shops/s1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Shop owners cannot mutate status from Suspended back to Active.',
  },
  {
    name: 'Cross-Shop Menu Item Tampering',
    collectionPath: 'products/p_shop1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Active shop partners can only mutate products bound to their own shopId.',
  },
  {
    name: 'Customer Inventory Restock Forgery',
    collectionPath: 'products/p1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Checkout stock transactions can only decrement stock strictly below existing stock.',
  },
  {
    name: 'Rider Self-Unsuspend Escalation',
    collectionPath: 'riders/r1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Delivery riders cannot mutate status from Suspended back to Active.',
  },
  {
    name: 'Rider Delivered Without PIN Verification',
    collectionPath: 'orders/o1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Assigned riders cannot complete an order with an active deliveryCode unless deliveryCodeVerified is true.',
  },
  {
    name: 'Shop Registration Without Valid 12-Digit Aadhaar',
    collectionPath: 'shops/s1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'New shop or restaurant registration requires a valid 12-digit ownerAadhaarNumber matching ^[2-9][0-9]{11}$.',
  },
  {
    name: 'Shop Self-Verify Aadhaar KYC Escalation',
    collectionPath: 'shops/s1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Shop owners cannot set aadhaarVerified to true themselves; only Super Admin can verify Aadhaar KYC.',
  },
];
