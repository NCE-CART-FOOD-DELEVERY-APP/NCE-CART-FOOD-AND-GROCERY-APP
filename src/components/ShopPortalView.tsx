import React, { useEffect, useMemo, useState } from 'react';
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
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Loader2,
  LocateFixed,
  MapPin,
  MessageSquareWarning,
  PackageCheck,
  PhoneCall,
  Plus,
  Power,
  Receipt,
  RotateCcw,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Trash2,
  Upload,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  cancelOrderWithNote,
  deleteProductById,
  generateOneTimeDeliveryCodeIfMissing,
  normalizeServiceablePincodes,
  saveProduct,
  saveShopAccount,
  updateOrderByAdmin,
  updateShopOpenState,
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
  type ShopType,
} from '../types';
import {
  formatAadhaarDisplay,
  formatINR,
  formatTimestampWithTime,
  isValidAadhaarFormat,
  isVerhoeffValidAadhaar,
  lookupPincode,
  maskAadhaarNumber,
  normalizeAadhaarDigits,
  sanitizeId,
} from '../utils/format';
import { uploadMarketplaceImage } from '../utils/imageUpload';
import { detectCurrentLocation } from '../utils/location';
import { ProductImage } from './ProductImage';

const SHOP_TYPES: Array<{ id: ShopType; desc: string }> = [
  { id: 'Restaurant & Cloud Kitchen', desc: 'Hot meals, biryani, curries, tandoori & Chinese' },
  { id: 'Grocery & Fresh Mart', desc: 'Fresh produce, staples, dairy & daily essentials' },
  { id: 'Bakery & Sweets', desc: 'Cakes, breads, mithai & desserts' },
  { id: 'Both Restaurant & Grocery', desc: 'Combined food kitchen + express grocery counter' },
];

const SHOP_CONTROLLABLE_STATUSES: OrderStatus[] = [
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Return Requested',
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

const CANCEL_REASON_PRESETS = [
  'Item or dish is currently out of stock at our kitchen/shop',
  'Kitchen/shop is closed or unable to fulfill right now',
  'Delivery rider unavailable in customer area right now',
  'Unable to verify delivery address or contact phone number',
  'Cancelled upon customer request',
];

function formatTelHref(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `tel:+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `tel:+${digits}`;
  return `tel:+${digits}`;
}

export const ShopPortalView: React.FC = () => {
  const {
    user,
    userProfile,
    myShop,
    myShopLoaded,
    products,
    shopOpenOrders,
    shopAcceptedOrders,
    claimingOrderId,
    acceptOrderAsShop,
    requestBrowserNotificationPermission,
    readAdminOrderNotifIds,
    markAdminOrderNotifRead,
    adminSoundEnabled,
    toggleAdminSound,
    testAdminOrderSound,
    shopFocusOrderRequest,
    clearShopFocusOrderRequest,
    goBack,
    setShowAuthModal,
    notify,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'incoming' | 'controlled' | 'menu' | 'profile'>('incoming');
  const [controlledFilter, setControlledFilter] = useState<'active' | 'history'>('active');
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);

  // Shop registration / edit form state
  const [shopName, setShopName] = useState('');
  const [shopType, setShopType] = useState<ShopType>('Restaurant & Cloud Kitchen');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [pincode, setPincode] = useState('');
  const [extraPincodesInput, setExtraPincodesInput] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [fssaiOrGst, setFssaiOrGst] = useState('');
  const [ownerAadhaarNumber, setOwnerAadhaarNumber] = useState('');
  const [ownerAadhaarImage, setOwnerAadhaarImage] = useState('');
  const [uploadingAadhaarImage, setUploadingAadhaarImage] = useState(false);
  const [showAadhaarDigits, setShowAadhaarDigits] = useState(true);
  const [isOpen, setIsOpen] = useState(true);
  const [savingShop, setSavingShop] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [togglingOpen, setTogglingOpen] = useState(false);

  // Order fulfillment controls state
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [codPaidFlags, setCodPaidFlags] = useState<Record<string, boolean>>({});
  const [busyDeliveryActionId, setBusyDeliveryActionId] = useState<string | null>(null);
  const [focusedPinOrderId, setFocusedPinOrderId] = useState<string | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [cancelIssueNote, setCancelIssueNote] = useState('');
  const [markRefundedOnCancel, setMarkRefundedOnCancel] = useState(false);
  const [submittingCancel, setSubmittingCancel] = useState(false);

  // Own Menu CRUD state
  const [editingMenuProduct, setEditingMenuProduct] = useState<Product | null>(null);
  const [menuFormOpen, setMenuFormOpen] = useState(false);
  const [menuTitle, setMenuTitle] = useState('');
  const [menuCategory, setMenuCategory] = useState<CategoryName>('Biryani / Rice / Pulao');
  const [menuDietary, setMenuDietary] = useState<DietaryType>('Veg');
  const [menuUnitLabel, setMenuUnitLabel] = useState('1 Plate');
  const [menuDeliveryMins, setMenuDeliveryMins] = useState('22');
  const [menuMrp, setMenuMrp] = useState('249');
  const [menuPrice, setMenuPrice] = useState('199');
  const [menuFullPrice, setMenuFullPrice] = useState('');
  const [menuStock, setMenuStock] = useState('40');
  const [menuDesc, setMenuDesc] = useState('');
  const [menuImageUrl, setMenuImageUrl] = useState('/src/assets/images/prod_hot_biryani_meal_1795458065216.jpg');
  const [uploadingMenuImage, setUploadingMenuImage] = useState(false);
  const [savingMenuProduct, setSavingMenuProduct] = useState(false);

  // Sync form defaults with existing shop or user profile
  useEffect(() => {
    if (myShop) {
      setShopName(myShop.shopName);
      setShopType(myShop.shopType);
      setOwnerName(myShop.ownerName);
      setPhone(myShop.phone);
      setPincode(myShop.pincode);
      setExtraPincodesInput(
        (myShop.serviceablePincodes || [])
          .filter((p) => p !== myShop.pincode)
          .join(', ')
      );
      setCity(myShop.city);
      setAddress(myShop.address);
      setFssaiOrGst(myShop.fssaiOrGst || '');
      setOwnerAadhaarNumber(normalizeAadhaarDigits(myShop.ownerAadhaarNumber || ''));
      setOwnerAadhaarImage(myShop.ownerAadhaarImage || '');
      setIsOpen(myShop.isOpen);
    } else if (user) {
      setOwnerName((prev) => prev || userProfile?.displayName || user.displayName || '');
      setPhone((prev) => prev || userProfile?.phone || '');
      setPincode((prev) => prev || userProfile?.defaultPincode || '');
      setCity((prev) => prev || userProfile?.defaultCity || '');
    }
  }, [myShop, user, userProfile]);

  // Handle focus requests when user clicks a broadcast or controlled notification
  useEffect(() => {
    if (!shopFocusOrderRequest) return;
    const { orderId } = shopFocusOrderRequest;
    const isInControlled = shopAcceptedOrders.some((o) => o.id === orderId);
    if (isInControlled) {
      const matched = shopAcceptedOrders.find((o) => o.id === orderId);
      setActiveTab('controlled');
      setControlledFilter(
        matched && (matched.status === 'Delivered' || matched.status === 'Cancelled')
          ? 'history'
          : 'active'
      );
    } else {
      setActiveTab('incoming');
    }
    setHighlightedOrderId(orderId);
    clearShopFocusOrderRequest();

    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`shop-order-${orderId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    const clearHighlightTimer = window.setTimeout(() => {
      setHighlightedOrderId((curr) => (curr === orderId ? null : curr));
    }, 4500);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearHighlightTimer);
    };
  }, [shopFocusOrderRequest, shopAcceptedOrders, clearShopFocusOrderRequest]);

  const activeControlledOrders = useMemo(
    () => shopAcceptedOrders.filter((o) => o.status !== 'Delivered' && o.status !== 'Cancelled'),
    [shopAcceptedOrders]
  );

  const historyControlledOrders = useMemo(
    () => shopAcceptedOrders.filter((o) => o.status === 'Delivered' || o.status === 'Cancelled'),
    [shopAcceptedOrders]
  );

  const visibleControlledOrders =
    controlledFilter === 'active' ? activeControlledOrders : historyControlledOrders;

  const myMenuProducts = useMemo(
    () => (myShop ? products.filter((p) => p.shopId === myShop.id) : []),
    [products, myShop]
  );

  const openMenuForm = (existing?: Product) => {
    if (existing) {
      setEditingMenuProduct(existing);
      setMenuTitle(existing.title);
      setMenuCategory(existing.category);
      setMenuDietary(existing.dietary || 'Veg');
      setMenuUnitLabel(existing.unitLabel || '1 Plate');
      setMenuDeliveryMins(String(existing.deliveryMinutes ?? 22));
      setMenuMrp(String(existing.mrp));
      setMenuPrice(String(existing.price));
      const fullVar =
        existing.variants && existing.variants.length > 1
          ? existing.variants.find((v) => /full/i.test(v.optionLabel)) || existing.variants[1]
          : undefined;
      setMenuFullPrice(
        fullVar && fullVar.priceDelta > 0 ? String(existing.price + fullVar.priceDelta) : ''
      );
      setMenuStock(String(existing.stock));
      setMenuDesc(existing.description);
      setMenuImageUrl(existing.images[0] || '/src/assets/images/prod_hot_biryani_meal_1795458065216.jpg');
    } else {
      setEditingMenuProduct(null);
      setMenuTitle('');
      setMenuCategory('Biryani / Rice / Pulao');
      setMenuDietary('Veg');
      setMenuUnitLabel('1 Plate');
      setMenuDeliveryMins('22');
      setMenuMrp('249');
      setMenuPrice('199');
      setMenuFullPrice('');
      setMenuStock('40');
      setMenuDesc('');
      setMenuImageUrl('/src/assets/images/prod_hot_biryani_meal_1795458065216.jpg');
    }
    setMenuFormOpen(true);
  };

  const handleSaveMenuProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myShop || myShop.status !== 'Active') {
      notify('Active shop account required to publish menu items', 'error');
      return;
    }
    const cleanTitle = menuTitle.trim();
    const mrpVal = Math.max(1, Number(menuMrp));
    const priceVal = Math.max(1, Math.min(mrpVal, Number(menuPrice)));
    const stockVal = Math.max(0, Math.floor(Number(menuStock)));
    const hasFullInput = menuFullPrice.trim().length > 0;
    const fullVal = hasFullInput ? Math.round(Number(menuFullPrice)) : 0;
    if (cleanTitle.length < 3) {
      notify('Enter a dish or item name (min 3 chars)', 'error');
      return;
    }
    if (hasFullInput && (!Number.isFinite(fullVal) || fullVal <= priceVal)) {
      notify('Full Plate price must be higher than Half / base selling price', 'error');
      return;
    }
    setSavingMenuProduct(true);
    try {
      const isNew = !editingMenuProduct;
      const productId = editingMenuProduct?.id || sanitizeId(`shop_${myShop.id.slice(0, 8)}_${Date.now()}`);
      const wasHalfFullOnly =
        editingMenuProduct?.variants?.length === 2 &&
        editingMenuProduct.variants.some((v) => /half/i.test(v.optionLabel)) &&
        editingMenuProduct.variants.some((v) => /full/i.test(v.optionLabel));
      const variants: ProductVariant[] = hasFullInput
        ? [
            {
              id: `${productId}_half`,
              optionLabel: 'Half Plate',
              priceDelta: 0,
              stock: Math.max(1, stockVal),
            },
            {
              id: `${productId}_full`,
              optionLabel: 'Full Plate',
              priceDelta: fullVal - priceVal,
              stock: Math.max(1, stockVal),
            },
          ]
        : wasHalfFullOnly
          ? []
          : editingMenuProduct?.variants || [];
      const rawUnit = menuUnitLabel.trim();
      const effectiveUnitLabel = hasFullInput
        ? !rawUnit || rawUnit === '1 Plate' || /^Half\b/i.test(rawUnit)
          ? `Half ₹${priceVal} · Full ₹${fullVal}`.slice(0, 40)
          : rawUnit.slice(0, 40)
        : rawUnit.slice(0, 40) || undefined;

      await saveProduct(
        {
          id: productId,
          title: cleanTitle,
          brand: myShop.shopName,
          shopId: myShop.id,
          shopName: myShop.shopName,
          category: menuCategory,
          dietary: menuDietary,
          unitLabel: effectiveUnitLabel,
          deliveryMinutes: Math.max(10, Math.min(90, Number(menuDeliveryMins) || 22)),
          description:
            menuDesc.trim() || `Freshly prepared ${cleanTitle} by ${myShop.shopName}.`,
          highlights: editingMenuProduct?.highlights || [
            `Prepared fresh at ${myShop.shopName}`,
            'Hygienic tamper-proof packaging',
          ],
          specs: editingMenuProduct?.specs || [
            { label: 'Kitchen / Store', value: myShop.shopName },
            { label: 'City Zone', value: myShop.city },
          ],
          images: [menuImageUrl.trim() || '/src/assets/images/prod_hot_biryani_meal_1795458065216.jpg'],
          mrp: mrpVal,
          price: priceVal,
          stock: stockVal,
          rating: editingMenuProduct?.rating ?? 4.7,
          reviewCount: editingMenuProduct?.reviewCount ?? 1,
          variants,
          isDealOfDay: mrpVal > priceVal,
          isBestSeller: editingMenuProduct?.isBestSeller ?? false,
        },
        isNew
      );
      setMenuFormOpen(false);
      notify(isNew ? `"${cleanTitle}" added to live store menu!` : `"${cleanTitle}" updated!`);
    } catch {
      notify('Could not save menu item. Please check fields.', 'error');
    } finally {
      setSavingMenuProduct(false);
    }
  };

  const handleSaveShopForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanShopName = shopName.trim();
    const cleanOwnerName = ownerName.trim();
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanPincode = pincode.replace(/\D/g, '');
    const cleanCity = city.trim();
    const cleanAddress = address.trim();
    const cleanAadhaar = normalizeAadhaarDigits(ownerAadhaarNumber);

    if (cleanShopName.length < 2) {
      notify('Enter your shop or restaurant name (min 2 characters)', 'error');
      return;
    }
    if (cleanOwnerName.length < 2) {
      notify('Enter owner / manager full name (min 2 characters)', 'error');
      return;
    }
    if (!/^[6-9][0-9]{9}$/.test(cleanPhone)) {
      notify('Enter a valid 10-digit Indian mobile number starting with 6–9', 'error');
      return;
    }
    if (!isValidAadhaarFormat(cleanAadhaar)) {
      notify('Enter a valid 12-digit Owner Aadhaar Card number (starts with 2–9)', 'error');
      return;
    }
    if (!/^[1-9][0-9]{5}$/.test(cleanPincode)) {
      notify('Enter a valid 6-digit Indian pincode', 'error');
      return;
    }
    if (cleanCity.length < 2) {
      notify('Enter your shop city', 'error');
      return;
    }
    if (cleanAddress.length < 5) {
      notify('Enter full shop / kitchen address (min 5 characters)', 'error');
      return;
    }

    const extraTokens = extraPincodesInput
      .split(/[\s,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    const invalidExtra = extraTokens.find((t) => !/^[1-9][0-9]{5}$/.test(t));
    if (invalidExtra) {
      notify(`Invalid extra pincode "${invalidExtra}". Enter 6-digit Indian pincodes separated by commas.`, 'error');
      return;
    }
    const serviceablePincodes = normalizeServiceablePincodes(cleanPincode, extraTokens);

    setSavingShop(true);
    try {
      const isNew = !myShop;
      await saveShopAccount(
        user.uid,
        user.email || 'partner@ncecart.in',
        {
          ownerName: cleanOwnerName,
          shopName: cleanShopName,
          shopType,
          phone: cleanPhone,
          address: cleanAddress,
          city: cleanCity,
          pincode: cleanPincode,
          serviceablePincodes,
          fssaiOrGst: fssaiOrGst.trim() || undefined,
          ownerAadhaarNumber: cleanAadhaar,
          ownerAadhaarImage: ownerAadhaarImage.trim() || undefined,
          isOpen,
        },
        isNew
      );
      if (isNew) {
        setActiveTab('incoming');
        notify('Shop registered! You will now receive all new order notifications.');
      } else {
        setActiveTab('incoming');
        notify('Shop profile updated successfully');
      }
    } catch {
      notify('Could not save shop registration. Please check your details.', 'error');
    } finally {
      setSavingShop(false);
    }
  };

  const handleToggleOpen = async () => {
    if (!myShop) return;
    setTogglingOpen(true);
    try {
      await updateShopOpenState(myShop.id, !myShop.isOpen);
      notify(
        !myShop.isOpen
          ? `${myShop.shopName} is now OPEN for live broadcast orders`
          : `${myShop.shopName} is paused — live order alerts muted`,
        'info'
      );
    } catch {
      notify('Could not update shop availability', 'error');
    } finally {
      setTogglingOpen(false);
    }
  };

  const handleAcceptOrder = async (orderId: string) => {
    const ok = await acceptOrderAsShop(orderId);
    if (ok) {
      setActiveTab('controlled');
      setControlledFilter('active');
    }
  };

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
      notify(`Order #${cancellingOrder.id.slice(-8)} cancelled & note sent to customer`);
      setCancellingOrder(null);
      setCancelIssueNote('');
    } catch {
      notify('Could not cancel order. Please try again.', 'error');
    } finally {
      setSubmittingCancel(false);
    }
  };

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-12 pb-24 space-y-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-[#FC8019]">
            NCE CART Partner Network
          </span>
        </div>

        <section className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 text-center space-y-5 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-orange-50 text-[#FC8019] flex items-center justify-center mx-auto">
            <Store className="w-7 h-7" />
          </div>
          <div className="space-y-2 max-w-lg mx-auto">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-900">
              Register Your Restaurant or Shop
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Create your Shop Partner account to receive instant broadcast alerts whenever a customer places an order. The first shop to accept locks and controls the entire delivery.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
            <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-1">
              <p className="text-xs font-bold text-zinc-900">1. Quick Registration &amp; KYC</p>
              <p className="text-[11px] text-zinc-600">
                Add your restaurant or shop name, mobile, Owner Aadhaar Card, and pincode in 60 seconds.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-orange-50/70 border border-orange-200/80 space-y-1">
              <p className="text-xs font-bold text-zinc-900">2. All Shops Notified</p>
              <p className="text-[11px] text-zinc-600">
                Every new customer order broadcasts live voice &amp; bell alerts to all open shops.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-1">
              <p className="text-xs font-bold text-zinc-900">3. Accept &amp; Control</p>
              <p className="text-[11px] text-zinc-600">
                First shop to tap Accept owns cooking, rider PIN verification, and delivery.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="px-6 py-3 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl cursor-pointer transition-colors"
          >
            Sign in with Google to Register Shop
          </button>
        </section>
      </main>
    );
  }

  if (!myShopLoaded) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#FC8019] mx-auto" />
        <p className="text-sm font-semibold text-zinc-600">Loading your Restaurant / Shop Portal...</p>
      </main>
    );
  }

  const renderRegistrationForm = (isEditingExisting: boolean) => (
    <section className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-8 shadow-xs space-y-6">
      <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-orange-50 text-[#FC8019] flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-zinc-900">
              {isEditingExisting ? 'Update Restaurant / Shop Details' : 'Restaurant & Shop Registration'}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
              {isEditingExisting
                ? 'Keep your shop contact, address, and broadcast availability up to date.'
                : 'Register your shop once — every new customer order will notify your dashboard automatically.'}
            </p>
          </div>
        </div>
        {isEditingExisting && (
          <button
            type="button"
            onClick={() => setActiveTab('incoming')}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer shrink-0"
          >
            Back to Orders
          </button>
        )}
      </div>

      <form onSubmit={handleSaveShopForm} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">
              Restaurant / Shop Name *
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="e.g., Spice Garden Kitchen or Sharma Fresh Mart"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
            />
          </div>

          <div className="sm:col-span-2">
            <span className="block text-xs font-bold text-zinc-700 mb-2">Shop Category *</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SHOP_TYPES.map((t) => {
                const selected = shopType === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setShopType(t.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#FC8019] bg-orange-50/70 ring-1 ring-[#FC8019]'
                        : 'border-zinc-200 bg-white hover:border-zinc-300'
                    }`}
                  >
                    <p className="text-xs font-bold text-zinc-900">{t.id}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">{t.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">
              Owner / Manager Full Name *
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Full name"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">
              Shop Contact Mobile (10-digit) *
            </label>
            <input
              type="tel"
              required
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="9876543210"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="button"
              disabled={detectingGps}
              onClick={async () => {
                setDetectingGps(true);
                try {
                  const detected = await detectCurrentLocation();
                  if (detected.pincode) setPincode(detected.pincode);
                  if (detected.city) setCity(detected.city);
                  if (detected.street) {
                    setAddress((prev) =>
                      prev.trim()
                        ? prev
                        : [detected.street, detected.landmark, detected.state]
                            .filter(Boolean)
                            .join(', ')
                    );
                  }
                  notify(
                    detected.pincode
                      ? `Detected shop location: ${detected.city || detected.pincode}`
                      : 'Location detected — verify pincode & full address.',
                    detected.pincode ? 'success' : 'info'
                  );
                } catch (err) {
                  notify(
                    err instanceof Error ? err.message : 'Unable to detect GPS location.',
                    'error'
                  );
                } finally {
                  setDetectingGps(false);
                }
              }}
              className="w-full h-10 px-3 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FC8019] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {detectingGps ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Detecting Shop GPS Location...
                </>
              ) : (
                <>
                  <LocateFixed className="w-4 h-4" />
                  Auto-Fill Shop Address &amp; Pincode via GPS
                </>
              )}
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">Pincode *</label>
            <input
              type="text"
              required
              maxLength={6}
              value={pincode}
              onChange={(e) => {
                const pin = e.target.value.replace(/\D/g, '').slice(0, 6);
                setPincode(pin);
                const loc = lookupPincode(pin);
                if (loc) setCity(loc.city);
              }}
              placeholder="560001"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">City *</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g., Bengaluru"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">
              Additional Delivery Pincodes (Optional, comma-separated, max 25 total)
            </label>
            <input
              type="text"
              value={extraPincodesInput}
              onChange={(e) => setExtraPincodesInput(e.target.value)}
              placeholder="e.g., 560002, 560034, 560095"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
            />
            <p className="text-[11px] text-zinc-500 mt-1">
              Customers can order from your restaurant only in your primary pincode and these listed pincodes. All other pincodes show &ldquo;No service available here&rdquo;.
            </p>
            {(() => {
              const previewPins = normalizeServiceablePincodes(
                pincode,
                extraPincodesInput.split(/[\s,;]+/).filter(Boolean)
              );
              if (previewPins.length === 0) return null;
              return (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {previewPins.map((pin) => (
                    <span
                      key={pin}
                      className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[#15803D] font-mono text-[11px] font-bold"
                    >
                      {pin}
                    </span>
                  ))}
                </div>
              );
            })()}
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">
              Full Shop / Kitchen Address *
            </label>
            <input
              type="text"
              required
              minLength={5}
              maxLength={250}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Shop No., Floor, Building, Main Road, Area"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">
              FSSAI License / GSTIN (Optional)
            </label>
            <input
              type="text"
              maxLength={40}
              value={fssaiOrGst}
              onChange={(e) => setFssaiOrGst(e.target.value)}
              placeholder="Optional FSSAI or GST number"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
            />
          </div>

          {/* Owner Aadhaar Card KYC Section */}
          <div className="sm:col-span-2 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200/80 pb-3">
              <div className="flex items-start gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-orange-100 text-[#FC8019] flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-zinc-900">
                    Owner Aadhaar Card KYC *
                  </h2>
                  <p className="text-[11px] text-zinc-500">
                    Required for partner identity verification. Kept private — never visible to customers.
                  </p>
                </div>
              </div>
              {myShop?.ownerAadhaarNumber && (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                    myShop.aadhaarVerified ? 'text-[#15803D]' : 'text-amber-700'
                  }`}
                >
                  {myShop.aadhaarVerified ? (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      KYC Verified
                    </>
                  ) : (
                    <>
                      <Clock className="w-4 h-4" />
                      Pending Admin Verification
                    </>
                  )}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div>
                <label
                  htmlFor="shop-owner-aadhaar"
                  className="block text-xs font-bold text-zinc-700 mb-1.5"
                >
                  Owner 12-Digit Aadhaar Number *
                </label>
                <div className="relative">
                  <input
                    id="shop-owner-aadhaar"
                    type={showAadhaarDigits ? 'text' : 'password'}
                    required
                    inputMode="numeric"
                    maxLength={14}
                    value={
                      showAadhaarDigits
                        ? formatAadhaarDisplay(ownerAadhaarNumber)
                        : ownerAadhaarNumber
                    }
                    onChange={(e) => setOwnerAadhaarNumber(normalizeAadhaarDigits(e.target.value))}
                    placeholder="XXXX XXXX XXXX"
                    className="w-full h-11 pl-3.5 pr-10 border border-zinc-300 bg-white rounded-xl font-mono text-sm tracking-wider focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAadhaarDigits((prev) => !prev)}
                    aria-label={showAadhaarDigits ? 'Hide Aadhaar number' : 'Show Aadhaar number'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                  >
                    {showAadhaarDigits ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] mt-1.5">
                  {ownerAadhaarNumber.length === 0 ? (
                    <span className="text-zinc-500">Enter 12-digit UIDAI Aadhaar number of shop owner.</span>
                  ) : isVerhoeffValidAadhaar(ownerAadhaarNumber) ? (
                    <span className="text-[#15803D] font-semibold">
                      Valid 12-digit Aadhaar (UIDAI checksum verified)
                    </span>
                  ) : isValidAadhaarFormat(ownerAadhaarNumber) ? (
                    <span className="text-emerald-700 font-semibold">
                      12-digit format valid ({maskAadhaarNumber(ownerAadhaarNumber)})
                    </span>
                  ) : (
                    <span className="text-rose-600 font-semibold">
                      Enter a valid 12-digit Aadhaar starting with 2–9 ({ownerAadhaarNumber.length}/12)
                    </span>
                  )}
                </p>
              </div>

              <div>
                <span className="block text-xs font-bold text-zinc-700 mb-1.5">
                  Aadhaar Card Photo (Front Copy — Recommended)
                </span>
                {ownerAadhaarImage ? (
                  <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-zinc-200">
                    <img
                      src={ownerAadhaarImage}
                      alt="Owner Aadhaar Card preview"
                      referrerPolicy="no-referrer"
                      className="w-20 h-14 object-cover rounded-lg border border-zinc-200 bg-zinc-100 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-bold text-zinc-900 flex items-center gap-1">
                        <FileCheck2 className="w-3.5 h-3.5 text-[#15803D]" />
                        Aadhaar Photo Attached
                      </p>
                      <div className="flex items-center gap-2">
                        <label className="text-[11px] font-bold text-[#FC8019] hover:underline cursor-pointer">
                          Replace
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setUploadingAadhaarImage(true);
                              try {
                                const uploaded = await uploadMarketplaceImage(file, 'kyc', 'product');
                                setOwnerAadhaarImage(uploaded.url);
                                notify(`Aadhaar photo attached (${uploaded.sizeKB} KB)`);
                              } catch (err) {
                                notify(
                                  err instanceof Error ? err.message : 'Could not process Aadhaar photo',
                                  'error'
                                );
                              } finally {
                                setUploadingAadhaarImage(false);
                                e.target.value = '';
                              }
                            }}
                          />
                        </label>
                        <span className="text-zinc-300">|</span>
                        <button
                          type="button"
                          onClick={() => setOwnerAadhaarImage('')}
                          className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="h-11 px-4 bg-white hover:bg-orange-50/70 border border-dashed border-zinc-300 hover:border-[#FC8019] text-zinc-700 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors">
                    {uploadingAadhaarImage ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#FC8019]" />
                        Uploading Aadhaar Photo...
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 text-[#FC8019]" />
                        Upload Aadhaar Card Image (JPG/PNG)
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingAadhaarImage(true);
                        try {
                          const uploaded = await uploadMarketplaceImage(file, 'kyc', 'product');
                          setOwnerAadhaarImage(uploaded.url);
                          notify(`Aadhaar photo attached (${uploaded.sizeKB} KB)`);
                        } catch (err) {
                          notify(
                            err instanceof Error ? err.message : 'Could not process Aadhaar photo',
                            'error'
                          );
                        } finally {
                          setUploadingAadhaarImage(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                )}
                <p className="text-[11px] text-zinc-500 mt-1">
                  Auto-compressed securely for instant Admin KYC approval.
                </p>
              </div>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="flex items-center gap-3 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isOpen}
                onChange={(e) => setIsOpen(e.target.checked)}
                className="w-4 h-4 accent-[#15803D]"
              />
              <div>
                <p className="text-xs font-bold text-zinc-900">
                  Open Now &amp; Receive Live Order Broadcasts
                </p>
                <p className="text-[11px] text-zinc-600">
                  When checked, you immediately get sound + popup alerts whenever customers place orders.
                </p>
              </div>
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingShop}
          className="w-full h-12 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
        >
          {savingShop ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Saving Shop Account...
            </>
          ) : isEditingExisting ? (
            'Save Shop Changes'
          ) : (
            'Register Shop & Start Receiving Orders'
          )}
        </button>
      </form>
    </section>
  );

  // New Shop Registration View
  if (!myShop) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-6 pb-24 space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-[#FC8019]">
            Signed in as {user.email}
          </span>
        </div>
        {renderRegistrationForm(false)}
      </main>
    );
  }

  const renderIncomingOrderCard = (o: Order) => {
    const totalUnits = o.items.reduce((s, it) => s + it.quantity, 0);
    const isClaiming = claimingOrderId === o.id;
    const isUnread = !readAdminOrderNotifIds.includes(o.id);

    return (
      <article
        key={o.id}
        id={`shop-order-${o.id}`}
        className={`bg-white border rounded-2xl overflow-hidden shadow-xs transition-all ${
          highlightedOrderId === o.id
            ? 'border-[#FC8019] ring-2 ring-[#FC8019]/40'
            : 'border-orange-200'
        }`}
      >
        <div className="h-1 bg-gradient-to-r from-[#FC8019] via-[#E23744] to-[#15803D]" />
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-[#FC8019] text-white text-[10px] font-bold uppercase tracking-wide">
                  New Broadcast Order
                </span>
                <span className="font-mono text-xs font-bold text-zinc-800">
                  #{o.id.slice(-8)}
                </span>
                <span className="text-xs text-zinc-500">
                  · {formatTimestampWithTime(o.createdAt)}
                </span>
              </div>
              <h3 className="font-display text-base font-extrabold text-zinc-900">
                {o.shippingAddress.fullName} · {o.shippingAddress.city} ({o.shippingAddress.pincode})
              </h3>
              <p className="text-xs text-zinc-600">
                {totalUnits} {totalUnits === 1 ? 'item' : 'items'} ·{' '}
                <strong className="text-zinc-900">{formatINR(o.finalAmount)}</strong> ·{' '}
                {o.paymentMethod} ({o.paymentStatus})
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {isUnread && (
                <button
                  type="button"
                  onClick={() => markAdminOrderNotifRead(o.id)}
                  className="min-h-[44px] px-3.5 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-[#FC8019] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  Seen
                </button>
              )}
              <button
                type="button"
                disabled={isClaiming || myShop.status !== 'Active'}
                onClick={() => void handleAcceptOrder(o.id)}
                className="min-h-[44px] px-5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isClaiming ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Claiming Order...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Accept &amp; Control Order
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="border border-zinc-200/80 rounded-xl divide-y divide-zinc-100 overflow-hidden">
            {o.items.map((item, idx) => (
              <div
                key={`${item.productId}_${idx}`}
                className="px-3.5 py-2.5 flex items-center gap-3 bg-zinc-50/40"
              >
                <div className="w-12 h-10 rounded-lg bg-zinc-100 overflow-hidden shrink-0">
                  <ProductImage
                    src={item.image}
                    alt={item.title}
                    title={item.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-[#FC8019] font-mono text-[11px] font-bold tabular-nums">
                      {item.quantity}×
                    </span>
                    <p className="text-xs sm:text-sm font-bold text-zinc-900 truncate">
                      {item.title}
                    </p>
                  </div>
                  {item.variantLabel && (
                    <p className="text-[11px] text-zinc-500">{item.variantLabel}</p>
                  )}
                </div>
                <span className="text-xs sm:text-sm font-bold text-zinc-900 tabular-nums shrink-0">
                  {formatINR(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 text-xs text-zinc-500 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#E23744] shrink-0" />
              <span className="truncate">
                {o.shippingAddress.street}, {o.shippingAddress.city} - {o.shippingAddress.pincode}
              </span>
            </span>
            <span className="text-[11px] font-semibold text-[#15803D] shrink-0">
              First shop to accept controls fulfillment
            </span>
          </div>
        </div>
      </article>
    );
  };

  const renderControlledOrderCard = (o: Order) => {
    const totalUnits = o.items.reduce((s, it) => s + it.quantity, 0);
    const statusMeta = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.Packed;
    const StatusBadgeIcon = statusMeta.Icon;
    const isFinished = o.status === 'Delivered' || o.status === 'Cancelled';
    const statusSteps = o.statusHistory || [];
    const cancelNote =
      o.cancellationNote ||
      (o.status === 'Cancelled'
        ? [...statusSteps].reverse().find((s) => s.status === 'Cancelled')?.note
        : undefined);

    const quickNextStep: {
      nextStatus: OrderStatus;
      label: string;
      note: string;
      btnClass: string;
    } | null =
      o.status === 'Packed'
        ? {
            nextStatus: 'Shipped',
            label: 'Mark Picked Up',
            note: `Order packed and dispatched by ${myShop.shopName}`,
            btnClass: 'bg-sky-600 hover:bg-sky-700 text-white',
          }
        : o.status === 'Shipped'
          ? {
              nextStatus: 'Out for Delivery',
              label: 'Dispatch Rider (Send PIN)',
              note: `Rider out for delivery from ${myShop.shopName} · 4-digit delivery PIN sent to customer app notification`,
              btnClass: 'bg-[#FC8019] hover:bg-[#E86F0C] text-white',
            }
          : o.status === 'Out for Delivery' && (!o.deliveryCode || o.deliveryCodeVerified)
            ? {
                nextStatus: 'Delivered',
                label: 'Mark Delivered',
                note: `Order delivered to customer doorstep by ${myShop.shopName}`,
                btnClass: 'bg-[#15803D] hover:bg-[#166534] text-white',
              }
            : null;

    return (
      <article
        key={o.id}
        id={`shop-order-${o.id}`}
        className={`bg-white border rounded-2xl overflow-hidden shadow-xs transition-all ${
          highlightedOrderId === o.id
            ? 'border-[#FC8019] ring-2 ring-[#FC8019]/40'
            : 'border-zinc-200'
        }`}
      >
        <div className="bg-zinc-50 border-b border-zinc-200 px-4 sm:px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-2 flex-1">
            <div>
              <span className="text-zinc-500 block">Order ID</span>
              <span className="font-mono font-bold text-zinc-900">#{o.id.slice(-8)}</span>
            </div>
            <div>
              <span className="text-zinc-500 block">Accepted At</span>
              <span className="font-semibold text-zinc-800 tabular-nums">
                {formatTimestampWithTime(o.acceptedAt || o.createdAt)}
              </span>
            </div>
            <div>
              <span className="text-zinc-500 block">Est. Delivery</span>
              <span className="font-semibold text-zinc-800">{o.estimatedDelivery}</span>
            </div>
            <div>
              <span className="text-zinc-500 block">Total ({o.paymentMethod})</span>
              <span className="font-bold text-zinc-900 tabular-nums">
                {formatINR(o.finalAmount)} ({o.paymentStatus})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <span className="px-2.5 py-1 rounded-lg bg-white border border-zinc-200 text-zinc-700 font-semibold tabular-nums">
              {totalUnits} {totalUnits === 1 ? 'unit' : 'units'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-bold ${statusMeta.badgeClass}`}
            >
              <StatusBadgeIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{o.status}</span>
            </span>
          </div>
        </div>

        {/* Customer Contact + Order Control Bar */}
        <div className="px-4 sm:px-5 py-3 bg-white border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-zinc-600 flex items-center gap-2 flex-wrap">
            <span className="font-bold text-zinc-900">{o.shippingAddress.fullName}</span>
            <span>·</span>
            <span className="font-mono">+91 {o.shippingAddress.phone}</span>
            {formatTelHref(o.shippingAddress.phone) && (
              <a
                href={formatTelHref(o.shippingAddress.phone)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-bold transition-colors whitespace-nowrap"
              >
                <PhoneCall className="w-3 h-3 shrink-0" />
                <span>Call Customer</span>
              </a>
            )}
          </div>

          {!isFinished && (
            <div className="flex items-center gap-2 flex-wrap">
              <select
                aria-label={`Payment status for ${o.id}`}
                value={o.paymentStatus}
                onChange={async (e) => {
                  try {
                    await updateOrderByAdmin(o, o.status, e.target.value as PaymentStatus);
                    notify(`Updated payment status for #${o.id.slice(-8)}`);
                  } catch {
                    notify('Could not update payment status for this order.', 'error');
                  }
                }}
                className="h-9 px-2.5 border border-zinc-200 rounded-lg text-xs font-medium bg-white cursor-pointer"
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
                        `Online payment of ₹${o.finalAmount} verified by ${myShop.shopName}`
                      );
                      notify(`Verified & marked #${o.id.slice(-8)} as Paid`);
                    } catch {
                      notify('Could not verify payment status for this order.', 'error');
                    }
                  }}
                  className="h-9 px-2.5 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verify Paid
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
                          `Order #${o.id.slice(-8)} dispatched! 4-digit delivery PIN sent to customer app.`
                        );
                      } else {
                        notify(`Moved order #${o.id.slice(-8)} to ${quickNextStep.nextStatus}`);
                      }
                    } catch {
                      notify('Could not update order status. Please refresh and try again.', 'error');
                    }
                  }}
                  className={`h-9 px-3 text-xs font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${quickNextStep.btnClass}`}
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
                      'Enter the customer’s 4-digit delivery PIN below to complete delivery.',
                      'info'
                    );
                    return;
                  }
                  try {
                    markAdminOrderNotifRead(o.id);
                    const generatedCode = await updateOrderByAdmin(o, nextSt);
                    if (nextSt === 'Out for Delivery' && generatedCode) {
                      notify(
                        `Order #${o.id.slice(-8)} is Out for Delivery! 4-digit PIN sent to customer.`
                      );
                    } else {
                      notify(`Updated order #${o.id.slice(-8)} to ${nextSt}`);
                    }
                  } catch {
                    notify('Could not update order status. Please refresh and try again.', 'error');
                  }
                }}
                className="h-9 px-2.5 border border-zinc-300 rounded-lg text-xs font-semibold bg-white text-zinc-900 cursor-pointer"
              >
                {SHOP_CONTROLLABLE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => openCancelOrderModal(o)}
                className="h-9 px-2.5 border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <MessageSquareWarning className="w-3.5 h-3.5" />
                Cancel &amp; Note
              </button>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Rider Handover & 4-Digit Delivery Code Verification */}
          {!isFinished && o.status === 'Out for Delivery' && !o.deliveryCodeVerified && (
            <div
              className={`rounded-2xl border p-4 space-y-3 transition-all ${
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
                    <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                      Rider Handover &amp; 4-Digit Delivery PIN
                    </p>
                    <p className="text-xs text-zinc-600 mt-0.5">
                      {o.deliveryCode
                        ? `Ask ${o.shippingAddress.fullName} for the 4-digit PIN from their app notification to verify delivery.`
                        : 'Send a one-time 4-digit delivery verification PIN to the customer app.'}
                    </p>
                  </div>
                </div>
                {!o.deliveryCode && (
                  <button
                    type="button"
                    disabled={busyDeliveryActionId === o.id}
                    onClick={async () => {
                      setBusyDeliveryActionId(o.id);
                      try {
                        await generateOneTimeDeliveryCodeIfMissing(o);
                        setPinInputs((prev) => ({ ...prev, [o.id]: '' }));
                        notify('One-time 4-digit delivery PIN sent to customer notification');
                      } catch (err) {
                        notify(
                          err instanceof Error ? err.message : 'Could not send delivery PIN',
                          'error'
                        );
                      } finally {
                        setBusyDeliveryActionId(null);
                      }
                    }}
                    className="h-9 px-3 rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send Delivery PIN
                  </button>
                )}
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
                      notify(`PIN verified! Order #${o.id.slice(-8)} marked Delivered.`);
                    } catch (err) {
                      notify(
                        err instanceof Error ? err.message : 'Incorrect 4-digit delivery code.',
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
                      htmlFor={`shop-pin-input-${o.id}`}
                      className="text-xs font-bold text-zinc-800 inline-flex items-center gap-1"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#FC8019]" />
                      Customer PIN:
                    </label>
                    <input
                      id={`shop-pin-input-${o.id}`}
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={pinInputs[o.id] || ''}
                      onChange={(e) =>
                        setPinInputs((prev) => ({
                          ...prev,
                          [o.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                        }))
                      }
                      placeholder="4-digit PIN"
                      className="w-32 h-9 px-3 rounded-xl border border-zinc-300 bg-white font-mono text-sm font-extrabold tracking-[0.25em] text-center text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                    />
                    {o.paymentMethod === 'COD' && o.paymentStatus === 'Pending' && (
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={codPaidFlags[o.id] ?? true}
                          onChange={(e) =>
                            setCodPaidFlags((prev) => ({ ...prev, [o.id]: e.target.checked }))
                          }
                          className="accent-[#15803D]"
                        />
                        <span>COD Collected ({formatINR(o.finalAmount)})</span>
                      </label>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={busyDeliveryActionId === o.id || (pinInputs[o.id] || '').length !== 4}
                    className="h-9 px-4 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verify PIN &amp; Mark Delivered
                  </button>
                </form>
              )}
            </div>
          )}

          {o.status === 'Cancelled' && cancelNote && (
            <div className="bg-rose-50/80 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-800 flex items-start gap-2">
              <MessageSquareWarning className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold uppercase tracking-wider text-[11px] text-rose-700">
                  Cancellation Note Sent to Customer
                </p>
                <p className="text-zinc-800 font-medium mt-0.5">{cancelNote}</p>
              </div>
            </div>
          )}

          <div className="border border-zinc-200/80 rounded-xl divide-y divide-zinc-100 overflow-hidden">
            {o.items.map((item, idx) => (
              <div key={`${item.productId}_${idx}`} className="px-3.5 py-2.5 flex items-center gap-3">
                <div className="w-12 h-10 rounded-lg bg-zinc-100 overflow-hidden shrink-0">
                  <ProductImage
                    src={item.image}
                    alt={item.title}
                    title={item.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-[#FC8019] font-mono text-[11px] font-bold tabular-nums">
                      {item.quantity}×
                    </span>
                    <p className="text-xs sm:text-sm font-bold text-zinc-900 truncate">
                      {item.title}
                    </p>
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    {formatINR(item.price)} × {item.quantity}
                    {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                  </p>
                </div>
                <span className="text-xs sm:text-sm font-bold text-zinc-900 tabular-nums shrink-0">
                  {formatINR(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-zinc-100 text-xs">
            <div className="space-y-1 text-zinc-600">
              <p className="font-bold text-zinc-900 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#E23744]" />
                Delivery Address ({o.shippingAddress.addressType})
              </p>
              <p>{o.shippingAddress.street}</p>
              {o.shippingAddress.landmark && <p>Landmark: {o.shippingAddress.landmark}</p>}
              <p>
                {o.shippingAddress.city}, {o.shippingAddress.state} -{' '}
                <span className="font-mono">{o.shippingAddress.pincode}</span>
              </p>
              {o.shippingAddress.deliveryInstructions && (
                <p className="bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 text-amber-900 font-medium mt-1">
                  Customer Note: {o.shippingAddress.deliveryInstructions}
                </p>
              )}
            </div>

            <div className="space-y-1.5 text-zinc-600 tabular-nums">
              <p className="font-bold text-zinc-900 flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-[#15803D]" />
                Order Bill &amp; Timeline
              </p>
              <div className="flex justify-between">
                <span>Final Amount ({o.paymentMethod})</span>
                <strong className="text-zinc-900">{formatINR(o.finalAmount)}</strong>
              </div>
              {o.feedback && (
                <p className="text-zinc-800 font-semibold flex items-center gap-1 pt-1">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  Rating: Food {o.feedback.foodRating}/5 · Delivery {o.feedback.deliveryRating}/5
                </p>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 pb-24 space-y-6">
      {/* Header */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="mt-0.5 p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-zinc-900">
                {myShop.shopName}
              </h1>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                  myShop.status === 'Active'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {myShop.status}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
              {myShop.shopType} · {myShop.city} ({myShop.pincode}) · +91 {myShop.phone}
              {' · '}
              {myShop.ownerAadhaarNumber ? (
                <span className={myShop.aadhaarVerified ? 'text-[#15803D] font-semibold' : 'text-amber-700 font-semibold'}>
                  Aadhaar {maskAadhaarNumber(myShop.ownerAadhaarNumber)}{' '}
                  ({myShop.aadhaarVerified ? 'KYC Verified' : 'KYC Pending'})
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="text-rose-600 font-semibold underline cursor-pointer"
                >
                  Add Owner Aadhaar KYC
                </button>
              )}
            </p>
            <div className="flex items-center gap-1.5 flex-wrap mt-1">
              <span className="text-[11px] font-semibold text-zinc-500 inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#FC8019]" />
                Delivery Pincodes:
              </span>
              {normalizeServiceablePincodes(myShop.pincode, myShop.serviceablePincodes).map((pin) => (
                <span
                  key={pin}
                  className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-[#FC8019] font-mono text-[10px] font-bold"
                >
                  {pin}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={togglingOpen || myShop.status !== 'Active'}
            onClick={() => void handleToggleOpen()}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
              myShop.isOpen
                ? 'bg-emerald-50 border-emerald-300 text-[#15803D] hover:bg-emerald-100'
                : 'bg-zinc-100 border-zinc-300 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {myShop.isOpen ? 'Open · Receiving Orders' : 'Paused · Closed'}
          </button>

          <button
            type="button"
            onClick={toggleAdminSound}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              adminSoundEnabled
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                : 'bg-white border-zinc-300 text-zinc-600 hover:bg-zinc-50'
            }`}
          >
            {adminSoundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            {adminSoundEnabled ? 'Sound On' : 'Muted'}
          </button>

          {adminSoundEnabled && (
            <button
              type="button"
              onClick={testAdminOrderSound}
              className="min-h-[40px] px-3 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-bold cursor-pointer"
            >
              Test Voice
            </button>
          )}

          <button
            type="button"
            onClick={() => void requestBrowserNotificationPermission()}
            className="min-h-[40px] px-3 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5 text-[#FC8019]" />
            Browser Alerts
          </button>
        </div>
      </div>

      {myShop.status === 'Suspended' && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-rose-800">
          <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm text-rose-900">Shop Account Temporarily Suspended</p>
            <p className="mt-0.5">
              Your restaurant/shop account has been paused by NCE CART administration. You will not receive live order broadcasts until reactivated.
            </p>
          </div>
        </div>
      )}

      {/* 4 Section Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setActiveTab('incoming')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
            activeTab === 'incoming'
              ? 'border-[#FC8019] bg-orange-50/75 ring-2 ring-orange-100'
              : 'border-zinc-200 bg-white hover:border-zinc-300'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-orange-100 text-[#FC8019] flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-zinc-900">Incoming Alerts</p>
              <p className="text-xs text-zinc-500 truncate">Broadcast orders to accept</p>
            </div>
          </div>
          <span className="font-display text-xl font-extrabold text-[#FC8019] tabular-nums">
            {myShop.isOpen && myShop.status === 'Active' ? shopOpenOrders.length : 0}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('controlled')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
            activeTab === 'controlled'
              ? 'border-[#15803D] bg-emerald-50/75 ring-2 ring-emerald-100'
              : 'border-zinc-200 bg-white hover:border-zinc-300'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-zinc-900">My Controlled Orders</p>
              <p className="text-xs text-zinc-500 truncate">Accepted &amp; managed by you</p>
            </div>
          </div>
          <span className="font-display text-xl font-extrabold text-[#15803D] tabular-nums">
            {shopAcceptedOrders.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('menu')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
            activeTab === 'menu'
              ? 'border-[#FC8019] bg-orange-50/75 ring-2 ring-orange-100'
              : 'border-zinc-200 bg-white hover:border-zinc-300'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <UtensilsCrossed className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-zinc-900">My Menu</p>
              <p className="text-xs text-zinc-500 truncate">Dishes &amp; live stock</p>
            </div>
          </div>
          <span className="font-display text-xl font-extrabold text-zinc-900 tabular-nums">
            {myMenuProducts.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
            activeTab === 'profile'
              ? 'border-zinc-900 bg-zinc-100/80 ring-2 ring-zinc-200'
              : 'border-zinc-200 bg-white hover:border-zinc-300'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-zinc-100 text-zinc-700 flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-zinc-900">Shop Profile</p>
              <p className="text-xs text-zinc-500 truncate">Edit address, phone &amp; category</p>
            </div>
          </div>
        </button>
      </div>

      {/* TAB 1: Incoming Broadcast Order Alerts */}
      {activeTab === 'incoming' && (
        <div className="space-y-4">
          <div className="bg-orange-50/70 border border-orange-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-zinc-700">
            <BellRing className="w-4 h-4 text-[#FC8019] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Every customer order is broadcast in real time to <strong>all open registered shops &amp; restaurants</strong>. Tap <strong>Accept &amp; Control Order</strong> first to lock the order exclusively to <strong>{myShop.shopName}</strong>.
            </p>
          </div>

          {myShop.status !== 'Active' ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-sm text-zinc-500">
              Shop notifications are disabled while your account is suspended.
            </div>
          ) : !myShop.isOpen ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-3">
              <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
              <h2 className="font-display text-lg font-bold text-zinc-900">
                Your shop is currently Paused / Closed
              </h2>
              <p className="text-xs sm:text-sm text-zinc-500 max-w-md mx-auto">
                Switch your shop to <strong>Open</strong> above to receive live broadcast orders and voice alerts.
              </p>
              <button
                type="button"
                onClick={() => void handleToggleOpen()}
                className="px-5 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Open Shop Now
              </button>
            </div>
          ) : shopOpenOrders.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-2">
              <Store className="w-10 h-10 text-zinc-300 mx-auto" />
              <h2 className="font-display text-lg font-bold text-zinc-900">
                No unassigned orders waiting right now
              </h2>
              <p className="text-xs sm:text-sm text-zinc-500 max-w-md mx-auto">
                Keep this app open — whenever any customer places a new order, you will immediately get a sound + popup notification here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">{shopOpenOrders.map(renderIncomingOrderCard)}</div>
          )}
        </div>
      )}

      {/* TAB 2: Orders Claimed & Controlled Exclusively by This Shop */}
      {activeTab === 'controlled' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 p-1 bg-zinc-200/70 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setControlledFilter('active')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                controlledFilter === 'active'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Active Fulfillment ({activeControlledOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setControlledFilter('history')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                controlledFilter === 'history'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Delivered &amp; Cancelled ({historyControlledOrders.length})
            </button>
          </div>

          {visibleControlledOrders.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-2">
              <PackageCheck className="w-10 h-10 text-zinc-300 mx-auto" />
              <p className="font-display text-base font-bold text-zinc-900">
                {controlledFilter === 'active'
                  ? 'No active orders currently assigned to your shop'
                  : 'No completed or cancelled orders yet'}
              </p>
              <p className="text-xs text-zinc-500">
                Orders you accept from Incoming Alerts appear here for cooking, dispatch, PIN verification, and delivery.
              </p>
            </div>
          ) : (
            <div className="space-y-4">{visibleControlledOrders.map(renderControlledOrderCard)}</div>
          )}
        </div>
      )}

      {/* TAB 3: Shop's Own Kitchen / Store Menu */}
      {activeTab === 'menu' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5">
            <div>
              <h2 className="font-display text-lg font-bold text-zinc-900">
                {myShop.shopName} Live Menu ({myMenuProducts.length})
              </h2>
              <p className="text-xs text-zinc-500">
                Dishes &amp; groceries added here appear in the customer catalog under your kitchen name.
              </p>
            </div>
            <button
              type="button"
              disabled={myShop.status !== 'Active'}
              onClick={() => openMenuForm()}
              className="px-4 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add New Dish / Item
            </button>
          </div>

          {menuFormOpen && (
            <form
              onSubmit={handleSaveMenuProduct}
              className="bg-white border border-orange-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <h3 className="font-display text-base font-bold text-zinc-900">
                  {editingMenuProduct ? `Edit "${editingMenuProduct.title}"` : 'Add New Menu Item'}
                </h3>
                <button
                  type="button"
                  onClick={() => setMenuFormOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-zinc-700 mb-1">Dish / Item Title *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={180}
                    value={menuTitle}
                    onChange={(e) => setMenuTitle(e.target.value)}
                    placeholder="e.g., Special Paneer Tikka Biryani"
                    className="w-full h-10 px-3 border border-zinc-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">Category *</label>
                  <select
                    value={menuCategory}
                    onChange={(e) => setMenuCategory(e.target.value as CategoryName)}
                    className="w-full h-10 px-3 border border-zinc-300 rounded-xl text-sm bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">Dietary</label>
                  <select
                    value={menuDietary}
                    onChange={(e) => setMenuDietary(e.target.value as DietaryType)}
                    className="w-full h-10 px-3 border border-zinc-300 rounded-xl text-sm bg-white"
                  >
                    <option value="Veg">Veg</option>
                    <option value="Non-Veg">Non-Veg</option>
                    <option value="Vegan">Vegan</option>
                    <option value="Eggitarian">Eggitarian</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">Portion / Pack Size</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={menuUnitLabel}
                    onChange={(e) => setMenuUnitLabel(e.target.value)}
                    placeholder="e.g., 500 g / 1 Plate"
                    className="w-full h-10 px-3 border border-zinc-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">Prep + Delivery (mins)</label>
                  <input
                    type="number"
                    min={10}
                    max={90}
                    value={menuDeliveryMins}
                    onChange={(e) => setMenuDeliveryMins(e.target.value)}
                    className="w-full h-10 px-3 border border-zinc-300 rounded-xl font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">MRP (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={menuMrp}
                    onChange={(e) => setMenuMrp(e.target.value)}
                    className="w-full h-10 px-3 border border-zinc-300 rounded-xl font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">
                    Selling / Half Price (₹) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={menuPrice}
                    onChange={(e) => setMenuPrice(e.target.value)}
                    className="w-full h-10 px-3 border border-zinc-300 rounded-xl font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">
                    Full Plate Price (₹) <span className="font-normal text-zinc-400">(Optional)</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={menuFullPrice}
                    onChange={(e) => setMenuFullPrice(e.target.value)}
                    placeholder="Leave blank if single size"
                    className="w-full h-10 px-3 border border-zinc-300 rounded-xl font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">Available Stock *</label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    required
                    value={menuStock}
                    onChange={(e) => setMenuStock(e.target.value)}
                    className="w-full h-10 px-3 border border-zinc-300 rounded-xl font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">
                    Dish Image URL or Gallery Upload
                  </label>
                  <input
                    type="text"
                    value={menuImageUrl}
                    onChange={(e) => setMenuImageUrl(e.target.value)}
                    className="w-full h-10 px-3 border border-zinc-300 rounded-xl text-xs font-mono"
                  />
                </div>
                <label className="h-10 px-4 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FC8019] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
                  {uploadingMenuImage ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Uploading Photo...
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      Upload Dish Photo (Cloud / Compressed)
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingMenuImage(true);
                      try {
                        const uploaded = await uploadMarketplaceImage(file, 'products', 'product');
                        setMenuImageUrl(uploaded.url);
                        notify(
                          uploaded.storedInCloud
                            ? `Photo uploaded to Cloud Storage (${uploaded.sizeKB} KB)`
                            : `Photo optimized (${uploaded.sizeKB} KB)`
                        );
                      } catch (err) {
                        notify(
                          err instanceof Error ? err.message : 'Could not process image',
                          'error'
                        );
                      } finally {
                        setUploadingMenuImage(false);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={menuDesc}
                  onChange={(e) => setMenuDesc(e.target.value)}
                  placeholder="Ingredients, spice level, and serving size..."
                  className="w-full p-3 border border-zinc-300 rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMenuFormOpen(false)}
                  className="px-4 py-2 border border-zinc-300 rounded-xl text-xs font-semibold text-zinc-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMenuProduct}
                  className="px-5 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {savingMenuProduct ? 'Saving...' : editingMenuProduct ? 'Save Changes' : 'Publish Item'}
                </button>
              </div>
            </form>
          )}

          {myMenuProducts.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-2">
              <UtensilsCrossed className="w-10 h-10 text-zinc-300 mx-auto" />
              <p className="font-display text-base font-bold text-zinc-900">
                No menu items added by {myShop.shopName} yet
              </p>
              <p className="text-xs text-zinc-500">
                Click &ldquo;Add New Dish / Item&rdquo; above to list your restaurant dishes on NCE CART.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {myMenuProducts.map((p) => (
                <article
                  key={p.id}
                  className="bg-white border border-zinc-200 rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs"
                >
                  <div className="flex gap-3 p-4">
                    <div className="w-20 h-20 rounded-xl bg-zinc-100 overflow-hidden shrink-0">
                      <ProductImage
                        src={p.images[0]}
                        alt={p.title}
                        category={p.category}
                        title={p.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] font-bold uppercase text-zinc-500">{p.category}</p>
                      <h3 className="text-sm font-bold text-zinc-900 line-clamp-2">{p.title}</h3>
                      <p className="text-xs font-bold text-zinc-900 mt-1 tabular-nums">
                        {formatINR(p.price)}{' '}
                        {p.mrp > p.price && (
                          <span className="text-zinc-400 line-through font-normal">
                            {formatINR(p.mrp)}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                        Stock: <strong>{p.stock}</strong> · {p.deliveryMinutes ?? 22} mins
                      </p>
                    </div>
                  </div>
                  <div className="px-4 py-2.5 bg-zinc-50 border-t border-zinc-100 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        await saveProduct({ ...p, stock: p.stock > 0 ? 0 : 25 }, false);
                        notify(p.stock > 0 ? `"${p.title}" marked Sold Out` : `"${p.title}" back In Stock`);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                        p.stock > 0
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                      }`}
                    >
                      {p.stock > 0 ? 'In Stock (Mark Sold Out)' : 'Sold Out (Restock 25)'}
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openMenuForm(p)}
                        className="text-zinc-700 font-semibold hover:text-[#FC8019] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${p.title}`}
                        onClick={async () => {
                          await deleteProductById(p.id);
                          notify(`Deleted "${p.title}"`, 'info');
                        }}
                        className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Shop Profile Editor */}
      {activeTab === 'profile' && renderRegistrationForm(true)}

      {/* Cancel Order With Customer Note Modal */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-zinc-200 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-900 flex items-center gap-2">
                  <MessageSquareWarning className="w-5 h-5 text-rose-600" />
                  Cancel Order &amp; Notify Customer
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Order #{cancellingOrder.id.slice(-8)} · {cancellingOrder.shippingAddress.fullName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancellingOrder(null)}
                aria-label="Close cancel modal"
                className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmCancelOrder} className="space-y-4">
              <div>
                <span className="block text-xs font-semibold text-zinc-700 mb-2">
                  Quick Issue Reasons
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CANCEL_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCancelIssueNote(preset)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium text-left transition-colors cursor-pointer ${
                        cancelIssueNote === preset
                          ? 'bg-rose-50 border-rose-300 text-rose-800 font-semibold'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Cancellation Note / Issue for Customer *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  maxLength={500}
                  value={cancelIssueNote}
                  onChange={(e) => setCancelIssueNote(e.target.value)}
                  placeholder="Write the exact issue reason the customer will see..."
                  className="w-full p-3 border border-zinc-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              {cancellingOrder.paymentStatus === 'Paid' && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markRefundedOnCancel}
                    onChange={(e) => setMarkRefundedOnCancel(e.target.checked)}
                    className="accent-rose-600"
                  />
                  <span>
                    Mark online payment ({formatINR(cancellingOrder.finalAmount)}) as Refunded
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setCancellingOrder(null)}
                  className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Keep Order
                </button>
                <button
                  type="submit"
                  disabled={submittingCancel}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-60"
                >
                  {submittingCancel ? 'Cancelling...' : 'Confirm Cancel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
