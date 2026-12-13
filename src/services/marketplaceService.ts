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
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { HERO_SLIDES, SEED_PRODUCTS } from '../data/seedProducts';
import type {
  Address,
  CartItem,
  DealNotification,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  PromoBanner,
  Review,
  RiderAccount,
  RiderAccountStatus,
  RiderLocation,
  RiderVehicleType,
  ServiceWaitlistRequest,
  ShopAccount,
  ShopAccountStatus,
  ShopType,
  Storefront,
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
  'shopId',
  'shopName',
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
      const isPartnerShopItem = typeof data.shopId === 'string' && data.shopId.trim().length > 0;
      const shouldDelete =
        !isPartnerShopItem &&
        (!validIds.has(existingDoc.id) ||
          !isSafeToUpdateExistingProduct(existingDoc.id, data));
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
      images: (product.images || []).filter(Boolean).slice(0, 6).map((img) => img.trim().slice(0, 150000)),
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
    if (product.shopId?.trim()) {
      if (isNew) {
        payload.shopId = sanitizeId(product.shopId);
      }
      if (product.shopName?.trim()) {
        payload.shopName = product.shopName.trim().slice(0, 120);
      }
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
        image: item.image.slice(0, 150000),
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
        image: (product.images[0] || '/src/assets/images/prod_fresh_produce_1795458065108.jpg').slice(0, 150000),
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
    if (order.razorpayOrderId?.trim()) {
      const cleanOrderId = order.razorpayOrderId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
      if (cleanOrderId.length >= 6) payload.razorpayOrderId = cleanOrderId;
    }
    if (order.razorpayPaymentId?.trim()) {
      const cleanPaymentId = order.razorpayPaymentId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
      if (cleanPaymentId.length >= 6) payload.razorpayPaymentId = cleanPaymentId;
    }

    // Verify live restaurant / storefront availability for the delivery pincode
    const deliveryPincode = order.shippingAddress.pincode.replace(/\D/g, '').slice(0, 6);
    if (!/^[1-9][0-9]{5}$/.test(deliveryPincode)) {
      throw new Error('SERVICE_UNAVAILABLE:Please enter a valid 6-digit Indian pincode.');
    }
    const openStorefrontsSnap = await getDocs(
      query(
        collection(db, 'storefronts'),
        where('status', '==', 'Active'),
        where('isOpen', '==', true)
      )
    );
    const openStorefronts = openStorefrontsSnap.docs.map((d) => d.data() as Storefront);
    const matchingStorefronts = openStorefronts.filter((sf) => {
      const list = Array.isArray(sf.serviceablePincodes) && sf.serviceablePincodes.length > 0
        ? sf.serviceablePincodes
        : [sf.pincode];
      return sf.pincode === deliveryPincode || list.includes(deliveryPincode);
    });
    if (matchingStorefronts.length === 0) {
      throw new Error(
        'SERVICE_UNAVAILABLE:No service available here. We will inform you when we will be available.'
      );
    }
    const matchingStorefrontIds = new Set(matchingStorefronts.map((sf) => sf.id));

    // Aggregate quantities per productId and optional variantLabel for atomic stock deduction
    const qtyByProduct = new Map<string, { totalQty: number; title: string; variantCounts: Map<string, number> }>();
    for (const item of order.items.slice(0, 50)) {
      const pid = sanitizeId(item.productId);
      const qty = Math.max(1, Math.floor(Number(item.quantity)));
      const entry = qtyByProduct.get(pid) || {
        totalQty: 0,
        title: item.title,
        variantCounts: new Map<string, number>(),
      };
      entry.totalQty += qty;
      if (item.variantLabel) {
        entry.variantCounts.set(
          item.variantLabel,
          (entry.variantCounts.get(item.variantLabel) || 0) + qty
        );
      }
      qtyByProduct.set(pid, entry);
    }

    await runTransaction(db, async (tx) => {
      const productUpdates: Array<{
        ref: ReturnType<typeof doc>;
        stock: number;
        variants?: Product['variants'];
      }> = [];

      // Read phase first (Firestore transactions require all reads before writes)
      for (const [pid, demand] of qtyByProduct.entries()) {
        const prodRef = doc(db, 'products', pid);
        const snap = await tx.get(prodRef);
        if (!snap.exists()) continue;

        const data = snap.data() as Product;
        if (data.shopId && !matchingStorefrontIds.has(data.shopId)) {
          throw new Error(
            `SERVICE_UNAVAILABLE:"${data.title || demand.title}" from ${data.shopName || 'this restaurant'} is currently unavailable or does not deliver to pincode ${deliveryPincode}.`
          );
        }
        const currentStock = Math.max(0, Math.floor(Number(data.stock || 0)));
        if (currentStock < demand.totalQty) {
          throw new Error(
            currentStock === 0
              ? `STOCK_CONFLICT:"${data.title || demand.title}" just went out of stock.`
              : `STOCK_CONFLICT:Only ${currentStock} left for "${data.title || demand.title}". Please adjust your cart quantity.`
          );
        }

        let nextVariants: Product['variants'] | undefined;
        if (Array.isArray(data.variants) && data.variants.length > 0 && demand.variantCounts.size > 0) {
          nextVariants = data.variants.map((v) => {
            const orderedForVariant = demand.variantCounts.get(v.optionLabel) || 0;
            if (orderedForVariant <= 0) return v;
            const currentVarStock = Math.max(0, Math.floor(Number(v.stock || 0)));
            if (currentVarStock < orderedForVariant) {
              throw new Error(
                `STOCK_CONFLICT:Only ${currentVarStock} left for "${data.title}" (${v.optionLabel}).`
              );
            }
            return {
              ...v,
              stock: Math.max(0, currentVarStock - orderedForVariant),
            };
          });
        }

        productUpdates.push({
          ref: prodRef,
          stock: Math.max(0, currentStock - demand.totalQty),
          variants: nextVariants,
        });
      }

      // Write phase
      for (const upd of productUpdates) {
        tx.update(upd.ref, {
          stock: upd.stock,
          ...(upd.variants ? { variants: upd.variants } : {}),
          updatedAt: serverTimestamp(),
        });
      }
      tx.set(doc(db, 'orders', safeId), payload);
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('STOCK_CONFLICT:')) {
      throw new Error(error.message.replace('STOCK_CONFLICT:', ''));
    }
    if (error instanceof Error && error.message.startsWith('SERVICE_UNAVAILABLE:')) {
      throw new Error(error.message.replace('SERVICE_UNAVAILABLE:', ''));
    }
    handleFirestoreError(error, OperationType.CREATE, path, auth);
  }
}

export async function updateOrderByCustomer(
  order: Order,
  nextStatus: 'Cancelled' | 'Return Requested',
  note: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== order.userId) {
    throw new Error('Please sign in with the account that placed this order.');
  }
  if (nextStatus === 'Cancelled' && order.status !== 'Ordered' && order.status !== 'Packed') {
    throw new Error('This order has already been dispatched and can no longer be cancelled.');
  }
  if (nextStatus === 'Return Requested' && order.status !== 'Delivered') {
    throw new Error('Replacements can only be requested after the order is delivered.');
  }
  const path = `orders/${order.id}`;
  try {
    const nextHistory = [
      ...(order.statusHistory || []).slice(-9),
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

export async function submitOrderFeedback(
  orderId: string,
  feedback: { foodRating: number; deliveryRating: number; comment?: string }
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Please sign in to submit order feedback.');
  }
  const safeId = sanitizeId(orderId);
  const path = `orders/${safeId}`;
  try {
    const cleanComment = feedback.comment?.trim().slice(0, 1000);
    const feedbackPayload: Record<string, unknown> = {
      foodRating: Math.min(5, Math.max(1, Math.round(feedback.foodRating))),
      deliveryRating: Math.min(5, Math.max(1, Math.round(feedback.deliveryRating))),
      submittedAt: serverTimestamp(),
    };
    if (cleanComment) {
      feedbackPayload.comment = cleanComment;
    }
    await updateDoc(doc(db, 'orders', safeId), {
      feedback: feedbackPayload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export function generateDeliveryCode(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return String(1000 + (buf[0] % 9000));
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}

export async function updateOrderByAdmin(
  order: Order,
  nextStatus: OrderStatus,
  nextPaymentStatus?: PaymentStatus,
  customNote?: string,
  cancellationNote?: string
): Promise<string | undefined> {
  const path = `orders/${order.id}`;
  try {
    const cleanNote = (cancellationNote ?? customNote)?.trim().slice(0, 500);
    const shouldAssignCode =
      nextStatus === 'Out for Delivery' && !order.deliveryCode && !order.deliveryCodeVerified;
    const assignedCode = shouldAssignCode ? generateDeliveryCode() : undefined;

    const actorLabel = order.acceptedByShopName ? order.acceptedByShopName : 'NCE CART Fulfillment';
    const historyNote =
      cleanNote ||
      (nextStatus === 'Out for Delivery'
        ? order.deliveryCode
          ? 'Rider is out for delivery · One-time 4-digit delivery PIN active on customer app'
          : 'Rider is out for delivery · 4-digit delivery PIN sent to customer app notification'
        : `Order updated to ${nextStatus} by ${actorLabel}`);

    const nextHistory = [
      ...order.statusHistory.slice(-9),
      {
        status: nextStatus,
        timestamp: new Date().toISOString(),
        note: historyNote,
      },
    ];
    const payload: Record<string, unknown> = {
      status: nextStatus,
      paymentStatus: nextPaymentStatus ?? order.paymentStatus,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    };

    if (shouldAssignCode && assignedCode) {
      payload.deliveryCode = assignedCode;
      payload.deliveryCodeGeneratedAt = new Date().toISOString();
      payload.deliveryCodeVerified = false;
    }

    if (nextStatus === 'Cancelled' && cleanNote) {
      payload.cancellationNote = cleanNote;
    } else if (nextStatus !== 'Cancelled' && order.cancellationNote) {
      payload.cancellationNote = deleteField();
    }

    await updateDoc(doc(db, 'orders', order.id), payload);
    return assignedCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
    return undefined;
  }
}

export async function generateOneTimeDeliveryCodeIfMissing(order: Order): Promise<void> {
  if (order.deliveryCode || order.deliveryCodeVerified || order.status !== 'Out for Delivery') {
    throw new Error('A one-time delivery PIN has already been issued for this order.');
  }
  const path = `orders/${order.id}`;
  const oneTimeCode = generateDeliveryCode();
  try {
    const nextHistory = [
      ...order.statusHistory.slice(-9),
      {
        status: order.status,
        timestamp: new Date().toISOString(),
        note: 'One-time 4-digit delivery PIN sent to customer app notification',
      },
    ];
    await updateDoc(doc(db, 'orders', order.id), {
      deliveryCode: oneTimeCode,
      deliveryCodeGeneratedAt: new Date().toISOString(),
      deliveryCodeVerified: false,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
    throw error;
  }
}

export async function verifyDeliveryCodeAndComplete(
  order: Order,
  enteredCode: string,
  markCodPaid = false
): Promise<void> {
  if (
    order.status === 'Delivered' ||
    order.status === 'Cancelled' ||
    order.status === 'Return Requested' ||
    order.deliveryCodeVerified
  ) {
    throw new Error('This order has already been completed or cancelled.');
  }
  const path = `orders/${order.id}`;
  const cleanEntered = enteredCode.replace(/\D/g, '').slice(0, 4);
  if (order.deliveryCode) {
    if (cleanEntered.length !== 4 || cleanEntered !== order.deliveryCode) {
      throw new Error('Incorrect 4-digit delivery code. Ask the customer for the PIN from their app notification.');
    }
  }
  try {
    const nextPayment: PaymentStatus =
      markCodPaid && order.paymentMethod === 'COD' && order.paymentStatus === 'Pending'
        ? 'Paid'
        : order.paymentStatus;
    const nextHistory = [
      ...(order.statusHistory || []).slice(-9),
      {
        status: 'Delivered' as OrderStatus,
        timestamp: new Date().toISOString(),
        note: order.deliveryCode
          ? 'Order delivered & one-time 4-digit delivery PIN verified by rider'
          : 'Order delivered to customer doorstep',
      },
    ];
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'Delivered',
      paymentStatus: nextPayment,
      deliveryCodeVerified: Boolean(order.deliveryCode),
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export async function cancelOrderWithNote(
  order: Order,
  issueNote: string,
  nextPaymentStatus?: PaymentStatus
): Promise<void> {
  const trimmed = issueNote.trim().slice(0, 500);
  if (!trimmed) {
    throw new Error('Please enter a note or issue reason before cancelling the order.');
  }
  await updateOrderByAdmin(order, 'Cancelled', nextPaymentStatus, trimmed, trimmed);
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

// 11. Promotional & Festival Banners
export function subscribeBanners(onData: (banners: PromoBanner[]) => void): Unsubscribe {
  const path = 'banners';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as PromoBanner);
      items.sort((a, b) => {
        const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
        if (orderDiff !== 0) return orderDiff;
        const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
        const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
        return tb - ta;
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export async function saveBanner(
  banner: Omit<PromoBanner, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const safeId = sanitizeId(banner.id);
  const path = `banners/${safeId}`;
  try {
    const ref = doc(db, 'banners', safeId);
    const cleanEyebrow = banner.eyebrow?.trim().slice(0, 60);
    const cleanPromoCode = banner.promoCode?.trim().toUpperCase().slice(0, 24);
    const cleanImage = banner.image.trim();
    if (!cleanImage || cleanImage.length > 250_000) {
      throw new Error('Banner poster image must be non-empty and under 250 KB.');
    }
    const payload: Record<string, unknown> = {
      id: safeId,
      title: banner.title.trim().slice(0, 120),
      subtitle: banner.subtitle.trim().slice(0, 280),
      ctaLabel: banner.ctaLabel.trim().slice(0, 40),
      targetCategory: banner.targetCategory,
      dealsOnly: Boolean(banner.dealsOnly),
      image: cleanImage,
      isActive: Boolean(banner.isActive),
      sortOrder: Math.min(999, Math.max(0, Math.round(Number(banner.sortOrder ?? 1)))),
      updatedAt: serverTimestamp(),
    };

    if (cleanEyebrow) {
      payload.eyebrow = cleanEyebrow;
    } else if (!isNew) {
      payload.eyebrow = deleteField();
    }

    if (cleanPromoCode) {
      payload.promoCode = cleanPromoCode;
    } else if (!isNew) {
      payload.promoCode = deleteField();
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

export async function toggleBannerActive(bannerId: string, isActive: boolean): Promise<void> {
  const safeId = sanitizeId(bannerId);
  const path = `banners/${safeId}`;
  try {
    await updateDoc(doc(db, 'banners', safeId), {
      isActive: Boolean(isActive),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export async function deleteBannerById(bannerId: string): Promise<void> {
  const safeId = sanitizeId(bannerId);
  const path = `banners/${safeId}`;
  try {
    await deleteDoc(doc(db, 'banners', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path, auth);
  }
}

export async function seedDefaultBannersToFirestore(): Promise<number> {
  const path = 'banners';
  try {
    const batch = writeBatch(db);
    HERO_SLIDES.forEach((slide, idx) => {
      const safeId = sanitizeId(slide.id);
      const payload: Record<string, unknown> = {
        id: safeId,
        eyebrow: slide.eyebrow.slice(0, 60),
        title: slide.title.slice(0, 120),
        subtitle: slide.subtitle.slice(0, 280),
        ctaLabel: slide.ctaLabel.slice(0, 40),
        targetCategory: slide.targetCategory,
        dealsOnly: Boolean(slide.dealsOnly),
        image: slide.image.slice(0, 500),
        isActive: true,
        sortOrder: idx + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (slide.promoCode) {
        payload.promoCode = slide.promoCode.slice(0, 24);
      }
      batch.set(doc(db, 'banners', safeId), payload);
    });
    await batch.commit();
    return HERO_SLIDES.length;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, path, auth);
  }
}

// 12. In-App Deal Notifications & Promotional Alerts
export function subscribeDealNotifications(
  onData: (notifications: DealNotification[]) => void
): Unsubscribe {
  const path = 'dealNotifications';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as DealNotification);
      items.sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
        const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
        return tb - ta;
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export async function saveDealNotification(
  notification: Omit<DealNotification, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const safeId = sanitizeId(notification.id);
  const path = `dealNotifications/${safeId}`;
  try {
    const ref = doc(db, 'dealNotifications', safeId);
    const cleanBadge = notification.badge?.trim().slice(0, 32);
    const cleanPromoCode = notification.promoCode?.trim().toUpperCase().slice(0, 24);
    const payload: Record<string, unknown> = {
      id: safeId,
      title: notification.title.trim().slice(0, 100),
      message: notification.message.trim().slice(0, 300),
      ctaLabel: notification.ctaLabel.trim().slice(0, 40),
      targetCategory: notification.targetCategory,
      dealsOnly: Boolean(notification.dealsOnly),
      isActive: Boolean(notification.isActive),
      updatedAt: serverTimestamp(),
    };

    if (cleanBadge) {
      payload.badge = cleanBadge;
    } else if (!isNew) {
      payload.badge = deleteField();
    }

    if (cleanPromoCode) {
      payload.promoCode = cleanPromoCode;
    } else if (!isNew) {
      payload.promoCode = deleteField();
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

export async function toggleDealNotificationActive(
  notificationId: string,
  isActive: boolean
): Promise<void> {
  const safeId = sanitizeId(notificationId);
  const path = `dealNotifications/${safeId}`;
  try {
    await updateDoc(doc(db, 'dealNotifications', safeId), {
      isActive: Boolean(isActive),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export async function deleteDealNotificationById(notificationId: string): Promise<void> {
  const safeId = sanitizeId(notificationId);
  const path = `dealNotifications/${safeId}`;
  try {
    await deleteDoc(doc(db, 'dealNotifications', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path, auth);
  }
}

// 13. Restaurant & Shop Partner Accounts & Broadcast Order Claiming
export function subscribeMyShop(uid: string, onData: (shop: ShopAccount | null) => void): Unsubscribe {
  const path = `shops/${uid}`;
  return onSnapshot(
    doc(db, 'shops', uid),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as ShopAccount) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path, auth);
    }
  );
}

export function subscribeAllShopsForAdmin(onData: (shops: ShopAccount[]) => void): Unsubscribe {
  const path = 'shops';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as ShopAccount);
      list.sort((a, b) => (a.shopName || '').localeCompare(b.shopName || ''));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export function normalizeServiceablePincodes(
  primaryPincode: string,
  extraPincodes?: string[]
): string[] {
  const cleanPrimary = primaryPincode.replace(/\D/g, '').slice(0, 6);
  const result: string[] = [];
  if (/^[1-9][0-9]{5}$/.test(cleanPrimary)) {
    result.push(cleanPrimary);
  }
  for (const raw of extraPincodes || []) {
    const clean = String(raw || '').replace(/\D/g, '').slice(0, 6);
    if (/^[1-9][0-9]{5}$/.test(clean) && !result.includes(clean)) {
      result.push(clean);
      if (result.length >= 25) break;
    }
  }
  return result;
}

function buildStorefrontPayload(input: {
  id: string;
  shopName: string;
  shopType: ShopType;
  city: string;
  pincode: string;
  serviceablePincodes?: string[];
  isOpen: boolean;
  status: ShopAccountStatus;
}) {
  const cleanPrimary = input.pincode.replace(/\D/g, '').slice(0, 6);
  const pincodes = normalizeServiceablePincodes(cleanPrimary, input.serviceablePincodes);
  return {
    id: sanitizeId(input.id),
    shopName: input.shopName.trim().slice(0, 120),
    shopType: input.shopType,
    city: input.city.trim().slice(0, 80),
    pincode: cleanPrimary,
    serviceablePincodes: pincodes.length > 0 ? pincodes : [cleanPrimary],
    isOpen: Boolean(input.isOpen),
    status: input.status,
    updatedAt: serverTimestamp(),
  };
}

export function subscribePublicStorefronts(onData: (storefronts: Storefront[]) => void): Unsubscribe {
  const path = 'storefronts';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as Storefront);
      list.sort((a, b) => (a.shopName || '').localeCompare(b.shopName || ''));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export async function syncMissingStorefrontsFromShops(shops: ShopAccount[]): Promise<number> {
  if (shops.length === 0) return 0;
  const path = 'storefronts';
  try {
    const existingSnap = await getDocs(collection(db, path));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const missing = shops.filter(
      (s) => !existingIds.has(s.id) && /^[1-9][0-9]{5}$/.test((s.pincode || '').replace(/\D/g, ''))
    );
    if (missing.length === 0) return 0;

    const batch = writeBatch(db);
    for (const shop of missing.slice(0, 200)) {
      batch.set(
        doc(db, 'storefronts', shop.id),
        buildStorefrontPayload({
          id: shop.id,
          shopName: shop.shopName,
          shopType: shop.shopType,
          city: shop.city,
          pincode: shop.pincode,
          serviceablePincodes: shop.serviceablePincodes,
          isOpen: shop.isOpen,
          status: shop.status,
        })
      );
    }
    await batch.commit();
    return Math.min(missing.length, 200);
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, path, auth);
  }
}

export async function saveShopAccount(
  uid: string,
  ownerEmail: string,
  input: {
    ownerName: string;
    shopName: string;
    shopType: ShopType;
    phone: string;
    address: string;
    city: string;
    pincode: string;
    serviceablePincodes?: string[];
    fssaiOrGst?: string;
    ownerAadhaarNumber: string;
    ownerAadhaarImage?: string;
    isOpen: boolean;
  },
  isNew: boolean
): Promise<void> {
  const path = `shops/${uid}`;
  try {
    const ref = doc(db, 'shops', uid);
    const storefrontRef = doc(db, 'storefronts', uid);
    const cleanFssai = input.fssaiOrGst?.trim().slice(0, 40);
    const cleanPincode = input.pincode.replace(/\D/g, '').slice(0, 6);
    const cleanAadhaar = input.ownerAadhaarNumber.replace(/\D/g, '').slice(0, 12);
    const cleanAadhaarImage = input.ownerAadhaarImage?.trim();
    const normalizedPincodes = normalizeServiceablePincodes(cleanPincode, input.serviceablePincodes);

    let currentStatus: ShopAccountStatus = 'Active';
    let nextAadhaarVerified = false;
    if (!isNew) {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        const existingShop = existingSnap.data() as ShopAccount;
        currentStatus = existingShop.status || 'Active';
        const sameNumber = (existingShop.ownerAadhaarNumber || '') === cleanAadhaar;
        const sameImage = (existingShop.ownerAadhaarImage || '') === (cleanAadhaarImage || '');
        if (sameNumber && sameImage && existingShop.aadhaarVerified === true) {
          nextAadhaarVerified = true;
        }
      }
    }

    const payload: Record<string, unknown> = {
      ownerEmail: ownerEmail.trim().slice(0, 200),
      ownerName: input.ownerName.trim().slice(0, 100),
      shopName: input.shopName.trim().slice(0, 120),
      shopType: input.shopType,
      phone: input.phone.replace(/\D/g, '').slice(0, 10),
      address: input.address.trim().slice(0, 250),
      city: input.city.trim().slice(0, 80),
      pincode: cleanPincode,
      serviceablePincodes: normalizedPincodes,
      ownerAadhaarNumber: cleanAadhaar,
      aadhaarVerified: nextAadhaarVerified,
      isOpen: Boolean(input.isOpen),
      updatedAt: serverTimestamp(),
    };
    if (cleanFssai) {
      payload.fssaiOrGst = cleanFssai;
    } else if (!isNew) {
      payload.fssaiOrGst = deleteField();
    }
    if (cleanAadhaarImage) {
      payload.ownerAadhaarImage = cleanAadhaarImage;
    } else if (!isNew) {
      payload.ownerAadhaarImage = deleteField();
    }

    const batch = writeBatch(db);
    if (isNew) {
      batch.set(ref, {
        ...payload,
        id: uid,
        ownerUid: uid,
        status: 'Active' as ShopAccountStatus,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(ref, payload);
    }

    batch.set(
      storefrontRef,
      buildStorefrontPayload({
        id: uid,
        shopName: input.shopName,
        shopType: input.shopType,
        city: input.city,
        pincode: cleanPincode,
        serviceablePincodes: normalizedPincodes,
        isOpen: input.isOpen,
        status: isNew ? 'Active' : currentStatus,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path, auth);
  }
}

export async function updateShopOpenState(uid: string, isOpen: boolean): Promise<void> {
  const path = `shops/${uid}`;
  try {
    const shopRef = doc(db, 'shops', uid);
    const shopSnap = await getDoc(shopRef);
    if (!shopSnap.exists()) {
      throw new Error('Shop profile not found.');
    }
    const shop = shopSnap.data() as ShopAccount;
    const batch = writeBatch(db);
    batch.update(shopRef, {
      isOpen: Boolean(isOpen),
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'storefronts', uid),
      buildStorefrontPayload({
        id: uid,
        shopName: shop.shopName,
        shopType: shop.shopType,
        city: shop.city,
        pincode: shop.pincode,
        serviceablePincodes: shop.serviceablePincodes,
        isOpen: Boolean(isOpen),
        status: shop.status,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export async function updateShopStatusByAdmin(
  shopId: string,
  status: ShopAccountStatus
): Promise<void> {
  const path = `shops/${shopId}`;
  try {
    const shopRef = doc(db, 'shops', shopId);
    const shopSnap = await getDoc(shopRef);
    if (!shopSnap.exists()) {
      throw new Error('Shop profile not found.');
    }
    const shop = shopSnap.data() as ShopAccount;
    const batch = writeBatch(db);
    batch.update(shopRef, {
      status,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'storefronts', shopId),
      buildStorefrontPayload({
        id: shopId,
        shopName: shop.shopName,
        shopType: shop.shopType,
        city: shop.city,
        pincode: shop.pincode,
        serviceablePincodes: shop.serviceablePincodes,
        isOpen: shop.isOpen,
        status,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export async function updateShopAadhaarVerificationByAdmin(
  shopId: string,
  aadhaarVerified: boolean
): Promise<void> {
  const path = `shops/${shopId}`;
  try {
    const shopRef = doc(db, 'shops', shopId);
    await updateDoc(shopRef, {
      aadhaarVerified: Boolean(aadhaarVerified),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export async function updateShopServicePincodesByAdmin(
  shopId: string,
  serviceablePincodes: string[]
): Promise<void> {
  const path = `shops/${shopId}`;
  try {
    const shopRef = doc(db, 'shops', shopId);
    const shopSnap = await getDoc(shopRef);
    if (!shopSnap.exists()) {
      throw new Error('Shop profile not found.');
    }
    const shop = shopSnap.data() as ShopAccount;
    const normalized = normalizeServiceablePincodes(shop.pincode, serviceablePincodes);
    const batch = writeBatch(db);
    batch.update(shopRef, {
      serviceablePincodes: normalized,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'storefronts', shopId),
      buildStorefrontPayload({
        id: shopId,
        shopName: shop.shopName,
        shopType: shop.shopType,
        city: shop.city,
        pincode: shop.pincode,
        serviceablePincodes: normalized,
        isOpen: shop.isOpen,
        status: shop.status,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

// 13b. Unserviceable Pincode Customer Waitlist
export async function submitServiceWaitlistRequest(input: {
  pincode: string;
  city?: string;
  email: string;
  phone?: string;
  userId?: string;
}): Promise<ServiceWaitlistRequest> {
  const cleanPincode = input.pincode.replace(/\D/g, '').slice(0, 6);
  if (!/^[1-9][0-9]{5}$/.test(cleanPincode)) {
    throw new Error('Enter a valid 6-digit Indian pincode.');
  }
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Enter a valid email address so we can inform you.');
  }
  const cleanPhone = input.phone?.replace(/\D/g, '').slice(0, 10);
  if (cleanPhone && !/^[6-9][0-9]{9}$/.test(cleanPhone)) {
    throw new Error('Enter a valid 10-digit Indian mobile number or leave it blank.');
  }
  const cleanCity = input.city?.trim().slice(0, 80);
  const requestId = sanitizeId(
    `wait_${cleanPincode}_${Date.now()}_${Math.floor(Math.random() * 10000)}`
  );
  const path = `serviceWaitlist/${requestId}`;
  try {
    const payload: Record<string, unknown> = {
      id: requestId,
      pincode: cleanPincode,
      email: cleanEmail,
      status: 'Pending',
      createdAt: serverTimestamp(),
    };
    if (cleanCity) payload.city = cleanCity;
    if (cleanPhone) payload.phone = cleanPhone;
    if (input.userId && auth.currentUser?.uid === input.userId) {
      payload.userId = sanitizeId(input.userId);
    }
    await setDoc(doc(db, 'serviceWaitlist', requestId), payload);
    return {
      id: requestId,
      pincode: cleanPincode,
      city: cleanCity,
      email: cleanEmail,
      phone: cleanPhone,
      userId: payload.userId as string | undefined,
      status: 'Pending',
    };
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, path, auth);
  }
}

export function subscribeServiceWaitlistForAdmin(
  onData: (requests: ServiceWaitlistRequest[]) => void
): Unsubscribe {
  const path = 'serviceWaitlist';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as ServiceWaitlistRequest);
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

export async function markWaitlistNotifiedByAdmin(requestId: string): Promise<void> {
  const safeId = sanitizeId(requestId);
  const path = `serviceWaitlist/${safeId}`;
  try {
    await updateDoc(doc(db, 'serviceWaitlist', safeId), {
      status: 'Notified',
      notifiedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export function subscribeOpenOrdersForShop(onData: (orders: Order[]) => void): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), where('status', '==', 'Ordered'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as Order)
        .filter((o) => !o.acceptedByShopId);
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

export function subscribeShopAcceptedOrders(
  shopId: string,
  onData: (orders: Order[]) => void
): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), where('acceptedByShopId', '==', shopId));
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

export async function acceptOrderByShop(orderId: string, shop: ShopAccount): Promise<void> {
  const safeId = sanitizeId(orderId);
  const path = `orders/${safeId}`;
  const orderRef = doc(db, 'orders', safeId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) {
        throw new Error('SHOP_CONFLICT:Order no longer exists.');
      }
      const existing = snap.data() as Order;
      if (existing.acceptedByShopId) {
        if (existing.acceptedByShopId === shop.id) {
          throw new Error('SHOP_CONFLICT:Your shop has already accepted this order.');
        }
        throw new Error(
          `SHOP_CONFLICT:Too late — already accepted by ${existing.acceptedByShopName || 'another shop'}.`
        );
      }
      if (existing.status !== 'Ordered') {
        throw new Error(
          `SHOP_CONFLICT:Order is already ${existing.status} and cannot be claimed.`
        );
      }

      const acceptedAtIso = new Date().toISOString();
      const nextHistory = [
        ...(existing.statusHistory || []).slice(-9),
        {
          status: 'Packed' as OrderStatus,
          timestamp: acceptedAtIso,
          note: `Order accepted & preparing at ${shop.shopName}`,
        },
      ];

      tx.update(orderRef, {
        acceptedByShopId: shop.id,
        acceptedByShopName: shop.shopName.trim().slice(0, 120),
        acceptedByShopPhone: shop.phone.replace(/\D/g, '').slice(0, 10),
        acceptedAt: acceptedAtIso,
        status: 'Packed',
        statusHistory: nextHistory,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('SHOP_CONFLICT:')) {
      throw new Error(error.message.replace('SHOP_CONFLICT:', ''));
    }
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

// 14. Delivery Rider Partner Portal & Live GPS Tracking
export function subscribeMyRider(uid: string, onData: (rider: RiderAccount | null) => void): Unsubscribe {
  const path = `riders/${uid}`;
  return onSnapshot(
    doc(db, 'riders', uid),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as RiderAccount) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path, auth);
    }
  );
}

export function subscribeAllRidersForAdmin(onData: (riders: RiderAccount[]) => void): Unsubscribe {
  const path = 'riders';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as RiderAccount);
      list.sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path, auth);
    }
  );
}

export async function saveRiderAccount(
  uid: string,
  email: string,
  input: {
    fullName: string;
    phone: string;
    vehicleType: RiderVehicleType;
    vehicleNumber?: string;
    city: string;
    pincode: string;
    isOnline: boolean;
  },
  isNew: boolean
): Promise<void> {
  const path = `riders/${uid}`;
  try {
    const ref = doc(db, 'riders', uid);
    const cleanVehicleNumber = input.vehicleNumber?.trim().toUpperCase().slice(0, 24);
    const payload: Record<string, unknown> = {
      email: email.trim().slice(0, 200),
      fullName: input.fullName.trim().slice(0, 100),
      phone: input.phone.replace(/\D/g, '').slice(0, 10),
      vehicleType: input.vehicleType,
      city: input.city.trim().slice(0, 80),
      pincode: input.pincode.replace(/\D/g, '').slice(0, 6),
      isOnline: Boolean(input.isOnline),
      updatedAt: serverTimestamp(),
    };

    if (cleanVehicleNumber) {
      payload.vehicleNumber = cleanVehicleNumber;
    } else if (!isNew) {
      payload.vehicleNumber = deleteField();
    }

    if (isNew) {
      await setDoc(ref, {
        ...payload,
        id: uid,
        uid,
        status: 'Active' as RiderAccountStatus,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path, auth);
  }
}

export async function updateRiderOnlineState(uid: string, isOnline: boolean): Promise<void> {
  const path = `riders/${uid}`;
  try {
    await updateDoc(doc(db, 'riders', uid), {
      isOnline: Boolean(isOnline),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export async function updateRiderStatusByAdmin(
  riderId: string,
  status: RiderAccountStatus
): Promise<void> {
  const path = `riders/${riderId}`;
  try {
    await updateDoc(doc(db, 'riders', riderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export function subscribeDeliveryQueueForRider(onData: (orders: Order[]) => void): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), where('status', 'in', ['Packed', 'Shipped']));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as Order)
        .filter((o) => !o.assignedRiderId);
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

export function subscribeRiderAssignedOrders(
  riderUid: string,
  onData: (orders: Order[]) => void
): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), where('assignedRiderId', '==', riderUid));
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

export async function claimOrderForDelivery(orderId: string, rider: RiderAccount): Promise<void> {
  const safeId = sanitizeId(orderId);
  const path = `orders/${safeId}`;
  const orderRef = doc(db, 'orders', safeId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) {
        throw new Error('RIDER_CONFLICT:Order no longer exists.');
      }
      const existing = snap.data() as Order;
      if (existing.assignedRiderId) {
        if (existing.assignedRiderId === rider.id) {
          throw new Error('RIDER_CONFLICT:This pickup is already assigned to you.');
        }
        throw new Error(
          `RIDER_CONFLICT:Already claimed by rider ${existing.assignedRiderName || 'another partner'}.`
        );
      }
      if (existing.status !== 'Packed' && existing.status !== 'Shipped') {
        throw new Error(
          `RIDER_CONFLICT:Order is ${existing.status} and cannot be claimed for pickup.`
        );
      }

      const nextHistory = [
        ...(existing.statusHistory || []).slice(-9),
        {
          status: existing.status,
          timestamp: new Date().toISOString(),
          note: `Delivery partner ${rider.fullName} assigned for pickup`,
        },
      ];

      tx.update(orderRef, {
        assignedRiderId: rider.id,
        assignedRiderName: rider.fullName.trim().slice(0, 100),
        assignedRiderPhone: rider.phone.replace(/\D/g, '').slice(0, 10),
        statusHistory: nextHistory,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('RIDER_CONFLICT:')) {
      throw new Error(error.message.replace('RIDER_CONFLICT:', ''));
    }
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export async function updateRiderOrderTracking(
  orderId: string,
  location: RiderLocation
): Promise<void> {
  if (
    !auth.currentUser ||
    !Number.isFinite(location.lat) ||
    !Number.isFinite(location.lng)
  ) {
    return;
  }
  const safeId = sanitizeId(orderId);
  const path = `orders/${safeId}`;
  try {
    await updateDoc(doc(db, 'orders', safeId), {
      riderLocation: {
        lat: Number(location.lat.toFixed(6)),
        lng: Number(location.lng.toFixed(6)),
        updatedAt: location.updatedAt.slice(0, 40),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
  }
}

export async function dispatchOrderByRider(
  order: Order,
  riderLocation?: RiderLocation
): Promise<string | undefined> {
  if (!auth.currentUser || auth.currentUser.uid !== order.assignedRiderId) {
    throw new Error('Only the assigned delivery partner can dispatch this order.');
  }
  if (order.status !== 'Packed' && order.status !== 'Shipped') {
    throw new Error(`Order is currently ${order.status} and cannot be dispatched again.`);
  }
  const path = `orders/${order.id}`;
  try {
    const shouldAssignCode = !order.deliveryCode && !order.deliveryCodeVerified;
    const assignedCode = shouldAssignCode ? generateDeliveryCode() : undefined;
    const riderName = order.assignedRiderName || 'Delivery partner';
    const nextHistory = [
      ...(order.statusHistory || []).slice(-9),
      {
        status: 'Out for Delivery' as OrderStatus,
        timestamp: new Date().toISOString(),
        note: `${riderName} is out for delivery · 4-digit delivery PIN sent to customer app`,
      },
    ];

    const payload: Record<string, unknown> = {
      status: 'Out for Delivery',
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    };
    if (shouldAssignCode && assignedCode) {
      payload.deliveryCode = assignedCode;
      payload.deliveryCodeGeneratedAt = new Date().toISOString();
      payload.deliveryCodeVerified = false;
    }
    if (riderLocation) {
      payload.riderLocation = {
        lat: Number(riderLocation.lat.toFixed(6)),
        lng: Number(riderLocation.lng.toFixed(6)),
        updatedAt: riderLocation.updatedAt.slice(0, 40),
      };
    }
    await updateDoc(doc(db, 'orders', order.id), payload);
    return assignedCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, auth);
    return undefined;
  }
}

