import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Database,
  IndianRupee,
  Package,
  Pencil,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { PRODUCT_IMAGE_PRESETS, SEED_PRODUCTS } from '../data/seedProducts';
import { useStore } from '../context/StoreContext';
import { BOOTSTRAPPED_ADMIN_EMAILS } from '../lib/firebase';
import {
  type AdminPartnerRecord,
  deleteProductById,
  grantAdminAccess,
  revokeAdminAccess,
  saveProduct,
  subscribeAdminsForAdmin,
  subscribeAllOrdersForAdmin,
  subscribeAllUsersForAdmin,
  updateOrderByAdmin,
} from '../services/marketplaceService';
import {
  CATEGORIES,
  type CategoryName,
  type DietaryType,
  type Order,
  type OrderStatus,
  type PaymentStatus,
  type Product,
  type UserProfile,
} from '../types';
import { formatDateTime, formatINR, sanitizeId } from '../utils/format';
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

export const AdminView: React.FC = () => {
  const {
    user,
    isAdmin,
    products,
    catalogSeededInDb,
    seedDatabaseCatalog,
    goBack,
    setShowAuthModal,
    notify,
  } = useStore();

  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'partners'>('overview');
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>([]);
  const [adminPartners, setAdminPartners] = useState<AdminPartnerRecord[]>([]);
  const [searchProd, setSearchProd] = useState('');
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerEmailInput, setPartnerEmailInput] = useState('');
  const [busyPartnerId, setBusyPartnerId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    const unsubOrders = subscribeAllOrdersForAdmin(setAdminOrders);
    const unsubUsers = subscribeAllUsersForAdmin(setRegisteredUsers);
    const unsubAdmins = subscribeAdminsForAdmin(setAdminPartners);
    return () => {
      unsubOrders();
      unsubUsers();
      unsubAdmins();
    };
  }, [isAdmin]);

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

  const openNewProductModal = () => {
    setIsNewProduct(true);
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
    await saveProduct(
      {
        ...editingProduct,
        id: sanitizeId(editingProduct.id),
      },
      isNewProduct
    );
    notify(isNewProduct ? 'Product added to catalog' : 'Product updated');
    setEditingProduct(null);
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
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit flex-wrap">
        {(
          [
            { id: 'overview', label: 'Analytics Overview' },
            { id: 'products', label: `Products (${products.length})` },
            { id: 'orders', label: `Orders (${adminOrders.length})` },
            {
              id: 'partners',
              label: `Partners & Admins (${BOOTSTRAPPED_ADMIN_EMAILS.length + adminPartners.filter((a) => !(BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(a.email.toLowerCase())).length})`,
            },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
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

            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Total Orders</span>
                <ShoppingBag className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {analytics.totalOrders}
              </p>
              <p className="mt-1 text-xs text-slate-500">Live Firestore orders</p>
            </div>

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
                          onClick={() => {
                            setIsNewProduct(false);
                            setEditingProduct(p);
                          }}
                          className="text-xs font-semibold text-[#FC8019] hover:underline cursor-pointer"
                        >
                          Restock
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {analytics.statusCounts.length > 0 && (
                <div className="pt-4 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Order Status Breakdown
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                    {analytics.statusCounts.map((s) => (
                      <span key={s.status} className="bg-slate-100 text-slate-800 px-2.5 py-1 rounded-md font-medium">
                        {s.status}: <strong>{s.count}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}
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
                          <p className="text-xs text-slate-500">{p.brand}</p>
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
                          onClick={() => {
                            setIsNewProduct(false);
                            setEditingProduct(p);
                          }}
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

      {/* ORDERS TAB */}
      {tab === 'orders' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {adminOrders.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No customer orders have been placed yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3">Order ID</th>
                    <th className="px-5 py-3">Customer & Items</th>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                    <th className="px-5 py-3">Payment</th>
                    <th className="px-5 py-3">Fulfillment Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {adminOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono text-xs font-bold text-slate-900 whitespace-nowrap">
                        {o.id}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{o.shippingAddress.fullName}</p>
                        <p className="text-xs text-slate-500">
                          {o.shippingAddress.city} · +91 {o.shippingAddress.phone} · {o.userEmail}
                        </p>
                        <p className="text-xs text-slate-700 mt-1 line-clamp-2">
                          {o.items.map((item) => `${item.quantity}x ${item.title}`).join(', ')}
                        </p>
                        {o.shippingAddress.deliveryInstructions && (
                          <p className="text-[11px] text-amber-800 mt-0.5">
                            Note: {o.shippingAddress.deliveryInstructions}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateTime(o.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatINR(o.finalAmount)}
                      </td>
                      <td className="px-5 py-3.5">
                        <select
                          value={o.paymentStatus}
                          onChange={async (e) => {
                            await updateOrderByAdmin(o, o.status, e.target.value as PaymentStatus);
                            notify(`Updated payment status for ${o.id}`);
                          }}
                          className="h-8 px-2 border border-slate-200 rounded-lg text-xs font-medium bg-white cursor-pointer"
                        >
                          <option value="Pending">Pending ({o.paymentMethod})</option>
                          <option value="Paid">Paid ({o.paymentMethod})</option>
                          <option value="Refunded">Refunded</option>
                        </select>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          {o.status === 'Ordered' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateOrderByAdmin(
                                  o,
                                  'Packed',
                                  o.paymentStatus,
                                  'Order accepted by Restaurant Partner'
                                );
                                notify(`Accepted order ${o.id}`);
                              }}
                              className="h-8 px-3 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Accept Order
                            </button>
                          )}
                          <select
                            value={o.status}
                            onChange={async (e) => {
                              await updateOrderByAdmin(o, e.target.value as OrderStatus);
                              notify(`Updated order ${o.id} to ${e.target.value}`);
                            }}
                            className="h-8 px-2.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white text-slate-900 cursor-pointer"
                          >
                            {ALL_ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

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
                className="h-10 px-3.5 border border-slate-300 bg-white rounded-lg text-sm flex-1 lg:w-64 focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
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
                          <p className="text-xs text-slate-500 truncate">
                            {u.email}
                            {u.phone ? ` · +91 ${u.phone}` : ''}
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Selling Price (₹)</label>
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
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Food & Grocery Image Preset</label>
                  <select
                    value={editingProduct.images[0] || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, images: [e.target.value] })}
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  >
                    {PRODUCT_IMAGE_PRESETS.map((preset) => (
                      <option key={preset.url} value={preset.url}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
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
                  className="px-5 py-2 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  {isNewProduct ? 'Create Product' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
