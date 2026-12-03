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
];
