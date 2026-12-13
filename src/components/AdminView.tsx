import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  Bike,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Database,
  Eye,
  EyeOff,
  Image as ImageIcon,
  ImagePlus,
  IndianRupee,
  Link2,
  Loader2,
  MapPin,
  MessageSquareWarning,
  Package,
  PackageCheck,
  Pencil,
  PhoneCall,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { PRODUCT_IMAGE_PRESETS, SEED_PRODUCTS } from '../data/seedProducts';
import { uploadMarketplaceImage } from '../utils/imageUpload';
import { useStore } from '../context/StoreContext';
import { BOOTSTRAPPED_ADMIN_EMAILS } from '../lib/firebase';
import {
  type AdminPartnerRecord,
  cancelOrderWithNote,
  deleteProductById,
  generateOneTimeDeliveryCodeIfMissing,
  grantAdminAccess,
  markWaitlistNotifiedByAdmin,
  normalizeServiceablePincodes,
  revokeAdminAccess,
  saveProduct,
  subscribeAdminsForAdmin,
  subscribeAllRidersForAdmin,
  subscribeAllShopsForAdmin,
  subscribeAllUsersForAdmin,
  subscribeServiceWaitlistForAdmin,
  syncMissingStorefrontsFromShops,
  updateOrderByAdmin,
  updateRiderStatusByAdmin,
  updateShopAadhaarVerificationByAdmin,
  updateShopServicePincodesByAdmin,
  updateShopStatusByAdmin,
  verifyDeliveryCodeAndComplete,
} from '../services/marketplaceService';
import {
  CATEGORIES,
  type CategoryName,
  type DietaryType,
  type Order,
  type OrderStatus,
  type PaymentStatus,
  type Product,
  type ProductVariant,
  type RiderAccount,
  type ServiceWaitlistRequest,
  type ShopAccount,
  type UserProfile,
} from '../types';
import {
  formatAadhaarDisplay,
  formatINR,
  formatTimestampWithTime,
  maskAadhaarNumber,
  sanitizeId,
} from '../utils/format';
import { AdminBannerManager } from './AdminBannerManager';
import { AdminNotificationManager } from './AdminNotificationManager';
import { ProductImage } from './ProductImage';

const ALL_ORDER_STATUSES: OrderStatus[] = [
  'Ordered',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Return Requested',
];

type AdminOrderGroup = 'active' | 'cancelled' | 'delivered';

interface AdminOrderGroupMeta {
  id: AdminOrderGroup;
  label: string;
  subtitle: string;
  emptyText: string;
  activeCardClass: string;
  iconBgClass: string;
  badgeClass: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_ORDER_GROUPS: AdminOrderGroupMeta[] = [
  {
    id: 'active',
    label: 'Active Orders',
    subtitle: 'Accept, pack, dispatch, deliver & cancel',
    emptyText: 'No active orders right now.',
    activeCardClass: 'border-[#FC8019] bg-orange-50/70 ring-2 ring-orange-100',
    iconBgClass: 'bg-orange-100 text-[#FC8019]',
    badgeClass: 'bg-orange-50 text-[#FC8019] border-orange-200',
    Icon: Sparkles,
  },
  {
    id: 'cancelled',
    label: 'Cancelled Orders',
    subtitle: 'Cancelled orders & customer notes',
    emptyText: 'No cancelled orders.',
    activeCardClass: 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-100',
    iconBgClass: 'bg-rose-100 text-rose-700',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: XCircle,
  },
  {
    id: 'delivered',
    label: 'Delivered Orders',
    subtitle: 'Completed orders & customer feedback',
    emptyText: 'No delivered orders yet.',
    activeCardClass: 'border-[#15803D] bg-emerald-50/70 ring-2 ring-emerald-100',
    iconBgClass: 'bg-emerald-100 text-[#15803D]',
    badgeClass: 'bg-emerald-50 text-[#15803D] border-emerald-200',
    Icon: CheckCircle2,
  },
];

const ORDER_STATUS_META: Record<
  OrderStatus,
  { badgeClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  Ordered: { badgeClass: 'bg-orange-50 text-[#FC8019] border-orange-200', Icon: Clock },
  Packed: { badgeClass: 'bg-amber-50 text-amber-800 border-amber-200', Icon: ChefHat },
  Shipped: { badgeClass: 'bg-sky-50 text-sky-700 border-sky-200', Icon: PackageCheck },
  'Out for Delivery': { badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200', Icon: Bike },
  Delivered: { badgeClass: 'bg-emerald-50 text-[#15803D] border-emerald-200', Icon: CheckCircle2 },
  Cancelled: { badgeClass: 'bg-rose-50 text-rose-700 border-rose-200', Icon: XCircle },
  'Return Requested': { badgeClass: 'bg-amber-50 text-amber-800 border-amber-200', Icon: RotateCcw },
};

function getOrderGroup(status: OrderStatus): AdminOrderGroup {
  if (status === 'Cancelled') return 'cancelled';
  if (status === 'Delivered') return 'delivered';
  return 'active';
}

function formatTelHref(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `tel:+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `tel:+${digits}`;
  return `tel:+${digits}`;
}

const CANCEL_REASON_PRESETS = [
  'Item or dish is currently out of stock at kitchen/store',
  'Kitchen is closed or unable to fulfill orders right now',
  'Delivery partner unavailable in your area due to weather/demand',
  'Unable to verify delivery address or contact phone number',
  'Cancelled upon customer request',
];

export const AdminView: React.FC = () => {
  const {
    user,
    isAdmin,
    adminOrders,
    readAdminOrderNotifIds,
    markAdminOrderNotifRead,
    adminSoundEnabled,
    toggleAdminSound,
    testAdminOrderSound,
    adminFocusOrderRequest,
    clearAdminFocusOrderRequest,
    products,
    banners,
    dealNotifications,
    catalogSeededInDb,
    seedDatabaseCatalog,
    goBack,
    setShowAuthModal,
    notify,
  } = useStore();

  const [tab, setTab] = useState<
    'overview' | 'products' | 'orders' | 'banners' | 'notifications' | 'partners'
  >('overview');
  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>([]);
  const [adminPartners, setAdminPartners] = useState<AdminPartnerRecord[]>([]);
  const [registeredShops, setRegisteredShops] = useState<ShopAccount[]>([]);
  const [busyShopId, setBusyShopId] = useState<string | null>(null);
  const [busyShopKycId, setBusyShopKycId] = useState<string | null>(null);
  const [revealedShopAadhaarIds, setRevealedShopAadhaarIds] = useState<Record<string, boolean>>({});
  const [previewingAadhaarShop, setPreviewingAadhaarShop] = useState<ShopAccount | null>(null);
  const [shopPincodeDrafts, setShopPincodeDrafts] = useState<Record<string, string>>({});
  const [busyShopPincodeId, setBusyShopPincodeId] = useState<string | null>(null);
  const [registeredRiders, setRegisteredRiders] = useState<RiderAccount[]>([]);
  const [busyRiderId, setBusyRiderId] = useState<string | null>(null);
  const [serviceWaitlist, setServiceWaitlist] = useState<ServiceWaitlistRequest[]>([]);
  const [busyWaitlistId, setBusyWaitlistId] = useState<string | null>(null);
  const backfilledStorefrontsRef = useRef(false);
  const [searchProd, setSearchProd] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderGroup, setOrderGroup] = useState<AdminOrderGroup>('active');
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerEmailInput, setPartnerEmailInput] = useState('');
  const [busyPartnerId, setBusyPartnerId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const openOrderGroup = (group: AdminOrderGroup) => {
    setOrderGroup(group);
    setTab('orders');
  };

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [adminFullPrice, setAdminFullPrice] = useState('');
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [productImageMode, setProductImageMode] = useState<'upload' | 'preset' | 'url'>('upload');
  const [usingAutoPreset, setUsingAutoPreset] = useState(false);
  const [uploadingProductImages, setUploadingProductImages] = useState(false);
  const [isDraggingProductImg, setIsDraggingProductImg] = useState(false);
  const [productUrlInput, setProductUrlInput] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const productFileInputRef = useRef<HTMLInputElement | null>(null);

  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [cancelIssueNote, setCancelIssueNote] = useState('');
  const [markRefundedOnCancel, setMarkRefundedOnCancel] = useState(false);
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [codPaidFlags, setCodPaidFlags] = useState<Record<string, boolean>>({});
  const [busyDeliveryActionId, setBusyDeliveryActionId] = useState<string | null>(null);
  const [focusedPinOrderId, setFocusedPinOrderId] = useState<string | null>(null);

  const openCancelOrderModal = (order: Order) => {
    const existingNote =
      order.cancellationNote ||
      [...(order.statusHistory || [])].reverse().find((s) => s.status === 'Cancelled')?.note ||
      '';
    setCancellingOrder(order);
    setCancelIssueNote(existingNote);
    setMarkRefundedOnCancel(order.paymentStatus === 'Paid');
  };

  const handleConfirmCancelOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingOrder) return;
    const trimmed = cancelIssueNote.trim();
    if (trimmed.length < 3) {
      notify('Please write a clear note or issue reason for the customer', 'error');
      return;
    }
    setSubmittingCancel(true);
    try {
      const nextPayment: PaymentStatus =
        cancellingOrder.paymentStatus === 'Paid' && markRefundedOnCancel
          ? 'Refunded'
          : cancellingOrder.paymentStatus;
      await cancelOrderWithNote(cancellingOrder, trimmed, nextPayment);
      markAdminOrderNotifRead(cancellingOrder.id);
      notify(`Order ${cancellingOrder.id} cancelled & note sent to customer`);
      setCancellingOrder(null);
      setCancelIssueNote('');
    } catch {
      notify('Could not cancel order. Please try again.', 'error');
    } finally {
      setSubmittingCancel(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    const unsubUsers = subscribeAllUsersForAdmin(setRegisteredUsers);
    const unsubAdmins = subscribeAdminsForAdmin(setAdminPartners);
    const unsubShops = subscribeAllShopsForAdmin(setRegisteredShops);
    const unsubRiders = subscribeAllRidersForAdmin(setRegisteredRiders);
    const unsubWaitlist = subscribeServiceWaitlistForAdmin(setServiceWaitlist);
    return () => {
      unsubUsers();
      unsubAdmins();
      unsubShops();
      unsubRiders();
      unsubWaitlist();
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || registeredShops.length === 0 || backfilledStorefrontsRef.current) return;
    backfilledStorefrontsRef.current = true;
    void syncMissingStorefrontsFromShops(registeredShops).catch(() => {
      // ignore background backfill error
    });
  }, [isAdmin, registeredShops]);

  useEffect(() => {
    if (!adminFocusOrderRequest) return;
    const { orderId } = adminFocusOrderRequest;
    const matched = adminOrders.find((o) => o.id === orderId);
    setTab('orders');
    setOrderGroup(matched ? getOrderGroup(matched.status) : 'active');
    setOrderSearch('');
    setHighlightedOrderId(orderId);
    clearAdminFocusOrderRequest();

    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`admin-order-${orderId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    const clearHighlightTimer = window.setTimeout(() => {
      setHighlightedOrderId((curr) => (curr === orderId ? null : curr));
    }, 4500);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearHighlightTimer);
    };
  }, [adminFocusOrderRequest, adminOrders, clearAdminFocusOrderRequest]);

  const analytics = useMemo(() => {
    const validOrders = adminOrders.filter((o) => o.status !== 'Cancelled');
    const totalRevenue = validOrders.reduce((s, o) => s + o.finalAmount, 0);
    const lowStockProducts = products.filter((p) => p.stock <= 5);

    const revByCategory = CATEGORIES.map((cat) => {
      const catRevenue = validOrders.reduce((sum, o) => {
        const itemsTotal = o.items
          .filter((item) => {
            const p = products.find((prod) => prod.id === item.productId);
            return p?.category === cat;
          })
          .reduce((iSum, item) => iSum + item.price * item.quantity, 0);
        return sum + itemsTotal;
      }, 0);
      const catalogCount = products.filter((p) => p.category === cat).length;
      return { category: cat, revenue: catRevenue, catalogCount };
    });

    const maxCatRev = Math.max(1, ...revByCategory.map((r) => r.revenue));

    const statusCounts = ALL_ORDER_STATUSES.map((st) => ({
      status: st,
      count: adminOrders.filter((o) => o.status === st).length,
    })).filter((s) => s.count > 0);

    return {
      totalRevenue,
      totalOrders: adminOrders.length,
      activeProducts: products.length,
      lowStockProducts,
      revByCategory,
      maxCatRev,
      statusCounts,
    };
  }, [adminOrders, products]);

  const filteredProducts = useMemo(() => {
    const q = searchProd.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, searchProd]);

  const orderGroupStats = useMemo(() => {
    const stats: Record<AdminOrderGroup, { count: number; amount: number }> = {
      active: { count: 0, amount: 0 },
      cancelled: { count: 0, amount: 0 },
      delivered: { count: 0, amount: 0 },
    };
    for (const o of adminOrders) {
      const grp = getOrderGroup(o.status);
      stats[grp].count += 1;
      stats[grp].amount += o.finalAmount;
    }
    return stats;
  }, [adminOrders]);

  const filteredAdminOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return adminOrders.filter((o) => {
      if (getOrderGroup(o.status) !== orderGroup) {
        return false;
      }
      if (!q) return true;
      const matchesMeta =
        o.id.toLowerCase().includes(q) ||
        o.shippingAddress.fullName.toLowerCase().includes(q) ||
        o.shippingAddress.phone.toLowerCase().includes(q) ||
        o.shippingAddress.city.toLowerCase().includes(q) ||
        o.shippingAddress.pincode.toLowerCase().includes(q) ||
        o.userEmail.toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q);
      const matchesItems = o.items.some(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.brand.toLowerCase().includes(q) ||
          (item.variantLabel || '').toLowerCase().includes(q)
      );
      return matchesMeta || matchesItems;
    });
  }, [adminOrders, orderSearch, orderGroup]);

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-14 text-center">
        <ShieldAlert className="w-12 h-12 text-amber-600 mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-slate-900">Seller / Admin Sign-In Required</h1>
        <p className="text-sm text-slate-500 mt-1 mb-6">
          Sign in with an authorized NCE CART seller/admin account to access analytics, catalog CRUD, and order fulfillment.
        </p>
        <button
          type="button"
          onClick={() => setShowAuthModal(true)}
          className="px-6 py-2.5 bg-[#FC8019] text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Login as Seller / Admin
        </button>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-14 text-center">
        <ShieldAlert className="w-12 h-12 text-rose-600 mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-slate-900">Restricted Access</h1>
        <p className="text-sm text-slate-600 mt-2">
          Signed in as <span className="font-mono">{user.email}</span>. Seller/Admin Portal access requires verified administrator permissions.
        </p>
      </main>
    );
  }

  const openEditProductModal = (product: Product) => {
    const firstImg = product.images[0] || '';
    const isUploaded = /^data:image\//i.test(firstImg);
    const isPreset = PRODUCT_IMAGE_PRESETS.some((preset) => preset.url === firstImg);
    setIsNewProduct(false);
    setUsingAutoPreset(false);
    setProductImageMode(isUploaded ? 'upload' : isPreset ? 'preset' : 'url');
    setProductUrlInput(!isUploaded && !isPreset ? firstImg : '');
    const fullVar =
      product.variants && product.variants.length > 1
        ? product.variants.find((v) => /full/i.test(v.optionLabel)) || product.variants[1]
        : undefined;
    setAdminFullPrice(
      fullVar && fullVar.priceDelta > 0 ? String(product.price + fullVar.priceDelta) : ''
    );
    setEditingProduct({
      ...product,
      images: product.images.length > 0 ? [...product.images] : [PRODUCT_IMAGE_PRESETS[0].url],
    });
  };

  const openNewProductModal = () => {
    setIsNewProduct(true);
    setUsingAutoPreset(true);
    setProductImageMode('upload');
    setProductUrlInput('');
    setAdminFullPrice('');
    setEditingProduct({
      id: `food_${Date.now()}`,
      title: '',
      brand: '',
      category: 'Fresh Produce',
      dietary: 'Veg',
      unitLabel: '500 g Pack',
      deliveryMinutes: 20,
      description: '',
      highlights: [''],
      specs: [
        { label: 'Pack Size', value: '500 g' },
        { label: 'Shelf Life', value: '3 Days' },
      ],
      images: [PRODUCT_IMAGE_PRESETS[0].url],
      mrp: 299,
      price: 229,
      stock: 25,
      rating: 4.7,
      reviewCount: 0,
      isDealOfDay: false,
      isBestSeller: false,
    });
  };

  const handleProductImageFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !editingProduct) return;
    const baseImages = usingAutoPreset ? [] : editingProduct.images;
    const remainingSlots = Math.max(0, 6 - baseImages.length);
    if (remainingSlots <= 0) {
      notify('Maximum 6 images allowed per product. Remove one to upload another.', 'info');
      return;
    }

    const files = Array.from(fileList).slice(0, remainingSlots);
    setUploadingProductImages(true);
    try {
      const uploadedUrls: string[] = [];
      let anyCloud = false;
      for (const file of files) {
        const uploaded = await uploadMarketplaceImage(file, 'products', 'product');
        uploadedUrls.push(uploaded.url);
        if (uploaded.storedInCloud) anyCloud = true;
      }
      if (uploadedUrls.length > 0) {
        setUsingAutoPreset(false);
        setProductImageMode('upload');
        setEditingProduct((prev) => {
          if (!prev) return prev;
          const prevBase = usingAutoPreset ? [] : prev.images;
          return {
            ...prev,
            images: [...prevBase, ...uploadedUrls].slice(0, 6),
          };
        });
        notify(
          uploadedUrls.length === 1
            ? anyCloud
              ? 'Product image uploaded to cloud storage'
              : 'Product image uploaded and optimized'
            : anyCloud
              ? `${uploadedUrls.length} product images uploaded to cloud storage`
              : `${uploadedUrls.length} product images uploaded`
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not upload product image';
      notify(message, 'error');
    } finally {
      setUploadingProductImages(false);
    }
  };

  const handleAddProductImageUrl = () => {
    if (!editingProduct) return;
    const trimmed = productUrlInput.trim();
    if (!trimmed) return;
    if (
      !trimmed.startsWith('https://') &&
      !trimmed.startsWith('http://') &&
      !trimmed.startsWith('/src/assets/images/')
    ) {
      notify('Enter a valid image URL starting with https://', 'error');
      return;
    }
    const baseImages = usingAutoPreset ? [] : editingProduct.images;
    if (baseImages.length >= 6) {
      notify('Maximum 6 images allowed per product', 'info');
      return;
    }
    setUsingAutoPreset(false);
    setEditingProduct({
      ...editingProduct,
      images: [...baseImages.filter((img) => img !== trimmed), trimmed].slice(0, 6),
    });
    setProductUrlInput('');
    notify('Image URL added to product');
  };

  const handleSaveProductForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (editingProduct.title.trim().length < 3 || editingProduct.description.trim().length < 10) {
      notify('Title (min 3 chars) and description (min 10 chars) are required', 'error');
      return;
    }
    if (editingProduct.price > editingProduct.mrp) {
      notify('Selling price cannot exceed MRP', 'error');
      return;
    }
    if (editingProduct.images.filter(Boolean).length === 0) {
      notify('Please upload or choose at least 1 product image', 'error');
      return;
    }
    const hasFull = adminFullPrice.trim().length > 0;
    const fullVal = hasFull ? Math.round(Number(adminFullPrice)) : 0;
    if (hasFull && (!Number.isFinite(fullVal) || fullVal <= editingProduct.price)) {
      notify('Full Plate price must be higher than Half / base selling price', 'error');
      return;
    }
    const safeProdId = sanitizeId(editingProduct.id);
    const wasHalfFullOnly =
      editingProduct.variants?.length === 2 &&
      editingProduct.variants.some((v) => /half/i.test(v.optionLabel)) &&
      editingProduct.variants.some((v) => /full/i.test(v.optionLabel));
    const nextVariants: ProductVariant[] | undefined = hasFull
      ? [
          {
            id: `${safeProdId}_half`,
            optionLabel: 'Half Plate',
            priceDelta: 0,
            stock: Math.max(1, editingProduct.stock),
          },
          {
            id: `${safeProdId}_full`,
            optionLabel: 'Full Plate',
            priceDelta: fullVal - editingProduct.price,
            stock: Math.max(1, editingProduct.stock),
          },
        ]
      : wasHalfFullOnly
        ? []
        : editingProduct.variants;
    const rawUnit = (editingProduct.unitLabel || '').trim();
    const nextUnitLabel = hasFull
      ? !rawUnit || rawUnit === '500 g Pack' || rawUnit === '1 Plate' || /^Half\b/i.test(rawUnit)
        ? `Half ₹${editingProduct.price} · Full ₹${fullVal}`.slice(0, 40)
        : rawUnit.slice(0, 40)
      : rawUnit.slice(0, 40) || undefined;

    setSavingProduct(true);
    try {
      await saveProduct(
        {
          ...editingProduct,
          id: safeProdId,
          unitLabel: nextUnitLabel,
          ...(nextVariants ? { variants: nextVariants } : {}),
        },
        isNewProduct
      );
      notify(isNewProduct ? 'Product added to catalog' : 'Product updated');
      setEditingProduct(null);
      setAdminFullPrice('');
      setUsingAutoPreset(false);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedDatabaseCatalog();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="mt-1 p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Seller & Admin Dashboard
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Catalog management, inventory alerts, and real-time order fulfillment
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={toggleAdminSound}
            className={`px-3 py-2 border text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
              adminSoundEnabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {adminSoundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            {adminSoundEnabled ? 'Order Sound: On' : 'Order Sound: Muted'}
          </button>
          {adminSoundEnabled && (
            <button
              type="button"
              onClick={testAdminOrderSound}
              className="px-2.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
            >
              Test Chime
            </button>
          )}
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeed}
            className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-[#FC8019]" />
            {seeding
              ? 'Syncing...'
              : catalogSeededInDb
                ? `Reset / Sync ${SEED_PRODUCTS.length} Menu & Grocery Items`
                : `Seed ${SEED_PRODUCTS.length} Menu & Grocery Items`}
          </button>
          <button
            type="button"
            onClick={openNewProductModal}
            className="px-4 py-2 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-full sm:w-fit max-w-full overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'overview', label: 'Analytics Overview' },
            { id: 'products', label: `Products (${products.length})` },
            { id: 'orders', label: `Orders (${adminOrders.length})` },
            { id: 'banners', label: `Banners & Deals (${banners.length})` },
            { id: 'notifications', label: `Deal Alerts (${dealNotifications.length})` },
            {
              id: 'partners',
              label: `Partners & Coverage (${BOOTSTRAPPED_ADMIN_EMAILS.length + adminPartners.filter((a) => !(BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(a.email.toLowerCase())).length}${serviceWaitlist.filter((w) => w.status === 'Pending').length > 0 ? ` · ${serviceWaitlist.filter((w) => w.status === 'Pending').length} Waitlist` : ''})`,
            },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-2 ${
              tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>{t.label}</span>
            {t.id === 'orders' && orderGroupStats.active.count > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-[#FC8019] text-white text-[10px] font-bold tabular-nums">
                {orderGroupStats.active.count} Active
              </span>
            )}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-8">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Total Revenue</span>
                <IndianRupee className="w-4 h-4 text-[#FC8019]" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {formatINR(analytics.totalRevenue)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Excludes cancelled orders</p>
            </div>

            <button
              type="button"
              onClick={() => openOrderGroup('active')}
              className="bg-white border border-slate-200 hover:border-[#FC8019] rounded-2xl p-5 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Total Orders</span>
                <ShoppingBag className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {analytics.totalOrders}
              </p>
              <p className="mt-1 text-xs text-[#FC8019] font-semibold">Manage Active Orders →</p>
            </button>

            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Active Products</span>
                <Package className="w-4 h-4 text-amber-600" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {analytics.activeProducts}
              </p>
              <p className="mt-1 text-xs text-slate-500">Across {CATEGORIES.length} categories</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Low Stock Alerts</span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-rose-700 tabular-nums">
                {analytics.lowStockProducts.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">Items with ≤ 5 units left</p>
            </div>
          </div>

          {/* Revenue / Category Breakdown & Low Stock Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Category Revenue & Catalog Depth
                </h2>
                <span className="text-xs text-slate-500">INR (₹)</span>
              </div>
              <div className="space-y-3.5">
                {analytics.revByCategory.map((row) => {
                  const pct =
                    analytics.totalRevenue > 0
                      ? Math.max(4, Math.round((row.revenue / analytics.maxCatRev) * 100))
                      : Math.round((row.catalogCount / Math.max(1, products.length)) * 100);
                  return (
                    <div key={row.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-semibold text-slate-800">
                          {row.category} ({row.catalogCount} SKUs)
                        </span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatINR(row.revenue)}
                        </span>
                      </div>
                      <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#FC8019] rounded-full transition-all"
                          style={{ width: `${row.revenue > 0 ? pct : 6}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Low Stock Alerts (≤ 5 units)
              </h2>
              {analytics.lowStockProducts.length === 0 ? (
                <p className="text-sm text-slate-500">All catalog products have healthy inventory.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {analytics.lowStockProducts.map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{p.title}</p>
                        <p className="text-xs text-slate-500">{p.category} · {formatINR(p.price)}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs font-bold text-rose-700 bg-rose-50 px-2 py-1 rounded tabular-nums">
                          {p.stock} left
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditProductModal(p)}
                          className="text-xs font-semibold text-[#FC8019] hover:underline cursor-pointer"
                        >
                          Restock
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Orders Summary (3 Sections)
                </p>
                <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                  {ADMIN_ORDER_GROUPS.map((grp) => {
                    const count = orderGroupStats[grp.id].count;
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => openOrderGroup(grp.id)}
                        className={`px-3 py-1.5 rounded-lg border font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          count > 0
                            ? grp.badgeClass
                            : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span>{grp.label}:</span>
                        <strong>{count}</strong>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* PRODUCTS TAB */}
      {tab === 'products' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="search"
              value={searchProd}
              onChange={(e) => setSearchProd(e.target.value)}
              placeholder="Filter products by title, brand, or category..."
              className="h-10 px-3.5 border border-slate-300 rounded-lg text-sm w-full sm:w-80 focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
            />
            <button
              type="button"
              onClick={openNewProductModal}
              className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Product
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Product</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3 text-right">Price</th>
                  <th className="px-5 py-3 text-right">MRP</th>
                  <th className="px-5 py-3 text-right">Stock</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-10 rounded-md bg-[#F1F5F9] overflow-hidden shrink-0">
                          <ProductImage
                            src={p.images[0]}
                            alt={p.title}
                            category={p.category}
                            title={p.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 max-w-xs">
                          <p className="font-semibold text-slate-900 truncate">{p.title}</p>
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="text-xs text-slate-500">{p.brand}</span>
                            {p.shopName && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-[#FC8019] text-[10px] font-bold">
                                <Store className="w-2.5 h-2.5 shrink-0" />
                                {p.shopName}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{p.category}</td>
                    <td className="px-5 py-3.5 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatINR(p.price)}
                    </td>
                    <td className="px-5 py-3.5 text-right text-slate-400 line-through tabular-nums whitespace-nowrap">
                      {formatINR(p.mrp)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      <span className={p.stock <= 5 ? 'text-rose-700 font-bold' : 'text-slate-700'}>
                        {p.stock}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditProductModal(p)}
                          className="p-1.5 text-slate-500 hover:text-[#FC8019] rounded-lg hover:bg-orange-50 cursor-pointer"
                          aria-label={`Edit ${p.title}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteProductById(p.id);
                            notify(`Deleted "${p.title}"`, 'info');
                          }}
                          className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                          aria-label={`Delete ${p.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ORDERS TAB (3 Steps: Active Orders, Cancelled Orders, Delivered Orders) */}
      {tab === 'orders' && (() => {
        const activeGroupMeta =
          ADMIN_ORDER_GROUPS.find((g) => g.id === orderGroup) || ADMIN_ORDER_GROUPS[0];
        const isActiveControlTab = orderGroup === 'active';

        const renderAdminOrderCard = (o: Order) => {
          const totalItemUnits = o.items.reduce((sum, item) => sum + item.quantity, 0);
          const statusSteps = o.statusHistory || [];
          const cancelNote =
            o.cancellationNote ||
            (o.status === 'Cancelled'
              ? [...statusSteps].reverse().find((s) => s.status === 'Cancelled')?.note
              : undefined);

          const statusMeta = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.Ordered;
          const StatusBadgeIcon = statusMeta.Icon;

          const quickNextStep: {
            nextStatus: OrderStatus;
            label: string;
            note: string;
            btnClass: string;
          } | null =
            o.status === 'Ordered'
              ? {
                  nextStatus: 'Packed',
                  label: 'Accept Order',
                  note: 'Order accepted by Restaurant Partner',
                  btnClass: 'bg-[#15803D] hover:bg-[#166534] text-white',
                }
              : o.status === 'Packed'
                ? {
                    nextStatus: 'Shipped',
                    label: 'Mark Picked Up',
                    note: 'Order packed and handed over to delivery partner',
                    btnClass: 'bg-sky-600 hover:bg-sky-700 text-white',
                  }
                : o.status === 'Shipped'
                  ? {
                      nextStatus: 'Out for Delivery',
                      label: 'Dispatch Rider (Send PIN)',
                      note: 'Rider is out for delivery · 4-digit delivery PIN sent to customer app notification',
                      btnClass: 'bg-[#FC8019] hover:bg-[#E86F0C] text-white',
                    }
                  : o.status === 'Out for Delivery' && (!o.deliveryCode || o.deliveryCodeVerified)
                    ? {
                        nextStatus: 'Delivered',
                        label: 'Mark Delivered',
                        note: 'Order delivered to customer doorstep',
                        btnClass: 'bg-[#15803D] hover:bg-[#166534] text-white',
                      }
                    : null;

          return (
            <article
              key={o.id}
              id={`admin-order-${o.id}`}
              className={`bg-white border rounded-2xl overflow-hidden shadow-xs transition-all ${
                highlightedOrderId === o.id
                  ? 'border-[#FC8019] ring-2 ring-[#FC8019]/40'
                  : 'border-slate-200'
              }`}
            >
              {/* Top Order Metadata Strip */}
              <div className="bg-slate-50 border-b border-slate-200 px-5 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3 flex-1">
                  <div>
                    <span className="text-slate-500 block">Order ID</span>
                    <span className="font-mono font-bold text-slate-900 break-all">{o.id}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Placed On</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {formatTimestampWithTime(o.createdAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Est. Delivery / Window</span>
                    <span className="font-semibold text-slate-800">{o.estimatedDelivery}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Total Amount</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatINR(o.finalAmount)} · {o.paymentMethod} ({o.paymentStatus})
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap shrink-0 pt-2 xl:pt-0 border-t xl:border-t-0 border-slate-200/80">
                  {o.acceptedByShopName ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#15803D] font-bold">
                      <Store className="w-3.5 h-3.5 shrink-0" />
                      <span>Shop: {o.acceptedByShopName}</span>
                    </span>
                  ) : o.status === 'Ordered' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[#FC8019] font-bold">
                      <Store className="w-3.5 h-3.5 shrink-0" />
                      <span>Broadcast Open</span>
                    </span>
                  ) : null}
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold tabular-nums">
                    {o.items.length} {o.items.length === 1 ? 'item' : 'items'} · {totalItemUnits}{' '}
                    {totalItemUnits === 1 ? 'unit' : 'units'}
                  </span>
                  {o.status === 'Delivered' && orderGroup === 'delivered' && o.deliveryCodeVerified && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#15803D] font-bold">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Delivery PIN Verified</span>
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-bold ${statusMeta.badgeClass}`}
                  >
                    <StatusBadgeIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{o.status}</span>
                  </span>
                </div>
              </div>

              {/* Customer Contact Bar + Order Controls (Controls live inside Active Orders) */}
              <div className="px-5 py-3 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-900">{o.shippingAddress.fullName}</span>
                  <span>·</span>
                  <span className="font-mono">+91 {o.shippingAddress.phone}</span>
                  {formatTelHref(o.shippingAddress.phone) && (
                    <a
                      href={formatTelHref(o.shippingAddress.phone)}
                      aria-label={`Call ${o.shippingAddress.fullName} at +91 ${o.shippingAddress.phone}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-bold transition-colors whitespace-nowrap"
                    >
                      <PhoneCall className="w-3 h-3 shrink-0" />
                      <span>Call Now</span>
                    </a>
                  )}
                  <span>·</span>
                  <span className="text-slate-500">{o.userEmail}</span>
                </div>

                {isActiveControlTab && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      aria-label={`Payment status for ${o.id}`}
                      value={o.paymentStatus}
                      onChange={async (e) => {
                        try {
                          await updateOrderByAdmin(o, o.status, e.target.value as PaymentStatus);
                          notify(`Updated payment status for ${o.id}`);
                        } catch {
                          notify('Could not update payment status for this order.', 'error');
                        }
                      }}
                      className="h-8 px-2.5 border border-slate-200 rounded-lg text-xs font-medium bg-white cursor-pointer"
                    >
                      <option value="Pending">Pending ({o.paymentMethod})</option>
                      <option value="Paid">Paid ({o.paymentMethod})</option>
                      <option value="Refunded">Refunded</option>
                    </select>

                    {o.paymentMethod !== 'COD' && o.paymentStatus === 'Pending' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await updateOrderByAdmin(
                              o,
                              o.status,
                              'Paid',
                              `Razorpay payment of ₹${o.finalAmount} verified by seller${
                                o.razorpayPaymentId ? ` (Ref: ${o.razorpayPaymentId})` : ''
                              }`
                            );
                            notify(`Verified & marked ${o.id} as Paid`);
                          } catch {
                            notify('Could not verify payment status for this order.', 'error');
                          }
                        }}
                        className="h-8 px-2.5 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verify Paid
                      </button>
                    )}

                    {o.status === 'Ordered' && !readAdminOrderNotifIds.includes(o.id) && (
                      <button
                        type="button"
                        onClick={() => {
                          markAdminOrderNotifRead(o.id);
                          notify(`Marked order ${o.id} as seen`, 'info');
                        }}
                        className="h-8 px-2.5 border border-orange-200 bg-orange-50 hover:bg-orange-100 text-[#FC8019] text-xs font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Seen
                      </button>
                    )}

                    {quickNextStep && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            markAdminOrderNotifRead(o.id);
                            const generatedCode = await updateOrderByAdmin(
                              o,
                              quickNextStep.nextStatus,
                              o.paymentStatus,
                              quickNextStep.note
                            );
                            if (quickNextStep.nextStatus === 'Out for Delivery' && generatedCode) {
                              notify(
                                `Order ${o.id} dispatched! 4-digit delivery PIN sent to customer app notification.`
                              );
                            } else {
                              notify(`Moved order ${o.id} to ${quickNextStep.nextStatus}`);
                            }
                          } catch {
                            notify('Could not update order status. Please try again.', 'error');
                          }
                        }}
                        className={`h-8 px-3 text-xs font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${quickNextStep.btnClass}`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {quickNextStep.label}
                      </button>
                    )}

                    <select
                      aria-label={`Fulfillment status for ${o.id}`}
                      value={o.status}
                      onChange={async (e) => {
                        const nextSt = e.target.value as OrderStatus;
                        if (nextSt === 'Cancelled') {
                          openCancelOrderModal(o);
                          return;
                        }
                        if (
                          nextSt === 'Delivered' &&
                          o.status === 'Out for Delivery' &&
                          o.deliveryCode &&
                          !o.deliveryCodeVerified
                        ) {
                          setFocusedPinOrderId(o.id);
                          notify(
                            'Enter the customer’s 4-digit delivery PIN in the Rider Handover box below to complete delivery.',
                            'info'
                          );
                          return;
                        }
                        try {
                          markAdminOrderNotifRead(o.id);
                          const generatedCode = await updateOrderByAdmin(o, nextSt);
                          if (nextSt === 'Out for Delivery' && generatedCode) {
                            notify(
                              `Order ${o.id} is Out for Delivery! 4-digit delivery PIN sent to customer notification.`
                            );
                          } else {
                            notify(`Updated order ${o.id} to ${nextSt}`);
                          }
                        } catch {
                          notify('Could not update order status. Please try again.', 'error');
                        }
                      }}
                      className="h-8 px-2.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white text-slate-900 cursor-pointer"
                    >
                      {ALL_ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => openCancelOrderModal(o)}
                      className="h-8 px-2.5 border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquareWarning className="w-3.5 h-3.5" />
                      Cancel &amp; Note
                    </button>
                  </div>
                )}
              </div>

              <div className="p-5 space-y-5">
                {/* Rider Handover & One-Time 4-Digit Delivery Code Verification Panel */}
                {isActiveControlTab && o.status === 'Out for Delivery' && !o.deliveryCodeVerified && (
                  <div
                    className={`rounded-2xl border p-4 space-y-3.5 transition-all ${
                      focusedPinOrderId === o.id
                        ? 'border-[#FC8019] bg-orange-50/70 ring-2 ring-orange-200'
                        : 'border-indigo-200 bg-indigo-50/45'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                          <Bike className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                              Rider Handover &amp; One-Time PIN Verification
                            </p>
                            {o.deliveryCode ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                One-Time PIN Sent to Customer Only
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Pending PIN Dispatch
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {o.deliveryCode
                              ? `Ask ${o.shippingAddress.fullName} for the 4-digit PIN sent to their app notification. Once verified, this order is marked Delivered.`
                              : 'Send a one-time 4-digit delivery verification PIN directly to the customer’s app notification.'}
                            {o.deliveryCodeGeneratedAt && (
                              <span className="text-slate-500">
                                {' '}
                                · Sent {formatTimestampWithTime(o.deliveryCodeGeneratedAt)}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {formatTelHref(o.shippingAddress.phone) && (
                          <a
                            href={formatTelHref(o.shippingAddress.phone)}
                            className="h-8 px-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                            <span>Call Now</span>
                          </a>
                        )}

                        {!o.deliveryCode && (
                          <button
                            type="button"
                            disabled={busyDeliveryActionId === o.id}
                            onClick={async () => {
                              setBusyDeliveryActionId(o.id);
                              try {
                                await generateOneTimeDeliveryCodeIfMissing(o);
                                setPinInputs((prev) => ({ ...prev, [o.id]: '' }));
                                notify(
                                  `One-time 4-digit PIN sent to ${o.shippingAddress.fullName}'s app notification`
                                );
                              } catch (err) {
                                notify(
                                  err instanceof Error
                                    ? err.message
                                    : 'Could not send delivery PIN. Please try again.',
                                  'error'
                                );
                              } finally {
                                setBusyDeliveryActionId(null);
                              }
                            }}
                            className="h-8 px-3 rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Generate &amp; Send One-Time PIN
                          </button>
                        )}
                      </div>
                    </div>

                    {o.deliveryCode && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const entered = (pinInputs[o.id] || '').trim();
                          if (entered.length !== 4) {
                            notify('Enter the full 4-digit delivery code from customer', 'error');
                            return;
                          }
                          setBusyDeliveryActionId(o.id);
                          try {
                            const shouldMarkCodPaid =
                              o.paymentMethod === 'COD' &&
                              o.paymentStatus === 'Pending' &&
                              (codPaidFlags[o.id] ?? true);
                            await verifyDeliveryCodeAndComplete(o, entered, shouldMarkCodPaid);
                            setFocusedPinOrderId(null);
                            notify(`PIN verified! Order ${o.id} marked Delivered.`);
                          } catch (err) {
                            notify(
                              err instanceof Error
                                ? err.message
                                : 'Incorrect 4-digit delivery code.',
                              'error'
                            );
                          } finally {
                            setBusyDeliveryActionId(null);
                          }
                        }}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-indigo-200/70"
                      >
                        <div className="flex items-center gap-3 flex-wrap">
                          <label
                            htmlFor={`rider-pin-input-${o.id}`}
                            className="text-xs font-bold text-slate-800"
                          >
                            Enter Customer PIN:
                          </label>
                          <input
                            id={`rider-pin-input-${o.id}`}
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={pinInputs[o.id] || ''}
                            onChange={(e) => {
                              const cleaned = e.target.value.replace(/\D/g, '').slice(0, 4);
                              setPinInputs((prev) => ({ ...prev, [o.id]: cleaned }));
                              if (focusedPinOrderId === o.id) setFocusedPinOrderId(null);
                            }}
                            placeholder="4-digit PIN"
                            className="w-32 h-9 px-3 rounded-xl border border-slate-300 bg-white font-mono text-sm font-extrabold tracking-[0.25em] text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                          />
                          {o.paymentMethod === 'COD' && o.paymentStatus === 'Pending' && (
                            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={codPaidFlags[o.id] ?? true}
                                onChange={(e) =>
                                  setCodPaidFlags((prev) => ({
                                    ...prev,
                                    [o.id]: e.target.checked,
                                  }))
                                }
                                className="accent-[#15803D]"
                              />
                              <span>COD Collected ({formatINR(o.finalAmount)})</span>
                            </label>
                          )}
                        </div>

                        <button
                          type="submit"
                          disabled={
                            busyDeliveryActionId === o.id || (pinInputs[o.id] || '').length !== 4
                          }
                          className="h-9 px-4 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {busyDeliveryActionId === o.id ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Verifying...
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Verify PIN &amp; Mark Delivered
                            </>
                          )}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {/* Cancellation Note Banner if Cancelled */}
                {o.status === 'Cancelled' && cancelNote && (
                  <div className="bg-rose-50/80 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-800 flex items-start gap-2">
                    <MessageSquareWarning className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold uppercase tracking-wider text-[11px] text-rose-700">
                        Cancellation Note / Issue Sent to Customer
                      </p>
                      <p className="text-slate-800 font-medium mt-0.5 break-words">{cancelNote}</p>
                    </div>
                  </div>
                )}

                {/* Full Itemized List (Every item visible, zero truncation) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                      Items Ordered ({o.items.length} {o.items.length === 1 ? 'item' : 'items'} ·{' '}
                      {totalItemUnits} {totalItemUnits === 1 ? 'unit' : 'units'})
                    </span>
                    <span>
                      Delivering to {o.shippingAddress.city} ({o.shippingAddress.pincode})
                    </span>
                  </div>

                  <div className="border border-slate-200/80 rounded-xl divide-y divide-slate-100 overflow-hidden">
                    {o.items.map((item, idx) => {
                      const lineTotal = item.price * item.quantity;
                      const lineMrp = item.mrp * item.quantity;
                      return (
                        <div
                          key={`${item.productId}_${idx}`}
                          className="px-4 py-3 flex items-center gap-3.5 bg-white hover:bg-slate-50/60 transition-colors"
                        >
                          <div className="w-14 h-12 rounded-lg bg-slate-100 overflow-hidden shrink-0">
                            <ProductImage
                              src={item.image}
                              alt={item.title}
                              title={item.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-[#FC8019] font-mono text-[11px] font-bold tabular-nums shrink-0">
                                {item.quantity}×
                              </span>
                              <p className="text-sm font-bold text-slate-900 break-words">
                                {item.title}
                              </p>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {item.brand}
                              {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
                              {formatINR(item.price)} × {item.quantity}
                            </p>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <p className="text-sm font-bold text-slate-900">{formatINR(lineTotal)}</p>
                            {lineMrp > lineTotal && (
                              <p className="text-xs text-slate-400 line-through">
                                {formatINR(lineMrp)}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Full Address, Bill Summary & Status Timeline Grid */}
                <div className="pt-4 border-t border-slate-200/80 grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
                  {/* Delivery Address */}
                  <div className="lg:col-span-4 space-y-2">
                    <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#E23744]" />
                      Delivery Address ({o.shippingAddress.addressType})
                    </h3>
                    <div className="text-slate-600 space-y-1 leading-relaxed">
                      <div className="font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
                        <span>
                          {o.shippingAddress.fullName} · +91 {o.shippingAddress.phone}
                        </span>
                        {formatTelHref(o.shippingAddress.phone) && (
                          <a
                            href={formatTelHref(o.shippingAddress.phone)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] text-[11px] font-bold transition-colors whitespace-nowrap"
                          >
                            <PhoneCall className="w-3 h-3 shrink-0" />
                            <span>Call Now</span>
                          </a>
                        )}
                      </div>
                      <p>{o.shippingAddress.street}</p>
                      {o.shippingAddress.landmark && (
                        <p className="text-slate-500">Landmark: {o.shippingAddress.landmark}</p>
                      )}
                      <p>
                        {o.shippingAddress.city}, {o.shippingAddress.state} -{' '}
                        <span className="font-mono">{o.shippingAddress.pincode}</span>
                      </p>
                      {o.shippingAddress.deliveryInstructions && (
                        <p className="mt-1.5 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1.5 text-amber-900 font-medium">
                          Customer Note: {o.shippingAddress.deliveryInstructions}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Bill Summary */}
                  <div className="lg:col-span-4 space-y-2 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-6 tabular-nums">
                    <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-[#15803D]" />
                      Bill Summary
                    </h3>
                    <div className="space-y-1.5 text-slate-600">
                      <div className="flex justify-between">
                        <span>Item Total (MRP)</span>
                        <span>{formatINR(o.totalMrp)}</span>
                      </div>
                      {o.productDiscount > 0 && (
                        <div className="flex justify-between text-[#15803D]">
                          <span>Menu Savings</span>
                          <span>−{formatINR(o.productDiscount)}</span>
                        </div>
                      )}
                      {o.couponDiscount > 0 && (
                        <div className="flex justify-between text-[#15803D]">
                          <span>Coupon {o.couponCode ? `(${o.couponCode})` : ''}</span>
                          <span>−{formatINR(o.couponDiscount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>Delivery Fee</span>
                        <span>
                          {o.deliveryCharge === 0 ? 'Free' : formatINR(o.deliveryCharge)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-slate-900 text-sm">
                        <span>Total ({o.paymentMethod})</span>
                        <span>{formatINR(o.finalAmount)}</span>
                      </div>
                      {o.razorpayPaymentId && (
                        <div className="pt-1 text-[11px] text-slate-500 font-mono break-all">
                          Payment Ref / UTR: {o.razorpayPaymentId}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Status Timeline & Customer Feedback */}
                  <div className="lg:col-span-4 space-y-3 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-6">
                    <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#FC8019]" />
                      Delivery &amp; Status Timestamps
                    </h3>
                    {statusSteps.length === 0 ? (
                      <p className="text-slate-500">
                        Order placed on {formatTimestampWithTime(o.createdAt)}.
                      </p>
                    ) : (
                      <ol className="space-y-2 max-h-40 overflow-y-auto pr-1">
                        {statusSteps.map((step, idx) => (
                          <li
                            key={`${step.status}_${idx}`}
                            className="flex items-start justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900">{step.status}</p>
                              {step.note && (
                                <p className="text-slate-500 mt-0.5 break-words">{step.note}</p>
                              )}
                            </div>
                            <span className="text-slate-500 font-mono text-[11px] whitespace-nowrap shrink-0 tabular-nums">
                              {formatTimestampWithTime(step.timestamp)}
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}

                    {o.feedback && (
                      <div className="pt-2.5 border-t border-slate-100 space-y-1">
                        <p className="font-bold text-slate-900 flex items-center gap-1.5">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                          Customer Feedback: Food {o.feedback.foodRating}/5 · Delivery{' '}
                          {o.feedback.deliveryRating}/5
                        </p>
                        {o.feedback.comment && (
                          <p className="text-slate-600 italic">“{o.feedback.comment}”</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        };

        return (
          <div className="space-y-6">
            {/* 3-Step Order Sections Selector: Active Orders, Cancelled Orders, Delivered Orders */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {ADMIN_ORDER_GROUPS.map((grp) => {
                const stats = orderGroupStats[grp.id];
                const isSelected = orderGroup === grp.id;
                const GrpIcon = grp.Icon;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => setOrderGroup(grp.id)}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? grp.activeCardClass
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${grp.iconBgClass}`}
                      >
                        <GrpIcon className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 leading-tight">{grp.label}</p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">{grp.subtitle}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <p className="font-display text-xl font-extrabold text-slate-900">
                        {stats.count}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {formatINR(stats.amount)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Section Title & Search Bar */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  {activeGroupMeta.label} ({filteredAdminOrders.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isActiveControlTab
                    ? 'Manage live order acceptance, packing, rider dispatch, delivery, payment, and cancellation notes here.'
                    : activeGroupMeta.subtitle}
                </p>
              </div>

              <div className="relative flex items-center bg-white border border-slate-300 focus-within:border-[#FC8019] rounded-xl w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 ml-3 shrink-0 pointer-events-none" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order ID, customer, phone, or dish..."
                  aria-label="Search admin orders"
                  className="w-full h-9 pl-2.5 pr-8 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                {orderSearch && (
                  <button
                    type="button"
                    onClick={() => setOrderSearch('')}
                    aria-label="Clear order search"
                    className="absolute right-1.5 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {adminOrders.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
                No customer orders have been placed yet.
              </div>
            ) : filteredAdminOrders.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-900">
                  {!orderSearch.trim() ? activeGroupMeta.emptyText : 'No matching orders found'}
                </p>
                <p className="text-xs text-slate-500">
                  {orderSearch.trim()
                    ? 'Try clearing your search query or switching tabs.'
                    : 'Orders moved into this section will appear automatically in real time.'}
                </p>
                {orderSearch.trim() && (
                  <button
                    type="button"
                    onClick={() => setOrderSearch('')}
                    className="mt-2 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    Clear Search
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">{filteredAdminOrders.map(renderAdminOrderCard)}</div>
            )}
          </div>
        );
      })()}

      {/* BANNERS & DEALS TAB */}
      {tab === 'banners' && <AdminBannerManager />}

      {/* DEAL ALERTS & NOTIFICATIONS TAB */}
      {tab === 'notifications' && <AdminNotificationManager />}

      {/* PARTNERS & ADMINS TAB */}
      {tab === 'partners' && (
        <div className="space-y-6">
          <div className="bg-orange-50/80 border border-orange-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#FC8019]" />
                Add Restaurant Partner or Admin
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                Restaurant wale ko pehle NCE CART par apni Google ID se 1 baar Sign In karne bolein. Fir neeche unka email dal kar <strong>Grant Partner Access</strong> par click karein — turant unhe Order Accept aur Menu manage karne ka access mil jayega.
              </p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const targetEmail = partnerEmailInput.trim().toLowerCase();
                if (!targetEmail) return;
                if ((BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(targetEmail)) {
                  notify(`${targetEmail} already has Super Admin access`, 'info');
                  return;
                }
                const matchedUser = registeredUsers.find(
                  (u) => (u.email || '').trim().toLowerCase() === targetEmail
                );
                if (!matchedUser) {
                  notify(
                    'Is email se user abhi tak app par Sign In nahi hua hai. Pehle unhe Google se 1 baar Sign In karne bolein.',
                    'error'
                  );
                  return;
                }
                setBusyPartnerId(matchedUser.uid);
                try {
                  await grantAdminAccess(matchedUser.uid, matchedUser.email);
                  notify(`Partner / Admin access granted to ${matchedUser.email}`);
                  setPartnerEmailInput('');
                } finally {
                  setBusyPartnerId(null);
                }
              }}
              className="flex items-center gap-2 w-full lg:w-auto shrink-0"
            >
              <input
                type="email"
                required
                value={partnerEmailInput}
                onChange={(e) => setPartnerEmailInput(e.target.value)}
                placeholder="restaurant@gmail.com"
                className="h-10 px-3.5 border border-slate-300 bg-white rounded-lg text-sm flex-1 min-w-0 lg:w-64 focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
              />
              <button
                type="submit"
                disabled={busyPartnerId !== null}
                className="h-10 px-4 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer"
              >
                Grant Partner Access
              </button>
            </form>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Active Admins & Partners */}
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                  Authorized Partners & Admins
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {BOOTSTRAPPED_ADMIN_EMAILS.map((email) => (
                  <div key={email} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{email}</p>
                      <p className="text-xs text-slate-500">Bootstrapped Super Admin</p>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md shrink-0">
                      Owner Admin
                    </span>
                  </div>
                ))}
                {adminPartners
                  .filter(
                    (a) => !(BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(a.email.toLowerCase())
                  )
                  .map((partner) => (
                    <div key={partner.uid} className="px-5 py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{partner.email}</p>
                        <p className="text-xs text-slate-500 font-mono truncate">UID: {partner.uid}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busyPartnerId === partner.uid}
                        onClick={async () => {
                          setBusyPartnerId(partner.uid);
                          try {
                            await revokeAdminAccess(partner.uid);
                            notify(`Revoked partner access for ${partner.email}`, 'info');
                          } finally {
                            setBusyPartnerId(null);
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg cursor-pointer shrink-0"
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
              </div>
            </section>

            {/* Registered Users Directory */}
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-600" />
                  Signed-In Users ({registeredUsers.length})
                </h3>
                <input
                  type="search"
                  value={partnerSearch}
                  onChange={(e) => setPartnerSearch(e.target.value)}
                  placeholder="Search by name, email, or phone..."
                  className="h-9 px-3 border border-slate-300 rounded-lg text-xs w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                />
              </div>
              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {registeredUsers
                  .filter((u) => {
                    const q = partnerSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (u.email || '').toLowerCase().includes(q) ||
                      (u.displayName || '').toLowerCase().includes(q) ||
                      (u.phone || '').includes(q)
                    );
                  })
                  .map((u) => {
                    const emailLower = (u.email || '').toLowerCase();
                    const isAlreadyAdmin =
                      (BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(emailLower) ||
                      adminPartners.some((a) => a.uid === u.uid);
                    return (
                      <div key={u.uid} className="px-5 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {u.displayName || 'Shopper'}
                          </p>
                          <p className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                            <span className="truncate">
                              {u.email}
                              {u.phone ? ` · +91 ${u.phone}` : ''}
                            </span>
                            {u.phone && formatTelHref(u.phone) && (
                              <a
                                href={formatTelHref(u.phone)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] text-[11px] font-bold transition-colors whitespace-nowrap"
                              >
                                <PhoneCall className="w-3 h-3 shrink-0" />
                                <span>Call Now</span>
                              </a>
                            )}
                          </p>
                        </div>
                        {isAlreadyAdmin ? (
                          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg shrink-0">
                            Partner Active
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyPartnerId === u.uid}
                            onClick={async () => {
                              setBusyPartnerId(u.uid);
                              try {
                                await grantAdminAccess(u.uid, u.email);
                                notify(`Made ${u.email} a Partner / Admin`);
                              } finally {
                                setBusyPartnerId(null);
                              }
                            }}
                            className="px-3 py-1.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            Make Partner / Admin
                          </button>
                        )}
                      </div>
                    );
                  })}
                {registeredUsers.length === 0 && (
                  <p className="p-8 text-center text-sm text-slate-500">
                    No signed-in users found yet.
                  </p>
                )}
              </div>
            </section>
          </div>

          {/* Self-Registered Restaurants & Shops Directory */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#FC8019]" />
                  Registered Restaurants &amp; Shops ({registeredShops.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Active open shops receive live broadcast notifications for every new order and claim exclusive control upon acceptance.
                </p>
              </div>
            </div>

            {registeredShops.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No self-registered shops yet. Any user can register their shop from the Shop Partner Portal.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {registeredShops.map((shop) => {
                  const normalizedPins = normalizeServiceablePincodes(
                    shop.pincode,
                    shop.serviceablePincodes
                  );
                  const draftValue =
                    shopPincodeDrafts[shop.id] ?? normalizedPins.join(', ');
                  return (
                    <div
                      key={shop.id}
                      className="px-5 py-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-bold text-slate-900">{shop.shopName}</p>
                            <span className="px-2 py-0.5 rounded bg-orange-50 border border-orange-200 text-[#FC8019] text-[10px] font-bold">
                              {shop.shopType}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                shop.isOpen
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {shop.isOpen ? 'Open' : 'Paused'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                shop.status === 'Active'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {shop.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">
                            Owner: {shop.ownerName} ({shop.ownerEmail}) · +91 {shop.phone}
                          </p>
                          <div className="flex items-center gap-2 flex-wrap text-xs">
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                              <CreditCard className="w-3.5 h-3.5 text-[#FC8019]" />
                              Owner Aadhaar:
                            </span>
                            {shop.ownerAadhaarNumber ? (
                              <>
                                <span className="font-mono font-bold text-slate-900">
                                  {revealedShopAadhaarIds[shop.id]
                                    ? formatAadhaarDisplay(shop.ownerAadhaarNumber)
                                    : maskAadhaarNumber(shop.ownerAadhaarNumber)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedShopAadhaarIds((prev) => ({
                                      ...prev,
                                      [shop.id]: !prev[shop.id],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                                >
                                  {revealedShopAadhaarIds[shop.id] ? (
                                    <>
                                      <EyeOff className="w-3 h-3" />
                                      Hide
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-3 h-3" />
                                      Show
                                    </>
                                  )}
                                </button>
                                <span aria-hidden="true" className="text-slate-300">·</span>
                                <span
                                  className={`font-bold text-[11px] ${
                                    shop.aadhaarVerified ? 'text-[#15803D]' : 'text-amber-700'
                                  }`}
                                >
                                  {shop.aadhaarVerified ? 'Aadhaar KYC Verified' : 'KYC Pending Verification'}
                                </span>
                                {shop.ownerAadhaarImage && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-300">·</span>
                                    <button
                                      type="button"
                                      onClick={() => setPreviewingAadhaarShop(shop)}
                                      className="text-[11px] font-bold text-[#FC8019] hover:underline cursor-pointer"
                                    >
                                      View Aadhaar Photo
                                    </button>
                                  </>
                                )}
                              </>
                            ) : (
                              <span className="text-amber-700 font-semibold">
                                Not submitted yet (legacy registration)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            {shop.address}, {shop.city} - {shop.pincode}
                            {shop.fssaiOrGst ? ` · FSSAI/GST: ${shop.fssaiOrGst}` : ''}
                          </p>
                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            <span className="text-[11px] font-semibold text-slate-500">
                              Active Pincodes:
                            </span>
                            {normalizedPins.map((pin) => (
                              <span
                                key={pin}
                                className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#15803D] font-mono text-[10px] font-bold"
                              >
                                {pin}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          {formatTelHref(shop.phone) && (
                            <a
                              href={formatTelHref(shop.phone)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] text-xs font-bold inline-flex items-center gap-1"
                            >
                              <PhoneCall className="w-3.5 h-3.5" />
                              Call
                            </a>
                          )}
                          {shop.ownerAadhaarNumber && (
                            <button
                              type="button"
                              disabled={busyShopKycId === shop.id}
                              onClick={async () => {
                                setBusyShopKycId(shop.id);
                                const nextVerified = !shop.aadhaarVerified;
                                try {
                                  await updateShopAadhaarVerificationByAdmin(shop.id, nextVerified);
                                  notify(
                                    nextVerified
                                      ? `Aadhaar KYC verified for ${shop.shopName}`
                                      : `Aadhaar KYC marked pending for ${shop.shopName}`,
                                    'info'
                                  );
                                } finally {
                                  setBusyShopKycId(null);
                                }
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                shop.aadhaarVerified
                                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                  : 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D]'
                              }`}
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {shop.aadhaarVerified ? 'Revoke KYC' : 'Verify Aadhaar'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyShopId === shop.id}
                            onClick={async () => {
                              setBusyShopId(shop.id);
                              const nextStatus = shop.status === 'Active' ? 'Suspended' : 'Active';
                              try {
                                await updateShopStatusByAdmin(shop.id, nextStatus);
                                notify(
                                  nextStatus === 'Active'
                                    ? `Activated ${shop.shopName}`
                                    : `Suspended ${shop.shopName}`,
                                  'info'
                                );
                              } finally {
                                setBusyShopId(null);
                              }
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 ${
                              shop.status === 'Active'
                                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                                : 'bg-[#15803D] hover:bg-[#166534] text-white'
                            }`}
                          >
                            {shop.status === 'Active' ? 'Suspend Shop' : 'Activate Shop'}
                          </button>
                        </div>
                      </div>

                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const tokens = draftValue
                            .split(/[\s,;]+/)
                            .map((t) => t.trim())
                            .filter(Boolean);
                          const invalid = tokens.find((t) => !/^[1-9][0-9]{5}$/.test(t));
                          if (invalid) {
                            notify(`Invalid pincode "${invalid}". Use 6-digit Indian pincodes.`, 'error');
                            return;
                          }
                          setBusyShopPincodeId(shop.id);
                          try {
                            await updateShopServicePincodesByAdmin(shop.id, tokens);
                            notify(`Updated delivery pincodes for ${shop.shopName}`);
                          } finally {
                            setBusyShopPincodeId(null);
                          }
                        }}
                        className="flex flex-col sm:flex-row sm:items-center gap-2 bg-slate-50 border border-slate-200/80 rounded-xl p-2.5"
                      >
                        <label
                          htmlFor={`admin-shop-pins-${shop.id}`}
                          className="text-[11px] font-bold text-slate-600 whitespace-nowrap"
                        >
                          Edit Service Pincodes:
                        </label>
                        <input
                          id={`admin-shop-pins-${shop.id}`}
                          type="text"
                          value={draftValue}
                          onChange={(e) =>
                            setShopPincodeDrafts((prev) => ({ ...prev, [shop.id]: e.target.value }))
                          }
                          placeholder="560001, 560002, 560034"
                          className="flex-1 h-8 px-2.5 border border-slate-300 bg-white rounded-lg font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                        />
                        <button
                          type="submit"
                          disabled={busyShopPincodeId === shop.id}
                          className="h-8 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {busyShopPincodeId === shop.id ? 'Saving...' : 'Save Pincodes'}
                        </button>
                      </form>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Self-Registered Delivery Riders Directory */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <Bike className="w-4 h-4 text-[#15803D]" />
                  Registered Delivery Riders ({registeredRiders.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Active riders can accept orders from the pickup queue, broadcast live GPS locations, and verify doorstep delivery PINs.
                </p>
              </div>
            </div>

            {registeredRiders.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No delivery riders registered yet. Any user can onboard from the Delivery Rider Partner Portal.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {registeredRiders.map((rider) => (
                  <div
                    key={rider.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-slate-900">{rider.fullName}</p>
                        <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-700 text-[10px] font-bold">
                          {rider.vehicleType}
                          {rider.vehicleNumber ? ` · ${rider.vehicleNumber}` : ''}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rider.isOnline
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {rider.isOnline ? 'On Duty' : 'Offline'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rider.status === 'Active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {rider.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {rider.email} · +91 {rider.phone}
                      </p>
                      <p className="text-xs text-slate-500">
                        Zone: {rider.city} - {rider.pincode}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {formatTelHref(rider.phone) && (
                        <a
                          href={formatTelHref(rider.phone)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] text-xs font-bold inline-flex items-center gap-1"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          Call
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={busyRiderId === rider.id}
                        onClick={async () => {
                          setBusyRiderId(rider.id);
                          const nextStatus = rider.status === 'Active' ? 'Suspended' : 'Active';
                          try {
                            await updateRiderStatusByAdmin(rider.id, nextStatus);
                            notify(
                              nextStatus === 'Active'
                                ? `Activated rider ${rider.fullName}`
                                : `Suspended rider ${rider.fullName}`,
                              'info'
                            );
                          } finally {
                            setBusyRiderId(null);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 ${
                          rider.status === 'Active'
                            ? 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                            : 'bg-[#15803D] hover:bg-[#166534] text-white'
                        }`}
                      >
                        {rider.status === 'Active' ? 'Suspend Rider' : 'Activate Rider'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Unserviceable Pincode Customer Waitlist */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-[#FC8019]" />
                  Unserviceable Pincode Waitlist Requests ({serviceWaitlist.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Customers who entered a pincode without an active restaurant and requested a launch notification.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold tabular-nums self-start sm:self-center">
                {serviceWaitlist.filter((w) => w.status === 'Pending').length} Pending Alerts
              </span>
            </div>

            {serviceWaitlist.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No unserviceable pincode requests yet. Requests submitted from the &ldquo;Notify Me&rdquo; form will appear here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {serviceWaitlist.map((req) => (
                  <div
                    key={req.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-orange-50 border border-orange-200 text-[#FC8019] font-mono text-xs font-bold">
                          {req.pincode}
                        </span>
                        {req.city && (
                          <span className="text-xs font-semibold text-slate-700">{req.city}</span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            req.status === 'Notified'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 font-medium truncate">
                        {req.email}
                        {req.phone ? ` · +91 ${req.phone}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Requested: {formatTimestampWithTime(req.createdAt)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {req.phone && formatTelHref(req.phone) && (
                        <a
                          href={formatTelHref(req.phone)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] text-xs font-bold inline-flex items-center gap-1"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          Call
                        </a>
                      )}
                      {req.status === 'Pending' ? (
                        <button
                          type="button"
                          disabled={busyWaitlistId === req.id}
                          onClick={async () => {
                            setBusyWaitlistId(req.id);
                            try {
                              await markWaitlistNotifiedByAdmin(req.id);
                              notify(`Marked ${req.pincode} (${req.email}) as Notified`);
                            } finally {
                              setBusyWaitlistId(null);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {busyWaitlistId === req.id ? 'Updating...' : 'Mark Notified'}
                        </button>
                      ) : (
                        <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold">
                          Customer Notified
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5 border-b border-slate-100 pb-3">
              <h2 className="font-display text-xl font-bold text-slate-900">
                {isNewProduct ? 'Add New Product' : 'Edit Product'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProductForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Product Title</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={editingProduct.title}
                    onChange={(e) => setEditingProduct({ ...editingProduct, title: e.target.value })}
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Brand</label>
                  <input
                    type="text"
                    required
                    value={editingProduct.brand}
                    onChange={(e) => setEditingProduct({ ...editingProduct, brand: e.target.value })}
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, category: e.target.value as CategoryName })
                    }
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Dietary Classification</label>
                  <select
                    value={editingProduct.dietary || 'Veg'}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, dietary: e.target.value as DietaryType })
                    }
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="Veg">Veg</option>
                    <option value="Vegan">Vegan</option>
                    <option value="Non-Veg">Non-Veg</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Pack / Portion Size</label>
                  <input
                    type="text"
                    value={editingProduct.unitLabel || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, unitLabel: e.target.value })}
                    placeholder="e.g., 500 g Pack or 450 g Bowl"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editingProduct.mrp}
                    onChange={(e) => setEditingProduct({ ...editingProduct, mrp: Number(e.target.value) })}
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Selling / Half Price (₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editingProduct.price}
                    onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Plate Price (₹) <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={adminFullPrice}
                    onChange={(e) => setAdminFullPrice(e.target.value)}
                    placeholder="Leave blank if single size"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stock Count</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editingProduct.stock}
                    onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })}
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery ETA (mins)</label>
                  <input
                    type="number"
                    min={10}
                    max={90}
                    value={editingProduct.deliveryMinutes ?? 20}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, deliveryMinutes: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm"
                  />
                </div>
                <div className="sm:col-span-2 space-y-3 pt-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Product Photos ({editingProduct.images.length}/6)
                      </label>
                      <p className="text-[11px] text-slate-500">
                        Upload from phone/PC gallery, choose a preset, or paste an image URL
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                      {(
                        [
                          { id: 'upload', label: 'Upload Image', icon: Upload },
                          { id: 'preset', label: 'Presets', icon: ImageIcon },
                          { id: 'url', label: 'Image URL', icon: Link2 },
                        ] as const
                      ).map((mode) => {
                        const ModeIcon = mode.icon;
                        const active = productImageMode === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => setProductImageMode(mode.id)}
                            className={`h-8 px-2.5 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <ModeIcon className="w-3.5 h-3.5 text-[#FC8019]" />
                            {mode.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <input
                    ref={productFileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = e.target.files;
                      void handleProductImageFilesSelected(files);
                      e.target.value = '';
                    }}
                  />

                  {productImageMode === 'upload' && (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingProductImg(true);
                      }}
                      onDragLeave={() => setIsDraggingProductImg(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingProductImg(false);
                        void handleProductImageFilesSelected(e.dataTransfer.files);
                      }}
                      className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
                        isDraggingProductImg
                          ? 'border-[#FC8019] bg-orange-50'
                          : 'border-slate-300 bg-slate-50/70'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#FC8019] flex items-center justify-center shrink-0">
                            <ImagePlus className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              Upload dish or grocery photo from Gallery / Camera
                            </p>
                            <p className="text-[11px] text-slate-500">
                              JPG, PNG, WebP · Auto-compressed · Up to 6 photos per item
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={uploadingProductImages}
                          onClick={() => productFileInputRef.current?.click()}
                          className="px-4 py-2 bg-[#FC8019] hover:bg-[#E86F0C] disabled:opacity-60 text-white text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {uploadingProductImages ? 'Uploading...' : 'Choose Image(s)'}
                        </button>
                      </div>
                    </div>
                  )}

                  {productImageMode === 'preset' && (
                    <select
                      value={
                        PRODUCT_IMAGE_PRESETS.some((p) => p.url === editingProduct.images[0])
                          ? editingProduct.images[0]
                          : ''
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        setUsingAutoPreset(false);
                        const rest = editingProduct.images.filter((img) => img !== val);
                        setEditingProduct({
                          ...editingProduct,
                          images: [val, ...rest].slice(0, 6),
                        });
                      }}
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm bg-white"
                    >
                      <option value="" disabled>
                        Select a food &amp; grocery preset image...
                      </option>
                      {PRODUCT_IMAGE_PRESETS.map((preset) => (
                        <option key={preset.url} value={preset.url}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  )}

                  {productImageMode === 'url' && (
                    <div className="flex items-center gap-2">
                      <input
                        type="url"
                        value={productUrlInput}
                        onChange={(e) => setProductUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddProductImageUrl();
                          }
                        }}
                        placeholder="https://example.com/chicken-biryani.jpg"
                        className="flex-1 min-w-0 h-10 px-3 border border-slate-300 rounded-lg font-mono text-xs bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddProductImageUrl}
                        className="h-10 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Add URL
                      </button>
                    </div>
                  )}

                  {/* Attached Product Images Strip */}
                  {editingProduct.images.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-1">
                      {editingProduct.images.map((imgUrl, idx) => (
                        <div
                          key={`${idx}-${imgUrl.slice(0, 28)}`}
                          className={`relative group rounded-xl border overflow-hidden bg-slate-100 aspect-square ${
                            idx === 0 ? 'border-[#FC8019] ring-2 ring-orange-100' : 'border-slate-200'
                          }`}
                        >
                          <ProductImage
                            src={imgUrl}
                            alt={`Product photo ${idx + 1}`}
                            category={editingProduct.category}
                            title={editingProduct.title || 'Preview'}
                            className="w-full h-full object-cover"
                          />
                          {idx === 0 ? (
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#FC8019] text-white text-[9px] font-extrabold uppercase tracking-wide shadow-xs">
                              {usingAutoPreset ? 'Default' : 'Cover'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setUsingAutoPreset(false);
                                const reordered = [
                                  imgUrl,
                                  ...editingProduct.images.filter((_, i) => i !== idx),
                                ];
                                setEditingProduct({ ...editingProduct, images: reordered });
                              }}
                              className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-900/80 hover:bg-[#FC8019] text-white text-[9px] font-bold cursor-pointer"
                            >
                              Set Cover
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Remove product image ${idx + 1}`}
                            onClick={() => {
                              setUsingAutoPreset(false);
                              const next = editingProduct.images.filter((_, i) => i !== idx);
                              setEditingProduct({ ...editingProduct, images: next });
                            }}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/75 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={editingProduct.description}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full p-3 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Highlights (one per line)
                </label>
                <textarea
                  rows={2}
                  value={(editingProduct.highlights || []).join('\n')}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      highlights: e.target.value.split('\n').slice(0, 8),
                    })
                  }
                  className="w-full p-3 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.isDealOfDay)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, isDealOfDay: e.target.checked })
                    }
                    className="accent-[#FC8019]"
                  />
                  Deal of the Day
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.isBestSeller)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, isBestSeller: e.target.checked })
                    }
                    className="accent-[#FC8019]"
                  />
                  Best Seller
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct || uploadingProductImages}
                  className="px-5 py-2 bg-[#FC8019] hover:bg-[#E86F0C] disabled:opacity-60 text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  {savingProduct
                    ? isNewProduct
                      ? 'Creating...'
                      : 'Saving...'
                    : isNewProduct
                      ? 'Create Product'
                      : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Order & Send Note / Issue Modal */}
      {cancellingOrder && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !submittingCancel) setCancellingOrder(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {cancellingOrder.status === 'Cancelled'
                      ? 'Update Cancellation Note / Issue'
                      : 'Cancel Order & Send Note'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Order <span className="font-mono font-semibold text-slate-700">{cancellingOrder.id}</span> ·{' '}
                    {cancellingOrder.shippingAddress.fullName} ({formatINR(cancellingOrder.finalAmount)})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submittingCancel}
                onClick={() => setCancellingOrder(null)}
                aria-label="Close cancel order dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmCancelOrder} className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">Quick Issue Templates</p>
                <div className="flex flex-wrap gap-1.5">
                  {CANCEL_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCancelIssueNote(preset)}
                      className={`text-left text-[11px] font-medium px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                        cancelIssueNote === preset
                          ? 'bg-rose-50 border-rose-300 text-rose-800'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="admin-cancel-note-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Note / Issue Message for Customer <span className="text-rose-600">*</span>
                  </label>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {cancelIssueNote.length}/500
                  </span>
                </div>
                <textarea
                  id="admin-cancel-note-input"
                  rows={3}
                  required
                  maxLength={500}
                  value={cancelIssueNote}
                  onChange={(e) => setCancelIssueNote(e.target.value)}
                  placeholder="Write exact issue or message (e.g., Paneer Tikka is out of stock tonight, full refund initiated)..."
                  className="w-full p-3 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                <p className="text-[11px] text-slate-500">
                  This message will be shown immediately to the customer on their My Orders screen.
                </p>
              </div>

              {cancellingOrder.paymentStatus === 'Paid' && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs font-medium text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markRefundedOnCancel}
                    onChange={(e) => setMarkRefundedOnCancel(e.target.checked)}
                    className="accent-rose-600"
                  />
                  <span>
                    Mark prepaid payment ({cancellingOrder.paymentMethod} ·{' '}
                    {formatINR(cancellingOrder.finalAmount)}) as <strong>Refunded</strong>
                  </span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submittingCancel}
                  onClick={() => setCancellingOrder(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  Keep Order
                </button>
                <button
                  type="submit"
                  disabled={submittingCancel || cancelIssueNote.trim().length < 3}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {submittingCancel ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      {cancellingOrder.status === 'Cancelled'
                        ? 'Save & Send Note'
                        : 'Cancel Order & Send Note'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Owner Aadhaar Document Preview Modal */}
      {previewingAadhaarShop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-[#FC8019]" />
                  Owner Aadhaar Card KYC
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {previewingAadhaarShop.shopName} · Owner: {previewingAadhaarShop.ownerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewingAadhaarShop(null)}
                aria-label="Close Aadhaar preview"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-slate-500">12-Digit Aadhaar Number</p>
                <p className="font-mono text-sm font-bold text-slate-900 tracking-wider mt-0.5">
                  {previewingAadhaarShop.ownerAadhaarNumber
                    ? formatAadhaarDisplay(previewingAadhaarShop.ownerAadhaarNumber)
                    : 'Not provided'}
                </p>
              </div>
              <span
                className={`text-xs font-bold ${
                  previewingAadhaarShop.aadhaarVerified ? 'text-[#15803D]' : 'text-amber-700'
                }`}
              >
                {previewingAadhaarShop.aadhaarVerified ? 'KYC Verified' : 'Pending Verification'}
              </span>
            </div>

            {previewingAadhaarShop.ownerAadhaarImage &&
            (/^https:\/\//i.test(previewingAadhaarShop.ownerAadhaarImage) ||
              /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(
                previewingAadhaarShop.ownerAadhaarImage
              )) ? (
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-100">
                <img
                  src={previewingAadhaarShop.ownerAadhaarImage}
                  alt={`Aadhaar card of ${previewingAadhaarShop.ownerName}`}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-80 object-contain mx-auto"
                />
              </div>
            ) : (
              <p className="text-xs text-slate-500 text-center py-6 bg-slate-50 rounded-xl border border-slate-200">
                No Aadhaar photo uploaded by this shop owner yet.
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPreviewingAadhaarShop(null)}
                className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Close
              </button>
              {previewingAadhaarShop.ownerAadhaarNumber && (
                <button
                  type="button"
                  disabled={busyShopKycId === previewingAadhaarShop.id}
                  onClick={async () => {
                    const targetShop = previewingAadhaarShop;
                    const nextVerified = !targetShop.aadhaarVerified;
                    setBusyShopKycId(targetShop.id);
                    try {
                      await updateShopAadhaarVerificationByAdmin(targetShop.id, nextVerified);
                      setPreviewingAadhaarShop((prev) =>
                        prev ? { ...prev, aadhaarVerified: nextVerified } : null
                      );
                      notify(
                        nextVerified
                          ? `Aadhaar KYC verified for ${targetShop.shopName}`
                          : `Aadhaar KYC marked pending for ${targetShop.shopName}`,
                        'info'
                      );
                    } finally {
                      setBusyShopKycId(null);
                    }
                  }}
                  className={`px-4 py-2 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    previewingAadhaarShop.aadhaarVerified
                      ? 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                      : 'bg-[#15803D] hover:bg-[#166534] text-white'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  {previewingAadhaarShop.aadhaarVerified ? 'Mark Pending' : 'Approve & Verify Aadhaar'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
