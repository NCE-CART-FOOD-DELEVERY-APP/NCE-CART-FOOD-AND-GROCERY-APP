import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Loader2,
  LocateFixed,
  Lock,
  MapPin,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { createOrder, saveAddress } from '../services/marketplaceService';
import type { Address, AddressType, Order, PaymentMethod } from '../types';
import { formatExpressEta, formatINR, lookupPincode, sanitizeId } from '../utils/format';
import { detectCurrentLocation } from '../utils/location';
import { calculateCartPricing } from './CartView';
import { ProductImage } from './ProductImage';
import { ServiceWaitlistCard } from './ServiceWaitlistCard';

interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (resp: { error?: { description?: string } }) => void) => void;
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    const win = window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => RazorpayInstance };
    if (win.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function downloadInvoiceText(order: Order) {
  const lines = [
    '====================================================',
    '                 NCE CART TAX INVOICE               ',
    '====================================================',
    `Order ID:        ${order.id}`,
    `Order Date:      ${new Date().toLocaleDateString('en-IN')}`,
    `Status:          ${order.status}`,
    `Payment Method:  ${order.paymentMethod} (${order.paymentStatus})`,
    ...(order.razorpayOrderId ? [`Gateway Ref ID:  ${order.razorpayOrderId}`] : []),
    ...(order.razorpayPaymentId ? [`Payment ID:      ${order.razorpayPaymentId}`] : []),
    `Est. Delivery:   ${order.estimatedDelivery}`,
    '',
    'SHIPPING ADDRESS:',
    `${order.shippingAddress.fullName} (${order.shippingAddress.addressType})`,
    `${order.shippingAddress.street}${order.shippingAddress.landmark ? ` (Near ${order.shippingAddress.landmark})` : ''}`,
    `${order.shippingAddress.city}, ${order.shippingAddress.state} - ${order.shippingAddress.pincode}`,
    `Phone: +91 ${order.shippingAddress.phone}`,
    ...(order.shippingAddress.deliveryInstructions
      ? [`Rider Note: ${order.shippingAddress.deliveryInstructions}`]
      : []),
    '',
    'ITEMS:',
    ...order.items.map(
      (item, idx) =>
        `${idx + 1}. ${item.title}${item.variantLabel ? ` (${item.variantLabel})` : ''} x${item.quantity} = ₹${(
          item.price * item.quantity
        ).toLocaleString('en-IN')}`
    ),
    '',
    '----------------------------------------------------',
    `Total MRP:         ₹${order.totalMrp.toLocaleString('en-IN')}`,
    `Product Discount: -₹${order.productDiscount.toLocaleString('en-IN')}`,
    `Coupon Discount:  -₹${order.couponDiscount.toLocaleString('en-IN')}`,
    `Delivery Charge:   ${order.deliveryCharge === 0 ? 'FREE' : `₹${order.deliveryCharge}`}`,
    `FINAL PAID:        ₹${order.finalAmount.toLocaleString('en-IN')}`,
    '====================================================',
    'Thank you for shopping with NCE CART!',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `NCE_CART_Invoice_${order.id}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export const CheckoutView: React.FC<{
  appliedCoupon: string;
  setAppliedCoupon: (code: string) => void;
}> = ({ appliedCoupon, setAppliedCoupon }) => {
  const {
    user,
    userProfile,
    products,
    cartItems,
    addresses,
    updateCartQty,
    updateCartItemVariant,
    storefrontsLoaded,
    checkPincodeServiceability,
    isProductAvailableAtLocation,
    deliveryLocation,
    setDeliveryPincode,
    emptyActiveCart,
    lastCreatedOrder,
    setLastCreatedOrder,
    navigateTo,
    goBack,
    checkoutStep: step,
    setCheckoutStep: setStep,
    setShowAuthModal,
    setShowCompleteProfileModal,
    needsProfileCompletion,
    notify,
  } = useStore();

  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);

  const [addrForm, setAddrForm] = useState({
    fullName: userProfile?.displayName || user?.displayName || '',
    phone: userProfile?.phone || '',
    pincode: userProfile?.defaultPincode || deliveryLocation.pincode,
    street: '',
    landmark: '',
    city: userProfile?.defaultCity || deliveryLocation.city,
    state: deliveryLocation.state,
    addressType: 'Home' as AddressType,
    deliveryInstructions: userProfile?.deliveryInstructions || '',
  });

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [deliverySlot, setDeliverySlot] = useState<'express' | 'standard' | 'morning'>('express');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);
  const [razorpayConfigLoaded, setRazorpayConfigLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { enabled?: boolean } | null) => {
        if (!active) return;
        setRazorpayEnabled(Boolean(data?.enabled));
        setRazorpayConfigLoaded(true);
      })
      .catch(() => {
        if (active) setRazorpayConfigLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (addresses.length > 0 && !selectedAddressId) {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      setSelectedAddressId(def.id);
      setShowNewAddressForm(false);
    } else if (addresses.length === 0) {
      setShowNewAddressForm(true);
    }
  }, [addresses, selectedAddressId]);

  useEffect(() => {
    setAddrForm((prev) => ({
      ...prev,
      fullName: prev.fullName || userProfile?.displayName || user?.displayName || '',
      phone: prev.phone || userProfile?.phone || '',
      deliveryInstructions: prev.deliveryInstructions || userProfile?.deliveryInstructions || '',
    }));
  }, [user?.displayName, userProfile]);

  const pricing = useMemo(
    () => calculateCartPricing(cartItems, appliedCoupon),
    [cartItems, appliedCoupon]
  );

  const selectedAddress: Address | null = useMemo(
    () => addresses.find((a) => a.id === selectedAddressId) || null,
    [addresses, selectedAddressId]
  );

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const getAddressCheck = (pincode: string) => {
    const serviceInfo = checkPincodeServiceability(pincode);
    const unavailableItems = !storefrontsLoaded
      ? []
      : cartItems.filter((item) => {
          const prod = productMap.get(item.productId);
          return prod ? !isProductAvailableAtLocation(prod, pincode) : !serviceInfo.isServiceable;
        });
    const canOrder =
      !storefrontsLoaded || (serviceInfo.isServiceable && unavailableItems.length === 0);
    return { serviceInfo, unavailableItems, canOrder };
  };

  const selectedAddressCheck = useMemo(
    () => (selectedAddress ? getAddressCheck(selectedAddress.pincode) : null),
    [selectedAddress, checkPincodeServiceability, storefrontsLoaded, cartItems, productMap, isProductAvailableAtLocation]
  );

  const newAddressServiceInfo = useMemo(
    () => checkPincodeServiceability(addrForm.pincode),
    [checkPincodeServiceability, addrForm.pincode]
  );

  const handleDetectGps = async () => {
    setDetectingGps(true);
    try {
      const detected = await detectCurrentLocation();
      setAddrForm((p) => ({
        ...p,
        pincode: detected.pincode || p.pincode,
        city: detected.city || p.city,
        state: detected.state || p.state,
        street: detected.street || p.street,
        landmark: detected.landmark || p.landmark,
      }));
      if (detected.pincode) {
        setDeliveryPincode(detected.pincode, {
          city: detected.city,
          state: detected.state,
        });
      }
      notify(
        detected.pincode
          ? `Detected location: ${detected.city || detected.pincode}`
          : 'Location detected! Please verify your 6-digit pincode.',
        detected.pincode ? 'success' : 'info'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to detect GPS location.', 'error');
    } finally {
      setDetectingGps(false);
    }
  };

  const handleSaveNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    if (!/^[6-9][0-9]{9}$/.test(addrForm.phone.trim())) {
      notify('Enter a valid 10-digit Indian mobile number starting with 6–9', 'error');
      return;
    }
    if (!/^[1-9][0-9]{5}$/.test(addrForm.pincode.trim())) {
      notify('Enter a valid 6-digit Indian pincode', 'error');
      return;
    }
    if (addrForm.street.trim().length < 5) {
      notify('Please enter your complete house/street address', 'error');
      return;
    }

    const newId = sanitizeId(`addr_${Date.now()}`);
    await saveAddress(
      user.uid,
      {
        id: newId,
        fullName: addrForm.fullName.trim(),
        phone: addrForm.phone.trim(),
        pincode: addrForm.pincode.trim(),
        street: addrForm.street.trim(),
        landmark: addrForm.landmark.trim() || undefined,
        city: addrForm.city.trim(),
        state: addrForm.state.trim(),
        addressType: addrForm.addressType,
        deliveryInstructions: addrForm.deliveryInstructions.trim() || undefined,
        isDefault: addresses.length === 0,
      },
      true
    );
    setSelectedAddressId(newId);
    setShowNewAddressForm(false);
    const cleanNewPin = addrForm.pincode.trim();
    setDeliveryPincode(cleanNewPin, { city: addrForm.city.trim(), state: addrForm.state.trim() });
    const check = getAddressCheck(cleanNewPin);
    if (check.canOrder) {
      setStep(2);
      notify('Delivery address saved');
    } else {
      notify(
        'Address saved, but no service is available at this pincode yet. We will inform you when we will be available.',
        'error'
      );
    }
  };

  const handlePlaceOrder = async () => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    if (!selectedAddress) {
      notify('Please select or save a delivery address first', 'error');
      setStep(1);
      return;
    }
    if (cartItems.length === 0) {
      notify('Your cart is empty', 'error');
      return;
    }
    if (storefrontsLoaded && selectedAddressCheck && !selectedAddressCheck.canOrder) {
      notify('No service available here. We will inform you when we will be available.', 'error');
      setStep(1);
      return;
    }

    setPlacingOrder(true);
    try {
      const orderId = sanitizeId(`NCE_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`);
      const loc = lookupPincode(selectedAddress.pincode);
      const expressMins = loc?.estimatedMinutes || deliveryLocation.estimatedMinutes;
      const estDelivery =
        deliverySlot === 'express'
          ? formatExpressEta(expressMins)
          : deliverySlot === 'standard'
            ? 'Today, within 45–60 mins'
            : 'Tomorrow Morning, 7:00 AM – 9:00 AM';

      let verifiedRazorpayOrderId: string | undefined;
      let verifiedRazorpayPaymentId: string | undefined;

      if (paymentMethod !== 'COD') {
        if (!razorpayEnabled) {
          throw new Error(
            'Online payments need RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets. Please choose Cash on Delivery for now.'
          );
        }

        const scriptReady = await loadRazorpayCheckoutScript();
        const win = window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => RazorpayInstance };
        if (!scriptReady || !win.Razorpay) {
          throw new Error('Could not load Razorpay checkout SDK. Check your connection or use Cash on Delivery.');
        }

        const idToken = await user.getIdToken();
        const orderRes = await fetch('/api/payments/razorpay/order', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            items: cartItems.map((c) => ({
              productId: c.productId,
              price: c.price,
              mrp: c.mrp,
              quantity: c.quantity,
            })),
            couponCode: appliedCoupon || undefined,
          }),
        });

        const rzpData = (await orderRes.json()) as {
          razorpayOrderId?: string;
          amount?: number;
          currency?: string;
          keyId?: string;
          error?: string;
        };

        if (!orderRes.ok || !rzpData.razorpayOrderId || !rzpData.keyId) {
          throw new Error(rzpData.error || 'Could not initiate online payment.');
        }

        const paymentProof = await new Promise<RazorpayHandlerResponse>((resolve, reject) => {
          const instance = new win.Razorpay!({
            key: rzpData.keyId,
            amount: rzpData.amount,
            currency: rzpData.currency || 'INR',
            name: 'NCE CART',
            description: `Express Order ${orderId}`,
            order_id: rzpData.razorpayOrderId,
            prefill: {
              name: selectedAddress.fullName,
              email: user.email || '',
              contact: selectedAddress.phone,
            },
            theme: { color: '#FC8019' },
            modal: {
              ondismiss: () => reject(new Error('Payment cancelled before completion.')),
            },
            handler: (resp: RazorpayHandlerResponse) => resolve(resp),
          });
          instance.on('payment.failed', (fail) => {
            reject(new Error(fail?.error?.description || 'Payment failed. Please retry or use Cash on Delivery.'));
          });
          instance.open();
        });

        const verifyRes = await fetch('/api/payments/razorpay/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(paymentProof),
        });

        const verifyBody = (await verifyRes.json()) as {
          verified?: boolean;
          razorpayOrderId?: string;
          razorpayPaymentId?: string;
          error?: string;
        };

        if (!verifyRes.ok || !verifyBody.verified) {
          throw new Error(verifyBody.error || 'Payment signature verification failed.');
        }

        verifiedRazorpayOrderId = verifyBody.razorpayOrderId;
        verifiedRazorpayPaymentId = verifyBody.razorpayPaymentId;
      }

      const isPaidOnline = Boolean(verifiedRazorpayOrderId && verifiedRazorpayPaymentId);

      const orderPayload: Omit<Order, 'createdAt' | 'updatedAt'> = {
        id: orderId,
        userId: user.uid,
        userEmail: user.email || 'shopper@ncecart.in',
        items: cartItems.map((c) => ({
          productId: c.productId,
          title: c.title,
          brand: c.brand,
          image: c.image,
          ...(c.variantLabel ? { variantLabel: c.variantLabel } : {}),
          price: c.price,
          mrp: c.mrp,
          quantity: c.quantity,
        })),
        shippingAddress: {
          fullName: selectedAddress.fullName,
          phone: selectedAddress.phone,
          pincode: selectedAddress.pincode,
          street: selectedAddress.street,
          ...(selectedAddress.landmark ? { landmark: selectedAddress.landmark } : {}),
          city: selectedAddress.city,
          state: selectedAddress.state,
          addressType: selectedAddress.addressType,
          ...(selectedAddress.deliveryInstructions
            ? { deliveryInstructions: selectedAddress.deliveryInstructions }
            : {}),
        },
        paymentMethod: isPaidOnline ? paymentMethod : 'COD',
        paymentStatus: isPaidOnline ? 'Paid' : 'Pending',
        ...(verifiedRazorpayOrderId ? { razorpayOrderId: verifiedRazorpayOrderId } : {}),
        ...(verifiedRazorpayPaymentId ? { razorpayPaymentId: verifiedRazorpayPaymentId } : {}),
        ...(appliedCoupon ? { couponCode: appliedCoupon } : {}),
        totalMrp: pricing.totalMrp,
        productDiscount: pricing.productDiscount,
        couponDiscount: pricing.couponDiscount,
        deliveryCharge: pricing.deliveryCharge,
        finalAmount: pricing.finalAmount,
        status: 'Ordered',
        estimatedDelivery: estDelivery,
        statusHistory: [
          {
            status: 'Ordered',
            timestamp: new Date().toISOString(),
            note: isPaidOnline
              ? `Order placed & verified online via ${paymentMethod} (${verifiedRazorpayPaymentId})`
              : 'Order placed via Cash on Delivery',
          },
        ],
      };

      await createOrder(orderPayload);
      await emptyActiveCart();
      setAppliedCoupon('');
      setLastCreatedOrder(orderPayload as Order);
      setStep(4, { replace: true });
      notify(isPaidOnline ? 'Payment verified & order confirmed!' : 'Order placed successfully!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not complete checkout.', 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  // Step 4: Order Confirmation & Printable Invoice
  if (step === 4 && lastCreatedOrder) {
    return (
      <main className="max-w-4xl mx-auto px-4 lg:px-6 py-10 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Order Confirmed
                </p>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Thank you, {lastCreatedOrder.shippingAddress.fullName}
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Order <span className="font-mono font-semibold text-slate-900">{lastCreatedOrder.id}</span> · Estimated Delivery by{' '}
                  <strong>{lastCreatedOrder.estimatedDelivery}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 border border-slate-300 hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Invoice
              </button>
              <button
                type="button"
                onClick={() => downloadInvoiceText(lastCreatedOrder)}
                className="px-3.5 py-2 bg-[#FC8019] hover:bg-[#E86F0C] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Invoice
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
            <div className="bg-slate-50 rounded-xl p-4 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Delivery Address
              </p>
              <p className="font-bold text-slate-900">
                {lastCreatedOrder.shippingAddress.fullName} ({lastCreatedOrder.shippingAddress.addressType})
              </p>
              <p className="text-slate-700">
                {lastCreatedOrder.shippingAddress.street}
                {lastCreatedOrder.shippingAddress.landmark
                  ? ` (Near ${lastCreatedOrder.shippingAddress.landmark})`
                  : ''}
              </p>
              <p className="text-slate-700">
                {lastCreatedOrder.shippingAddress.city}, {lastCreatedOrder.shippingAddress.state} —{' '}
                <span className="font-mono">{lastCreatedOrder.shippingAddress.pincode}</span>
              </p>
              <p className="text-slate-600 font-mono text-xs pt-1">
                Phone: +91 {lastCreatedOrder.shippingAddress.phone}
              </p>
              {lastCreatedOrder.shippingAddress.deliveryInstructions && (
                <p className="text-slate-500 text-xs">
                  Rider Note: {lastCreatedOrder.shippingAddress.deliveryInstructions}
                </p>
              )}
            </div>

            <div className="bg-slate-50 rounded-xl p-4 space-y-1.5 tabular-nums">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Payment Summary
              </p>
              <div className="flex justify-between text-slate-700">
                <span>Method</span>
                <span className="font-semibold">
                  {lastCreatedOrder.paymentMethod} ({lastCreatedOrder.paymentStatus})
                </span>
              </div>
              {lastCreatedOrder.razorpayOrderId && (
                <div className="flex justify-between text-slate-700 gap-2">
                  <span>Razorpay Order / Link ID</span>
                  <span className="font-mono text-xs text-slate-900 break-all">
                    {lastCreatedOrder.razorpayOrderId}
                  </span>
                </div>
              )}
              {lastCreatedOrder.razorpayPaymentId && (
                <div className="flex justify-between text-slate-700 gap-2">
                  <span>Razorpay Payment ID</span>
                  <span className="font-mono text-xs text-slate-900 break-all">
                    {lastCreatedOrder.razorpayPaymentId}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-700">
                <span>Total MRP</span>
                <span>{formatINR(lastCreatedOrder.totalMrp)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Total Savings</span>
                <span>
                  - {formatINR(lastCreatedOrder.productDiscount + lastCreatedOrder.couponDiscount)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-1.5">
                <span>Amount Payable</span>
                <span>{formatINR(lastCreatedOrder.finalAmount)}</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Ordered Items
            </h2>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {lastCreatedOrder.items.map((item, idx) => (
                <div key={idx} className="p-4 flex items-center gap-4">
                  <div className="w-16 h-14 rounded-lg bg-[#F1F5F9] overflow-hidden shrink-0">
                    <ProductImage
                      src={item.image}
                      alt={item.title}
                      title={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{item.title}</p>
                    <p className="text-xs text-slate-500">
                      {item.brand}
                      {item.variantLabel ? ` · ${item.variantLabel}` : ''} · Qty: {item.quantity}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                    {formatINR(item.price * item.quantity)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 pt-2 no-print">
            <button
              type="button"
              onClick={() => navigateTo('orders')}
              className="px-5 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Track Order in My Orders
            </button>
            <button
              type="button"
              onClick={() => {
                setLastCreatedOrder(null);
                navigateTo('home');
              }}
              className="px-5 py-2.5 border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-lg cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (cartItems.length === 0) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-14 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">No items to checkout</h1>
        <p className="text-sm text-slate-500 mt-2 mb-6">Add products to your cart before proceeding to checkout.</p>
        <button
          type="button"
          onClick={() => navigateTo('catalog', { category: 'All', query: '' })}
          className="px-6 py-2.5 bg-[#FC8019] text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Shop Marketplace
        </button>
      </main>
    );
  }

  return (
    <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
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
              Secure Checkout
            </h1>
            <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1">
              <Lock className="w-3.5 h-3.5 text-emerald-700" />
              256-bit encrypted checkout · All prices in INR (₹)
            </p>
          </div>
        </div>

        {/* Stepper Indicator */}
        <ol className="flex items-center gap-2 sm:gap-4 text-xs font-semibold">
          {[
            { num: 1, label: 'Address' },
            { num: 2, label: 'Order Summary' },
            { num: 3, label: 'Payment' },
          ].map((s) => (
            <li key={s.num} className="flex items-center gap-2">
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono ${
                  step > s.num
                    ? 'bg-emerald-600 text-white'
                    : step === s.num
                      ? 'bg-[#FC8019] text-white'
                      : 'bg-slate-200 text-slate-600'
                }`}
              >
                {step > s.num ? <Check className="w-3.5 h-3.5" /> : s.num}
              </span>
              <span className={step === s.num ? 'text-slate-900' : 'text-slate-500'}>{s.label}</span>
            </li>
          ))}
        </ol>
      </div>

      {!user ? (
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-slate-800">
            <strong>Sign in with Google to place order:</strong> Sign in with Google so your mobile number, saved addresses, invoice, and live tracking persist to your account.
          </div>
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="px-4 py-2 bg-[#FC8019] text-white text-xs font-semibold rounded-lg shrink-0 cursor-pointer"
          >
            Sign in with Google
          </button>
        </div>
      ) : needsProfileCompletion ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-amber-950">
            <strong>Finish your delivery profile:</strong> Add your primary mobile number and delivery address for faster rider coordination.
          </div>
          <button
            type="button"
            onClick={() => setShowCompleteProfileModal(true)}
            className="px-4 py-2 bg-[#FC8019] text-white text-xs font-semibold rounded-lg shrink-0 cursor-pointer"
          >
            Complete Profile Now
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Steps */}
        <div className="lg:col-span-8 space-y-5">
          {/* STEP 1: DELIVERY ADDRESS */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#FC8019]" />
                1. Delivery Address
              </h2>
              {step > 1 && selectedAddress && (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs font-semibold text-[#FC8019] hover:underline cursor-pointer"
                >
                  Change
                </button>
              )}
            </div>

            {step === 1 ? (
              <div className="p-6 space-y-5">
                {addresses.length > 0 && !showNewAddressForm && (
                  <div className="space-y-3">
                    {addresses.map((addr) => {
                      const check = getAddressCheck(addr.pincode);
                      return (
                        <label
                          key={addr.id}
                          className={`block border rounded-xl p-4 cursor-pointer transition-colors ${
                            selectedAddressId === addr.id
                              ? 'border-[#FC8019] bg-orange-50/50'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <input
                              type="radio"
                              name="selected-address"
                              checked={selectedAddressId === addr.id}
                              onChange={() => {
                                setSelectedAddressId(addr.id);
                                setDeliveryPincode(addr.pincode, { city: addr.city, state: addr.state });
                              }}
                              className="mt-1 accent-[#FC8019]"
                            />
                            <div className="flex-1 text-sm">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <p className="font-bold text-slate-900">
                                  {addr.fullName} ·{' '}
                                  <span className="text-xs font-semibold text-[#FC8019]">{addr.addressType}</span>
                                </p>
                                {storefrontsLoaded && (
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                      check.canOrder
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                                    }`}
                                  >
                                    {check.canOrder ? 'Service Available' : 'No Service'}
                                  </span>
                                )}
                              </div>
                              <p className="text-slate-600 mt-0.5">
                                {addr.street}
                                {addr.landmark ? ` (Near ${addr.landmark})` : ''}, {addr.city}, {addr.state} —{' '}
                                <span className="font-mono">{addr.pincode}</span>
                              </p>
                              <p className="text-xs text-slate-500 font-mono mt-1">Mobile: +91 {addr.phone}</p>
                              {addr.deliveryInstructions && (
                                <p className="text-xs text-slate-500 mt-0.5">Note: {addr.deliveryInstructions}</p>
                              )}
                            </div>
                          </div>
                        </label>
                      );
                    })}

                    {storefrontsLoaded && selectedAddress && selectedAddressCheck && !selectedAddressCheck.canOrder && (
                      <ServiceWaitlistCard
                        pincode={selectedAddress.pincode}
                        city={selectedAddress.city}
                        closedShopNames={selectedAddressCheck.serviceInfo.closedStorefronts.map((s) => s.shopName)}
                        compact
                      />
                    )}

                    <div className="flex items-center justify-between pt-2 flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => setShowNewAddressForm(true)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FC8019] hover:underline cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        Add a New Address
                      </button>

                      <button
                        type="button"
                        disabled={!selectedAddress || (storefrontsLoaded && Boolean(selectedAddressCheck && !selectedAddressCheck.canOrder))}
                        onClick={() => setStep(2)}
                        className="px-6 py-2.5 bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold rounded-lg cursor-pointer disabled:cursor-not-allowed"
                      >
                        {storefrontsLoaded && selectedAddressCheck && !selectedAddressCheck.canOrder
                          ? `No Service at ${selectedAddress?.pincode}`
                          : 'Deliver Here'}
                      </button>
                    </div>
                  </div>
                )}

                {showNewAddressForm && (
                  <form onSubmit={handleSaveNewAddress} className="space-y-4">
                    <button
                      type="button"
                      disabled={detectingGps}
                      onClick={handleDetectGps}
                      className="w-full h-10 px-4 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FC8019] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {detectingGps ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Detecting GPS Location...
                        </>
                      ) : (
                        <>
                          <LocateFixed className="w-4 h-4" />
                          Detect Current Location (GPS)
                        </>
                      )}
                    </button>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={addrForm.fullName}
                          onChange={(e) => setAddrForm((p) => ({ ...p, fullName: e.target.value }))}
                          className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          10-Digit Mobile Number
                        </label>
                        <input
                          type="tel"
                          required
                          maxLength={10}
                          value={addrForm.phone}
                          onChange={(e) =>
                            setAddrForm((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))
                          }
                          placeholder="9876543210"
                          className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Pincode</label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={addrForm.pincode}
                          onChange={(e) => {
                            const pin = e.target.value.replace(/\D/g, '');
                            const found = lookupPincode(pin);
                            setAddrForm((p) => ({
                              ...p,
                              pincode: pin,
                              city: found ? found.city : p.city,
                              state: found ? found.state : p.state,
                            }));
                          }}
                          className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Address Type</label>
                        <div className="flex gap-2">
                          {(['Home', 'Work', 'Other'] as const).map((type) => (
                            <button
                              key={type}
                              type="button"
                              onClick={() => setAddrForm((p) => ({ ...p, addressType: type }))}
                              className={`flex-1 h-10 rounded-lg border text-xs font-semibold cursor-pointer ${
                                addrForm.addressType === type
                                  ? 'border-[#FC8019] bg-orange-50 text-[#FC8019]'
                                  : 'border-slate-300 text-slate-600'
                              }`}
                            >
                              {type}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Flat / House No., Building, Street, Locality
                      </label>
                      <input
                        type="text"
                        required
                        minLength={5}
                        value={addrForm.street}
                        onChange={(e) => setAddrForm((p) => ({ ...p, street: e.target.value }))}
                        placeholder="42, 2nd Cross, Indiranagar"
                        className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nearby Landmark (Optional)
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={addrForm.landmark}
                          onChange={(e) => setAddrForm((p) => ({ ...p, landmark: e.target.value }))}
                          placeholder="Near Metro Pillar 42"
                          className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Rider Instructions (Optional)
                        </label>
                        <input
                          type="text"
                          maxLength={200}
                          value={addrForm.deliveryInstructions}
                          onChange={(e) =>
                            setAddrForm((p) => ({ ...p, deliveryInstructions: e.target.value }))
                          }
                          placeholder="Call on arrival / Leave at gate"
                          className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={addrForm.city}
                          onChange={(e) => setAddrForm((p) => ({ ...p, city: e.target.value }))}
                          className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={addrForm.state}
                          onChange={(e) => setAddrForm((p) => ({ ...p, state: e.target.value }))}
                          className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                        />
                      </div>
                    </div>

                    {storefrontsLoaded && newAddressServiceInfo.isValid && newAddressServiceInfo.isServiceable && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
                        ✓ Service available in {addrForm.city || newAddressServiceInfo.city} ({newAddressServiceInfo.pincode}) ·{' '}
                        {newAddressServiceInfo.availableStorefronts.length} open restaurant
                        {newAddressServiceInfo.availableStorefronts.length === 1 ? '' : 's'}
                      </div>
                    )}

                    {storefrontsLoaded && newAddressServiceInfo.isValid && !newAddressServiceInfo.isServiceable && (
                      <ServiceWaitlistCard
                        pincode={newAddressServiceInfo.pincode}
                        city={addrForm.city || newAddressServiceInfo.city}
                        closedShopNames={newAddressServiceInfo.closedStorefronts.map((s) => s.shopName)}
                        compact
                      />
                    )}

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="submit"
                        className="px-6 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-semibold rounded-lg cursor-pointer"
                      >
                        Save & Deliver Here
                      </button>
                      {addresses.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowNewAddressForm(false)}
                          className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>
            ) : selectedAddress ? (
              <div className="px-6 py-4 text-sm text-slate-700">
                <strong>{selectedAddress.fullName}</strong> · {selectedAddress.street}, {selectedAddress.city} —{' '}
                <span className="font-mono">{selectedAddress.pincode}</span>
              </div>
            ) : null}
          </section>

          {/* STEP 2: ORDER SUMMARY */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                2. Order Summary ({cartItems.reduce((s, i) => s + i.quantity, 0)} items)
              </h2>
              {step > 2 && (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-xs font-semibold text-[#FC8019] hover:underline cursor-pointer"
                >
                  Review
                </button>
              )}
            </div>

            {step === 2 && (
              <div className="p-6 space-y-4">
                <div className="divide-y divide-slate-100">
                  {cartItems.map((item) => {
                    const prod = productMap.get(item.productId);
                    const multiVariants =
                      prod?.variants && prod.variants.length > 1 ? prod.variants : null;
                    return (
                      <div key={item.id} className="py-3.5 flex items-start gap-3 sm:gap-4">
                        <div className="w-16 h-14 rounded-lg bg-[#F1F5F9] overflow-hidden shrink-0">
                          <ProductImage
                            src={item.image}
                            alt={item.title}
                            title={item.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0 space-y-2">
                          <div>
                            <p className="text-sm font-semibold text-slate-900 line-clamp-1">{item.title}</p>
                            <p className="text-xs text-slate-500">
                              {item.brand}
                              {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                            </p>
                          </div>

                          {multiVariants && prod && (
                            <div
                              className="flex items-center gap-1.5 flex-wrap"
                              role="group"
                              aria-label={`Select portion for ${item.title}`}
                            >
                              {multiVariants.map((v) => {
                                const vLabel = [v.colorName, v.optionLabel].filter(Boolean).join(' · ');
                                const vPrice = Math.max(1, prod.price + (v.priceDelta || 0));
                                const isSelected =
                                  item.variantLabel === vLabel ||
                                  (!item.variantLabel && multiVariants[0].id === v.id);
                                return (
                                  <button
                                    key={v.id}
                                    type="button"
                                    disabled={v.stock <= 0}
                                    onClick={() => void updateCartItemVariant(item.id, prod, v)}
                                    className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums disabled:opacity-40 ${
                                      isSelected
                                        ? 'border-[#FC8019] bg-orange-50 text-[#FC8019] ring-1 ring-[#FC8019]'
                                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                                    }`}
                                  >
                                    {v.optionLabel} · {formatINR(vPrice)}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <div className="inline-flex items-center border border-slate-200 rounded-lg bg-white h-7">
                            <button
                              type="button"
                              disabled={item.quantity <= 1}
                              onClick={() => void updateCartQty(item.id, item.quantity - 1)}
                              aria-label={`Decrease quantity of ${item.title}`}
                              className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-7 text-center text-xs font-mono font-bold tabular-nums text-slate-900">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={item.quantity >= 10}
                              onClick={() => void updateCartQty(item.id, item.quantity + 1)}
                              aria-label={`Increase quantity of ${item.title}`}
                              className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <p className="text-sm font-bold text-slate-900">
                            {formatINR(item.price * item.quantity)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatINR(item.price)} × {item.quantity}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Delivery Slot Selector */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Choose Delivery Slot
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          id: 'express',
                          title: 'Express Hot & Chilled',
                          sub: formatExpressEta(
                            lookupPincode(selectedAddress?.pincode || deliveryLocation.pincode)?.estimatedMinutes ||
                              deliveryLocation.estimatedMinutes
                          ),
                        },
                        {
                          id: 'standard',
                          title: 'Standard Slot',
                          sub: 'Today, 45–60 mins',
                        },
                        {
                          id: 'morning',
                          title: 'Morning Fresh',
                          sub: 'Tomorrow, 7:00 – 9:00 AM',
                        },
                      ] as const
                    ).map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setDeliverySlot(slot.id)}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          deliverySlot === slot.id
                            ? 'border-[#FC8019] bg-white ring-1 ring-[#FC8019]'
                            : 'border-slate-200 bg-white/70 hover:border-slate-300'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900">{slot.title}</p>
                        <p className="text-[11px] text-slate-600 mt-0.5">{slot.sub}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={goBack}
                      className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                    <p className="text-xs text-slate-600">
                      Delivery ETA:{' '}
                      <strong>
                        {deliverySlot === 'express'
                          ? formatExpressEta(
                              lookupPincode(selectedAddress?.pincode || deliveryLocation.pincode)?.estimatedMinutes ||
                                deliveryLocation.estimatedMinutes
                            )
                          : deliverySlot === 'standard'
                            ? 'Today, within 45–60 mins'
                            : 'Tomorrow Morning, 7:00 AM – 9:00 AM'}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={storefrontsLoaded && Boolean(selectedAddressCheck && !selectedAddressCheck.canOrder)}
                    onClick={() => setStep(3)}
                    className="px-6 py-2.5 bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold rounded-lg cursor-pointer disabled:cursor-not-allowed"
                  >
                    {storefrontsLoaded && selectedAddressCheck && !selectedAddressCheck.canOrder
                      ? 'No Service at Selected Pincode'
                      : 'Continue to Payment'}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* STEP 3: PAYMENT SELECTION */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#FC8019]" />
                3. Payment Options
              </h2>
            </div>

            {step === 3 && (
              <div className="p-6 space-y-4">
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('COD')}
                    className={`w-full p-4 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      paymentMethod === 'COD'
                        ? 'border-[#FC8019] bg-orange-50/70 ring-1 ring-[#FC8019]'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-white border border-orange-200 flex items-center justify-center text-[#FC8019] shrink-0">
                        <Wallet className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">Cash on Delivery</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Pay via cash or UPI at your doorstep upon delivery to{' '}
                          <strong>{selectedAddress?.pincode || deliveryLocation.pincode}</strong>.
                        </p>
                      </div>
                    </div>
                    {paymentMethod === 'COD' && <Check className="w-4 h-4 text-[#FC8019] shrink-0" />}
                  </button>

                  {(
                    [
                      {
                        id: 'UPI' as PaymentMethod,
                        label: 'UPI Instant Pay (GPay, PhonePe, Paytm)',
                        sub: 'Verified online checkout via Razorpay UPI intent & QR',
                        icon: Smartphone,
                      },
                      {
                        id: 'Card' as PaymentMethod,
                        label: 'Credit / Debit Card',
                        sub: 'Visa, Mastercard, RuPay with server-verified signature',
                        icon: CreditCard,
                      },
                      {
                        id: 'NetBanking' as PaymentMethod,
                        label: 'NetBanking',
                        sub: 'All major Indian banks via Razorpay',
                        icon: ShieldCheck,
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const selected = paymentMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!razorpayEnabled}
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`w-full p-4 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                          !razorpayEnabled
                            ? 'border-slate-200 bg-slate-50 opacity-65 cursor-not-allowed'
                            : selected
                              ? 'border-[#FC8019] bg-orange-50/70 ring-1 ring-[#FC8019] cursor-pointer'
                              : 'border-slate-200 hover:border-slate-300 bg-white cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-bold text-slate-900">{opt.label}</p>
                              {!razorpayEnabled && razorpayConfigLoaded && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                                  Needs Razorpay Keys
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5">{opt.sub}</p>
                          </div>
                        </div>
                        {selected && razorpayEnabled && (
                          <Check className="w-4 h-4 text-[#FC8019] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {!razorpayEnabled && razorpayConfigLoaded && (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                    To activate live UPI, Card & NetBanking checkout, add{' '}
                    <code className="font-mono text-slate-700">RAZORPAY_KEY_ID</code> and{' '}
                    <code className="font-mono text-slate-700">RAZORPAY_KEY_SECRET</code> in your AI Studio Secrets panel. Cash on Delivery is active now.
                  </p>
                )}

                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={goBack}
                    className="h-12 px-4 border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-sm rounded-xl inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={placingOrder || (storefrontsLoaded && Boolean(selectedAddressCheck && !selectedAddressCheck.canOrder))}
                    onClick={handlePlaceOrder}
                    className="flex-1 h-12 bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white font-bold text-sm rounded-xl transition-colors cursor-pointer inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed"
                  >
                    {placingOrder ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {paymentMethod === 'COD' ? 'Confirming Order...' : 'Processing Payment...'}
                      </>
                    ) : storefrontsLoaded && selectedAddressCheck && !selectedAddressCheck.canOrder ? (
                      `No Service at ${selectedAddress?.pincode || deliveryLocation.pincode}`
                    ) : paymentMethod === 'COD' ? (
                      `Confirm Cash on Delivery · ${formatINR(pricing.finalAmount)}`
                    ) : (
                      `Pay ${formatINR(pricing.finalAmount)} via ${paymentMethod}`
                    )}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right: Persistent Price Summary & Quick Portion Selector */}
        <aside className="lg:col-span-4 lg:sticky lg:top-28 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 border-b border-slate-100 pb-3">
            Order Totals
          </h2>

          <div className="space-y-3 border-b border-slate-100 pb-3 max-h-80 overflow-y-auto pr-1">
            {cartItems.map((item) => {
              const prod = productMap.get(item.productId);
              const multiVariants =
                prod?.variants && prod.variants.length > 1 ? prod.variants : null;
              return (
                <div key={item.id} className="space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 line-clamp-1">{item.title}</p>
                      <p className="text-slate-500">
                        Qty {item.quantity}
                        {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                      </p>
                    </div>
                    <span className="font-bold text-slate-900 tabular-nums shrink-0">
                      {formatINR(item.price * item.quantity)}
                    </span>
                  </div>
                  {multiVariants && prod && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {multiVariants.map((v) => {
                        const vLabel = [v.colorName, v.optionLabel].filter(Boolean).join(' · ');
                        const vPrice = Math.max(1, prod.price + (v.priceDelta || 0));
                        const isSelected =
                          item.variantLabel === vLabel ||
                          (!item.variantLabel && multiVariants[0].id === v.id);
                        return (
                          <button
                            key={v.id}
                            type="button"
                            disabled={v.stock <= 0}
                            onClick={() => void updateCartItemVariant(item.id, prod, v)}
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums disabled:opacity-40 ${
                              isSelected
                                ? 'border-[#FC8019] bg-orange-50 text-[#FC8019]'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            {v.optionLabel.replace(' Plate', '')} · {formatINR(vPrice)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <dl className="space-y-3 text-sm tabular-nums">
            <div className="flex justify-between text-slate-600">
              <dt>Items ({cartItems.reduce((s, i) => s + i.quantity, 0)})</dt>
              <dd>{formatINR(pricing.totalMrp)}</dd>
            </div>
            <div className="flex justify-between text-emerald-700">
              <dt>Product Discount</dt>
              <dd>- {formatINR(pricing.productDiscount)}</dd>
            </div>
            {pricing.couponDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Coupon ({appliedCoupon})</dt>
                <dd>- {formatINR(pricing.couponDiscount)}</dd>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <dt>Delivery</dt>
              <dd className={pricing.deliveryCharge === 0 ? 'text-emerald-700 font-semibold' : ''}>
                {pricing.deliveryCharge === 0 ? 'FREE' : formatINR(pricing.deliveryCharge)}
              </dd>
            </div>
            <div className="border-t border-slate-200 pt-3 flex justify-between text-base font-bold text-slate-900">
              <dt>Total Payable</dt>
              <dd>{formatINR(pricing.finalAmount)}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </main>
  );
};
