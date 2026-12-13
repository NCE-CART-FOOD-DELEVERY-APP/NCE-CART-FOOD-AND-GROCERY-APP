export type CategoryName =
  | 'Roti / Naan / Paratha'
  | 'Paneer Dishes'
  | 'Indian Vegetable'
  | 'Veg Starters'
  | 'Dal Dishes'
  | 'Chicken Curry Items'
  | 'Chinese'
  | 'Egg Items'
  | 'Biryani / Rice / Pulao'
  | 'Chicken Tandoori & Kebabs'
  | 'Non-Veg Starters'
  | 'Mutton Items'
  | 'Soup'
  | 'Raita'
  | 'Salad'
  | 'Fresh Produce'
  | 'Dairy & Bakery'
  | 'Hot Meals & Tiffins'
  | 'Snacks & Street Food'
  | 'Staples & Grains'
  | 'Beverages & Coffee'
  | 'Sweets & Desserts'
  | 'Meat & Seafood';

export const CATEGORIES: CategoryName[] = [
  'Roti / Naan / Paratha',
  'Paneer Dishes',
  'Indian Vegetable',
  'Veg Starters',
  'Dal Dishes',
  'Chicken Curry Items',
  'Chinese',
  'Egg Items',
  'Biryani / Rice / Pulao',
  'Chicken Tandoori & Kebabs',
  'Non-Veg Starters',
  'Mutton Items',
  'Soup',
  'Raita',
  'Salad',
  'Fresh Produce',
  'Dairy & Bakery',
  'Hot Meals & Tiffins',
  'Snacks & Street Food',
  'Staples & Grains',
  'Beverages & Coffee',
  'Sweets & Desserts',
  'Meat & Seafood',
];

export type DietaryType = 'Veg' | 'Non-Veg' | 'Vegan';

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductVariant {
  id: string;
  colorName?: string;
  colorHex?: string;
  optionLabel: string; // e.g., "500 g", "1 kg", "Regular Bowl", "Family Pack"
  priceDelta: number;
  stock: number;
}

export interface Product {
  id: string;
  title: string;
  brand: string;
  category: CategoryName;
  dietary?: DietaryType;
  unitLabel?: string;
  deliveryMinutes?: number;
  description: string;
  highlights: string[];
  specs: ProductSpec[];
  images: string[];
  mrp: number;
  price: number;
  stock: number;
  rating: number;
  reviewCount: number;
  variants?: ProductVariant[];
  isDealOfDay?: boolean;
  isBestSeller?: boolean;
  shopId?: string;
  shopName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: unknown;
}

export interface CartItem {
  id: string;
  userId: string;
  productId: string;
  title: string;
  brand: string;
  image: string;
  variantLabel?: string;
  price: number;
  mrp: number;
  quantity: number;
  savedForLater: boolean;
  updatedAt?: unknown;
}

export interface WishlistItem {
  productId: string;
  userId: string;
  title: string;
  brand: string;
  category: string;
  image: string;
  price: number;
  mrp: number;
  rating?: number;
  addedAt?: unknown;
}

export type AddressType = 'Home' | 'Work' | 'Other';

export interface Address {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  pincode: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  addressType: AddressType;
  deliveryInstructions?: string;
  isDefault?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShippingAddressSnapshot {
  fullName: string;
  phone: string;
  pincode: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  addressType: AddressType;
  deliveryInstructions?: string;
}

export type PaymentMethod = 'UPI' | 'Card' | 'NetBanking' | 'COD';
export type PaymentStatus = 'Paid' | 'Pending' | 'Refunded';
export type OrderStatus =
  | 'Ordered'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Return Requested';

export interface OrderItem {
  productId: string;
  title: string;
  brand: string;
  image: string;
  variantLabel?: string;
  price: number;
  mrp: number;
  quantity: number;
}

export interface OrderStatusStep {
  status: OrderStatus;
  timestamp: string;
  note: string;
}

export interface OrderFeedback {
  foodRating: number;
  deliveryRating: number;
  comment?: string;
  submittedAt: unknown;
}

export interface Order {
  id: string;
  userId: string;
  userEmail: string;
  items: OrderItem[];
  shippingAddress: ShippingAddressSnapshot;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  couponCode?: string;
  totalMrp: number;
  productDiscount: number;
  couponDiscount: number;
  deliveryCharge: number;
  finalAmount: number;
  status: OrderStatus;
  estimatedDelivery: string;
  statusHistory: OrderStatusStep[];
  feedback?: OrderFeedback;
  cancellationNote?: string;
  deliveryCode?: string;
  deliveryCodeGeneratedAt?: string;
  deliveryCodeVerified?: boolean;
  acceptedByShopId?: string;
  acceptedByShopName?: string;
  acceptedByShopPhone?: string;
  acceptedAt?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  assignedRiderId?: string;
  assignedRiderName?: string;
  assignedRiderPhone?: string;
  riderLocation?: RiderLocation;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RiderLocation {
  lat: number;
  lng: number;
  updatedAt: string;
}

export interface DeliveryPinNotification {
  id: string;
  orderId: string;
  deliveryCode: string;
  generatedAt: string;
  itemCount: number;
  finalAmount: number;
  estimatedDelivery: string;
  city: string;
}

export type GenderType = 'Female' | 'Male' | 'Other' | 'Prefer not to say';
export type DietaryPreference = 'All' | 'Veg' | 'Vegan' | 'Non-Veg';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  alternatePhone?: string;
  photoURL?: string;
  dateOfBirth?: string;
  gender?: GenderType;
  dietaryPreference?: DietaryPreference;
  deliveryInstructions?: string;
  defaultPincode?: string;
  defaultCity?: string;
  profileCompleted?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryLocation {
  pincode: string;
  city: string;
  state: string;
  estimatedMinutes: number;
  codAvailable: boolean;
}

export type AppView =
  | 'home'
  | 'catalog'
  | 'product'
  | 'cart'
  | 'wishlist'
  | 'checkout'
  | 'orders'
  | 'account'
  | 'admin'
  | 'shop'
  | 'rider';

export type ShopType =
  | 'Restaurant & Cloud Kitchen'
  | 'Grocery & Fresh Mart'
  | 'Bakery & Sweets'
  | 'Both Restaurant & Grocery';

export type ShopAccountStatus = 'Active' | 'Suspended';

export interface ShopAccount {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  shopName: string;
  shopType: ShopType;
  phone: string;
  address: string;
  city: string;
  pincode: string;
  serviceablePincodes?: string[];
  fssaiOrGst?: string;
  ownerAadhaarNumber?: string;
  ownerAadhaarImage?: string;
  aadhaarVerified?: boolean;
  isOpen: boolean;
  status: ShopAccountStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Storefront {
  id: string;
  shopName: string;
  shopType: ShopType;
  city: string;
  pincode: string;
  serviceablePincodes: string[];
  isOpen: boolean;
  status: ShopAccountStatus;
  updatedAt?: unknown;
}

export type ServiceWaitlistStatus = 'Pending' | 'Notified';

export interface ServiceWaitlistRequest {
  id: string;
  pincode: string;
  city?: string;
  email: string;
  phone?: string;
  userId?: string;
  status: ServiceWaitlistStatus;
  createdAt?: unknown;
  notifiedAt?: unknown;
}

export interface PincodeServiceabilityInfo {
  pincode: string;
  isValid: boolean;
  isServiceable: boolean;
  availableStorefronts: Storefront[];
  closedStorefronts: Storefront[];
  city: string;
  state: string;
}

export interface PromoBanner {
  id: string;
  eyebrow?: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetCategory: CategoryName | 'All';
  dealsOnly: boolean;
  promoCode?: string;
  image: string;
  isActive: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DealNotification {
  id: string;
  badge?: string;
  title: string;
  message: string;
  promoCode?: string;
  ctaLabel: string;
  targetCategory: CategoryName | 'All';
  dealsOnly: boolean;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SortOption =
  | 'relevance'
  | 'price_asc'
  | 'price_desc'
  | 'rating_desc'
  | 'newest';

export type RiderVehicleType = 'Bike' | 'Scooter' | 'Cycle' | 'EV Scooter';
export type RiderAccountStatus = 'Active' | 'Suspended';

export interface RiderAccount {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  vehicleType: RiderVehicleType;
  vehicleNumber?: string;
  city: string;
  pincode: string;
  isOnline: boolean;
  status: RiderAccountStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LegalTab = 'privacy' | 'terms' | 'refund';

export const APP_SUPPORT_EMAIL = 'rajeshmukhiya989@gmail.com';
