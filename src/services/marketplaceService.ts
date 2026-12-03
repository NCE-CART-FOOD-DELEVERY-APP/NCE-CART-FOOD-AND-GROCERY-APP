import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { SEED_PRODUCTS } from '../data/seedProducts';
import type {
  Address,
  CartItem,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  Review,
  UserProfile,
  WishlistItem,
} from '../types';
import { sanitizeId } from '../utils/format';
import { auth, BOOTSTRAPPED_ADMIN_EMAILS, db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';

// 1. Admin check
export async function checkIsAdmin(uid: string, email?: string | null, emailVerified?: boolean): Promise<boolean> {
  const normalizedEmail = email?.trim().toLowerCase();
  if (
    emailVerified &&
    normalizedEmail &&
    (BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(normalizedEmail)
  ) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

// 2. User Profile
export async function upsertUserProfile(
  uid: string,
  email: string,
  displayName: string,
  photoURL?: string
): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid,
        email: email.slice(0, 200),
        displayName: (displayName || 'NCE Cart Shopper').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL.slice(0, 500);
      await setDoc(userRef, payload);
      const fresh = await getDoc(userRef);
      return fresh.data() as UserProfile;
    }
    return snap.data() as UserProfile;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, path, auth);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'phone'
      | 'alternatePhone'
      | 'dateOfBirth'
      | 'gender'
      | 'dietaryPreference'
      | 'deliveryInstructions'
      | 'defaultPincode'
      | 'defaultCity'
      | 'profileCompleted'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined && updates.displayName.trim()) {
      clean.displayName = updates.displayName.trim().slice(0, 100);
    }
    if (updates.phone !== undefined) {
      const p = updates.phone.trim();
      clean.phone = /^[6-9][0-9]{9}$/.test(p) ? p : deleteField();
    }
    if (updates.alternatePhone !== undefined) {
      const ap = updates.alternatePhone.trim();
      clean.alternatePhone = /^[6-9][0-9]{9}$/.test(ap) ? ap : deleteField();
    }
    if (updates.dateOfBirth !== undefined) {
      const dob = updates.dateOfBirth.trim();
      clean.dateOfBirth = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dob) ? dob : deleteField();
    }
    if (updates.gender !== undefined) {
      clean.gender = updates.gender;
    }
    if (updates.dietaryPreference !== undefined) {
      clean.dietaryPreference = updates.dietaryPreference;
    }
    if (updates.deliveryInstructions !== undefined) {
      const instr = updates.deliveryInstructions.trim().slice(0, 200);
      clean.deliveryInstructions = instr ? instr : deleteField();
    }
    if (updates.defaultPincode !== undefined) {
      clean.defaultPincode = /^[1-9][0-9]{5}$/.test(updates.defaultPincode)
        ? updates.defaultPincode
        : deleteField();
    }
    if (updates.defaultCity !== undefined) {
      const c = updates.defaultCity.trim().slice(0, 80);
      clean.defaultCity = c ? c : deleteField();
    }
    if (updates.profileCompleted !== undefined) {
      clean.profileCompleted = Boolean(updates.profileCompleted);
    }
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

// 3. Products Catalog
export function subscribeProducts(
  onData: (products: Product[]) => void
): Unsubscribe {
  const path = 'products';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as Product);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

const ALLOWED_PRODUCT_KEYS = new Set([
  'id',
  'title',
  'brand',
  'category',
  'dietary',
  'unitLabel',
  'deliveryMinutes',
  'description',
  'highlights',
  'specs',
  'images',
  'mrp',
  'price',
  'stock',
  'rating',
  'reviewCount',
  'variants',
  'isDealOfDay',
  'isBestSeller',
  'createdAt',
  'updatedAt',
]);

function isSafeToUpdateExistingProduct(
  docId: string,
  data: Record<string, unknown>
): boolean {
  if (data.id !== docId) return false;
  if (!(data.createdAt instanceof Timestamp)) return false;
  for (const key of Object.keys(data)) {
    if (!ALLOWED_PRODUCT_KEYS.has(key)) return false;
  }
  return true;
}

function buildSeedProductBase(p: Product) {
  const mrp = Math.max(1, Number(p.mrp));
  const price = Math.max(1, Math.min(Number(p.price), mrp));
  return {
    id: p.id,
    title: p.title.trim().slice(0, 180),
    brand: (p.brand.trim() || 'NCE Kitchen').slice(0, 80),
    category: p.category,
    ...(p.dietary ? { dietary: p.dietary } : {}),
    ...(p.unitLabel ? { unitLabel: p.unitLabel.trim().slice(0, 40) } : {}),
    ...(p.deliveryMinutes
      ? { deliveryMinutes: Math.min(1440, Math.max(5, Math.round(Number(p.deliveryMinutes)))) }
      : {}),
    description: p.description.trim().slice(0, 2000),
    highlights: (p.highlights || []).filter(Boolean).slice(0, 8),
    specs: (p.specs || []).filter((s) => s.label && s.value).slice(0, 15),
    images: (p.images || []).filter(Boolean).slice(0, 6),
    mrp,
    price,
    stock: Math.min(100000, Math.max(0, Math.floor(Number(p.stock)))),
    rating: Math.min(5, Math.max(0, Number(p.rating ?? 4.5))),
    reviewCount: Math.max(0, Math.floor(Number(p.reviewCount ?? 0))),
    variants: (p.variants || []).slice(0, 10),
    isDealOfDay: Boolean(p.isDealOfDay),
    isBestSeller: Boolean(p.isBestSeller),
  };
}

export async function seedCatalogToFirestore(): Promise<number> {
  const path = 'products';
  try {
    const existingSnap = await getDocs(collection(db, 'products'));
    const validIds = new Set(SEED_PRODUCTS.map((p) => p.id));
    const existingMap = new Map(existingSnap.docs.map((d) => [d.id, d]));
    const deletedIds = new Set<string>();

    // Phase 1: Delete obsolete or schema-incompatible docs first so they can be cleanly recreated
    let deleteBatch = writeBatch(db);
    let deleteCount = 0;

    for (const existingDoc of existingSnap.docs) {
      const data = existingDoc.data() as Record<string, unknown>;
      const shouldDelete =
        !validIds.has(existingDoc.id) ||
        !isSafeToUpdateExistingProduct(existingDoc.id, data);
      if (shouldDelete) {
        deleteBatch.delete(existingDoc.ref);
        deletedIds.add(existingDoc.id);
        deleteCount += 1;
        if (deleteCount >= 400) {
          await deleteBatch.commit();
          deleteBatch = writeBatch(db);
          deleteCount = 0;
        }
      }
    }
    if (deleteCount > 0) {
      await deleteBatch.commit();
    }

    // Phase 2: Create missing/recreated docs or update existing docs preserving immutable createdAt
    let writeBatchOp = writeBatch(db);
    let writeCount = 0;

    for (const p of SEED_PRODUCTS) {
      const ref = doc(db, 'products', p.id);
      const baseFields = buildSeedProductBase(p);
      const existingDoc = !deletedIds.has(p.id) ? existingMap.get(p.id) : undefined;

      if (existingDoc) {
        const existingData = existingDoc.data() as Record<string, unknown>;
        const { id: _omitId, ...updatableFields } = baseFields;
        void _omitId;
        const updatePayload: Record<string, unknown> = {
          ...updatableFields,
          updatedAt: serverTimestamp(),
        };
        if (!('dietary' in baseFields) && 'dietary' in existingData) {
          updatePayload.dietary = deleteField();
        }
        if (!('unitLabel' in baseFields) && 'unitLabel' in existingData) {
          updatePayload.unitLabel = deleteField();
        }
        if (!('deliveryMinutes' in baseFields) && 'deliveryMinutes' in existingData) {
          updatePayload.deliveryMinutes = deleteField();
        }
        writeBatchOp.update(ref, updatePayload);
      } else {
        writeBatchOp.set(ref, {
          ...baseFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      writeCount += 1;
      if (writeCount >= 400) {
        await writeBatchOp.commit();
        writeBatchOp = writeBatch(db);
        writeCount = 0;
      }
    }
    if (writeCount > 0) {
      await writeBatchOp.commit();
    }

    return SEED_PRODUCTS.length;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, path, auth);
  }
}

export async function saveProduct(product: Product, isNew: boolean): Promise<void> {
  const safeId = sanitizeId(product.id);
  const path = `products/${safeId}`;
  try {
    const ref = doc(db, 'products', safeId);
    const mrp = Math.max(1, Number(product.mrp));
    const payload: Record<string, unknown> = {
      id: safeId,
      title: product.title.trim().slice(0, 180),
      brand: (product.brand.trim() || 'NCE Kitchen').slice(0, 80),
      category: product.category,
      description: product.description.trim().slice(0, 2000),
      highlights: (product.highlights || []).filter(Boolean).slice(0, 8),
      specs: (product.specs || []).filter((s) => s.label && s.value).slice(0, 15),
      images: (product.images || []).filter(Boolean).slice(0, 6),
      mrp,
      price: Math.max(1, Math.min(Number(product.price), mrp)),
      stock: Math.min(100000, Math.max(0, Math.floor(Number(product.stock)))),
      rating: Math.min(5, Math.max(0, Number(product.rating || 4.5))),
      reviewCount: Math.max(0, Math.floor(Number(product.reviewCount || 0))),
      variants: (product.variants || []).slice(0, 10),
      isDealOfDay: Boolean(product.isDealOfDay),
      isBestSeller: Boolean(product.isBestSeller),
      updatedAt: serverTimestamp(),
    };
    if (product.dietary) {
      payload.dietary = product.dietary;
    } else if (!isNew) {
      payload.dietary = deleteField();
    }
    if (product.unitLabel?.trim()) {
      payload.unitLabel = product.unitLabel.trim().slice(0, 40);
    } else if (!isNew) {
      payload.unitLabel = deleteField();
    }
    if (product.deliveryMinutes) {
      payload.deliveryMinutes = Math.min(1440, Math.max(5, Math.round(Number(product.deliveryMinutes))));
    } else if (!isNew) {
      payload.deliveryMinutes = deleteField();
    }

    if (isNew) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path, auth);
  }
}

export async function deleteProductById(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path, auth);
  }
}

// 4. Reviews
export function subscribeReviews(
  productId: string,
  onData: (reviews: Review[]) => void
): Unsubscribe {
  const path = `products/${productId}/reviews`;
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as Review));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export async function addProductReview(
  productId: string,
  review: Omit<Review, 'id' | 'productId' | 'createdAt'>
): Promise<void> {
  const reviewId = sanitizeId(`rev_${review.userId}_${Date.now()}`);
  const path = `products/${productId}/reviews/${reviewId}`;
  try {
    await setDoc(doc(db, 'products', productId, 'reviews', reviewId), {
      id: reviewId,
      productId,
      userId: review.userId,
      userName: review.userName.trim().slice(0, 100),
      rating: Math.min(5, Math.max(1, Math.round(review.rating))),
      title: review.title.trim().slice(0, 120),
      comment: review.comment.trim().slice(0, 1200),
      verifiedPurchase: Boolean(review.verifiedPurchase),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path, auth);
  }
}

// 5. Cart
export function subscribeCart(uid: string, onData: (items: CartItem[]) => void): Unsubscribe {
  const path = `users/${uid}/cart`;
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as CartItem));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export async function upsertCartItem(uid: string, item: CartItem): Promise<void> {
  const safeId = sanitizeId(item.id);
  const path = `users/${uid}/cart/${safeId}`;
  try {
    const ref = doc(db, 'users', uid, 'cart', safeId);
    const snap = await getDoc(ref);
    const clampedQty = Math.min(10, Math.max(1, Math.floor(item.quantity)));
    if (snap.exists()) {
      await updateDoc(ref, {
        quantity: clampedQty,
        savedForLater: Boolean(item.savedForLater),
        price: Number(item.price),
        mrp: Math.max(Number(item.mrp), Number(item.price)),
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload: Record<string, unknown> = {
        id: safeId,
        userId: uid,
        productId: sanitizeId(item.productId),
        title: item.title.slice(0, 180),
        brand: item.brand.slice(0, 80),
        image: item.image.slice(0, 500),
        price: Number(item.price),
        mrp: Math.max(Number(item.mrp), Number(item.price)),
        quantity: clampedQty,
        savedForLater: Boolean(item.savedForLater),
        updatedAt: serverTimestamp(),
      };
      if (item.variantLabel) {
        payload.variantLabel = item.variantLabel.slice(0, 100);
      }
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path, auth);
  }
}

export async function removeCartItem(uid: string, itemId: string): Promise<void> {
  const safeId = sanitizeId(itemId);
  const path = `users/${uid}/cart/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cart', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path, auth);
  }
}

export async function clearActiveCart(uid: string, activeIds: string[]): Promise<void> {
  const path = `users/${uid}/cart`;
  try {
    const batch = writeBatch(db);
    for (const id of activeIds) {
      batch.delete(doc(db, 'users', uid, 'cart', sanitizeId(id)));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path, auth);
  }
}

// 6. Wishlist
export function subscribeWishlist(uid: string, onData: (items: WishlistItem[]) => void): Unsubscribe {
  const path = `users/${uid}/wishlist`;
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as WishlistItem));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export async function toggleWishlistItem(uid: string, product: Product, existsInWishlist: boolean): Promise<void> {
  const safeId = sanitizeId(product.id);
  const path = `users/${uid}/wishlist/${safeId}`;
  try {
    const ref = doc(db, 'users', uid, 'wishlist', safeId);
    if (existsInWishlist) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        productId: safeId,
        userId: uid,
        title: product.title.slice(0, 180),
        brand: product.brand.slice(0, 80),
        category: product.category.slice(0, 60),
        image: (product.images[0] || '/src/assets/images/prod_fresh_produce_1795458065108.jpg').slice(0, 500),
        price: Number(product.price),
        mrp: Math.max(Number(product.mrp), Number(product.price)),
        rating: Number(product.rating || 4.5),
        addedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path, auth);
  }
}

// 7. Addresses
export function subscribeAddresses(uid: string, onData: (items: Address[]) => void): Unsubscribe {
  const path = `users/${uid}/addresses`;
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as Address));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export async function saveAddress(
  uid: string,
  address: Omit<Address, 'userId' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const safeId = sanitizeId(address.id);
  const path = `users/${uid}/addresses/${safeId}`;
  try {
    const ref = doc(db, 'users', uid, 'addresses', safeId);
    const cleanLandmark = address.landmark?.trim().slice(0, 120);
    const cleanInstructions = address.deliveryInstructions?.trim().slice(0, 200);
    const payload: Record<string, unknown> = {
      id: safeId,
      userId: uid,
      fullName: address.fullName.trim().slice(0, 100),
      phone: address.phone.trim().slice(0, 10),
      pincode: address.pincode.trim().slice(0, 6),
      street: address.street.trim().slice(0, 250),
      city: address.city.trim().slice(0, 80),
      state: address.state.trim().slice(0, 80),
      addressType: address.addressType,
      isDefault: Boolean(address.isDefault),
      updatedAt: serverTimestamp(),
    };
    if (cleanLandmark) {
      payload.landmark = cleanLandmark;
    } else if (!isNew) {
      payload.landmark = deleteField();
    }
    if (cleanInstructions) {
      payload.deliveryInstructions = cleanInstructions;
    } else if (!isNew) {
      payload.deliveryInstructions = deleteField();
    }

    if (isNew) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path, auth);
  }
}

export async function deleteAddress(uid: string, addressId: string): Promise<void> {
  const safeId = sanitizeId(addressId);
  const path = `users/${uid}/addresses/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'addresses', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path, auth);
  }
}

// 8. Orders
export function subscribeUserOrders(uid: string, onData: (orders: Order[]) => void): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as Order);
      list.sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
        const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
        return tb - ta;
      });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export async function fetchAllOrdersForAdmin(): Promise<Order[]> {
  const path = 'orders';
  try {
    const snap = await getDocs(collection(db, path));
    const list = snap.docs.map((d) => d.data() as Order);
    list.sort((a, b) => {
      const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
      const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
      return tb - ta;
    });
    return list;
  } catch (error) {
    return handleFirestoreError(error, OperationType.LIST, path, auth);
  }
}

export function subscribeAllOrdersForAdmin(onData: (orders: Order[]) => void): Unsubscribe {
  const path = 'orders';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as Order);
      list.sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
        const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
        return tb - ta;
      });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export async function createOrder(order: Omit<Order, 'createdAt' | 'updatedAt'>): Promise<void> {
  const safeId = sanitizeId(order.id);
  const path = `orders/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      userId: order.userId,
      userEmail: order.userEmail.slice(0, 200),
      items: order.items.slice(0, 50),
      shippingAddress: {
        fullName: order.shippingAddress.fullName.trim().slice(0, 100),
        phone: order.shippingAddress.phone.trim().slice(0, 10),
        pincode: order.shippingAddress.pincode.trim().slice(0, 6),
        street: order.shippingAddress.street.trim().slice(0, 250),
        ...(order.shippingAddress.landmark?.trim()
          ? { landmark: order.shippingAddress.landmark.trim().slice(0, 120) }
          : {}),
        city: order.shippingAddress.city.trim().slice(0, 80),
        state: order.shippingAddress.state.trim().slice(0, 80),
        addressType: order.shippingAddress.addressType,
        ...(order.shippingAddress.deliveryInstructions?.trim()
          ? { deliveryInstructions: order.shippingAddress.deliveryInstructions.trim().slice(0, 200) }
          : {}),
      },
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      totalMrp: Number(order.totalMrp),
      productDiscount: Math.max(0, Number(order.productDiscount)),
      couponDiscount: Math.max(0, Number(order.couponDiscount)),
      deliveryCharge: Math.max(0, Number(order.deliveryCharge)),
      finalAmount: Math.max(1, Number(order.finalAmount)),
      status: 'Ordered',
      estimatedDelivery: order.estimatedDelivery.slice(0, 60),
      statusHistory: order.statusHistory.slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (order.couponCode) {
      payload.couponCode = order.couponCode.slice(0, 32);
    }
    await setDoc(doc(db, 'orders', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path, auth);
  }
}

export async function updateOrderByCustomer(
  order: Order,
  nextStatus: 'Cancelled' | 'Return Requested',
  note: string
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    const nextHistory = [
      ...order.statusHistory.slice(-9),
      {
        status: nextStatus,
        timestamp: new Date().toISOString(),
        note,
      },
    ];
    await updateDoc(doc(db, 'orders', order.id), {
      status: nextStatus,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export async function updateOrderByAdmin(
  order: Order,
  nextStatus: OrderStatus,
  nextPaymentStatus?: PaymentStatus,
  customNote?: string
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    const nextHistory = [
      ...order.statusHistory.slice(-9),
      {
        status: nextStatus,
        timestamp: new Date().toISOString(),
        note: customNote || `Order updated to ${nextStatus} by NCE CART Fulfillment`,
      },
    ];
    await updateDoc(doc(db, 'orders', order.id), {
      status: nextStatus,
      paymentStatus: nextPaymentStatus ?? order.paymentStatus,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

// 9. Partner & Admin Registry
export interface AdminPartnerRecord {
  uid: string;
  email: string;
  grantedAt?: unknown;
}

export function subscribeAllUsersForAdmin(onData: (users: UserProfile[]) => void): Unsubscribe {
  const path = 'users';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as UserProfile);
      list.sort((a, b) => (a.email || '').localeCompare(b.email || ''));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export function subscribeAdminsForAdmin(onData: (admins: AdminPartnerRecord[]) => void): Unsubscribe {
  const path = 'admins';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as AdminPartnerRecord);
      list.sort((a, b) => (a.email || '').localeCompare(b.email || ''));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export async function grantAdminAccess(uid: string, email: string): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `admins/${safeUid}`;
  try {
    const ref = doc(db, 'admins', safeUid);
    const existing = await getDoc(ref);
    if (existing.exists()) return;
    await setDoc(ref, {
      uid: safeUid,
      email: email.trim().toLowerCase().slice(0, 200),
      grantedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path, auth);
  }
}

export async function revokeAdminAccess(uid: string): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `admins/${safeUid}`;
  try {
    await deleteDoc(doc(db, 'admins', safeUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path, auth);
  }
}

// 10. Newsletter
export async function subscribeNewsletter(email: string): Promise<void> {
  const safeId = sanitizeId(email.toLowerCase());
  const path = `newsletter/${safeId}`;
  try {
    await setDoc(doc(db, 'newsletter', safeId), {
      email: email.trim().toLowerCase().slice(0, 200),
      subscribedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path, auth);
  }
}
