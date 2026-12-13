import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bike,
  Check,
  CheckCircle2,
  ChefHat,
  MapPin,
  MessageSquareWarning,
  PackageCheck,
  Pause,
  Play,
  RotateCcw,
  ShoppingBag,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { APP_SUPPORT_EMAIL, type Order, type OrderStatus } from '../types';
import { formatTimestampWithTime } from '../utils/format';
import { LiveDeliveryMap } from './LiveDeliveryMap';

interface DeliveryStageMeta {
  status: OrderStatus;
  label: string;
  description: string;
  etaText: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DELIVERY_STAGES: DeliveryStageMeta[] = [
  {
    status: 'Ordered',
    label: 'Order Placed',
    description: 'Order received and sent to kitchen partner',
    etaText: '20–25 mins',
    icon: ShoppingBag,
  },
  {
    status: 'Packed',
    label: 'Preparing',
    description: 'Chef is freshly preparing and sealing your order',
    etaText: '15–18 mins',
    icon: ChefHat,
  },
  {
    status: 'Shipped',
    label: 'Picked Up',
    description: 'Handed over to delivery partner for dispatch',
    etaText: '10–12 mins',
    icon: PackageCheck,
  },
  {
    status: 'Out for Delivery',
    label: 'Out for Delivery',
    description: 'Delivery partner is on the way to your doorstep',
    etaText: '4–6 mins',
    icon: Bike,
  },
  {
    status: 'Delivered',
    label: 'Delivered',
    description: 'Order delivered fresh to your doorstep',
    etaText: 'Arrived',
    icon: CheckCircle2,
  },
];

interface DeliveryProgressBarProps {
  order: Order;
}

export const DeliveryProgressBar: React.FC<DeliveryProgressBarProps> = ({ order }) => {
  const actualIdx = useMemo(() => {
    const found = DELIVERY_STAGES.findIndex((s) => s.status === order.status);
    return found >= 0 ? found : 0;
  }, [order.status]);

  const [simulatedIdx, setSimulatedIdx] = useState<number | null>(null);
  const [isAutoSimulating, setIsAutoSimulating] = useState(false);
  const [showMap, setShowMap] = useState(() => order.status !== 'Delivered');

  // Clear local simulation override when live Firestore status reaches or surpasses it
  useEffect(() => {
    if (simulatedIdx !== null && actualIdx >= simulatedIdx && !isAutoSimulating) {
      setSimulatedIdx(null);
    }
  }, [actualIdx, simulatedIdx, isAutoSimulating]);

  // Step-by-step live delivery simulation timer
  useEffect(() => {
    if (!isAutoSimulating) return;

    const timer = window.setInterval(() => {
      setSimulatedIdx((prev) => {
        const current = prev ?? actualIdx;
        if (current >= DELIVERY_STAGES.length - 1) {
          setIsAutoSimulating(false);
          return DELIVERY_STAGES.length - 1;
        }
        const next = current + 1;
        if (next >= DELIVERY_STAGES.length - 1) {
          setIsAutoSimulating(false);
        }
        return next;
      });
    }, 2000);

    return () => window.clearInterval(timer);
  }, [isAutoSimulating, actualIdx]);

  if (order.status === 'Cancelled') {
    const latestCancelStep = [...(order.statusHistory || [])]
      .reverse()
      .find((s) => s.status === 'Cancelled');
    const adminNote = order.cancellationNote?.trim();
    const cancelReason = adminNote || latestCancelStep?.note?.trim();
    const cancelledAt = latestCancelStep?.timestamp || order.updatedAt;
    const isPartnerNote = Boolean(adminNote);

    const refundMessage =
      order.paymentStatus === 'Refunded'
        ? 'Refund has been initiated/marked as refunded.'
        : order.paymentStatus === 'Paid'
          ? 'Prepaid amounts are refunded within 3–5 business days.'
          : 'No online payment was charged for this Cash on Delivery order.';

    return (
      <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-rose-800">
            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Order Cancelled</span>
          </div>
          {Boolean(cancelledAt) && (
            <span className="text-[11px] font-medium text-rose-700/90">
              {formatTimestampWithTime(cancelledAt)}
            </span>
          )}
        </div>

        {cancelReason ? (
          <div className="bg-white border border-rose-200/80 rounded-lg px-3.5 py-2.5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 inline-flex items-center gap-1.5">
              <MessageSquareWarning className="w-3.5 h-3.5 shrink-0" />
              {isPartnerNote ? 'Note / Issue from NCE CART Partner' : 'Cancellation Reason'}
            </p>
            <p className="text-xs font-medium text-zinc-800 leading-relaxed break-words">
              {cancelReason}
            </p>
          </div>
        ) : (
          <p className="text-xs font-medium text-zinc-700">
            This order was cancelled prior to kitchen/store dispatch.
          </p>
        )}

        <p className="text-[11px] font-medium text-rose-800/90 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
          <span>{refundMessage}</span>
        </p>
      </div>
    );
  }

  if (order.status === 'Return Requested') {
    return (
      <div className="text-xs font-medium text-zinc-700 bg-[#F8F8F8] rounded-xl px-4 py-3">
        Freshness replacement or refund has been requested. Our support team (
        <a
          href={`mailto:${APP_SUPPORT_EMAIL}`}
          className="text-[#FC8019] font-semibold hover:underline"
        >
          {APP_SUPPORT_EMAIL}
        </a>
        ) will resolve this shortly.
      </div>
    );
  }

  const activeIdx = simulatedIdx ?? actualIdx;
  const activeStage = DELIVERY_STAGES[activeIdx];
  const isDelivered = activeIdx === DELIVERY_STAGES.length - 1;
  const isSimulated = simulatedIdx !== null && simulatedIdx !== actualIdx;
  const progressRatio = activeIdx / (DELIVERY_STAGES.length - 1);
  const progressPercent = Math.round(progressRatio * 100);
  const ActiveIcon = activeStage.icon;

  const handleToggleAutoSimulate = () => {
    setShowMap(true);
    if (isAutoSimulating) {
      setIsAutoSimulating(false);
      return;
    }
    // Restart from Ordered if already at Delivered so simulation can replay cleanly
    if (activeIdx >= DELIVERY_STAGES.length - 1) {
      setSimulatedIdx(0);
    } else if (simulatedIdx === null) {
      setSimulatedIdx(actualIdx);
    }
    setIsAutoSimulating(true);
  };

  const handleNextStage = () => {
    setShowMap(true);
    setIsAutoSimulating(false);
    setSimulatedIdx((prev) => {
      const current = prev ?? actualIdx;
      return Math.min(DELIVERY_STAGES.length - 1, current + 1);
    });
  };

  const handleResetSimulation = () => {
    setIsAutoSimulating(false);
    setSimulatedIdx(null);
  };

  return (
    <div className="space-y-4">
      {/* Stage Summary & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              isDelivered ? 'bg-emerald-50 text-[#15803D]' : 'bg-orange-50 text-[#FC8019]'
            }`}
          >
            <ActiveIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap text-sm">
              <span className="font-display font-bold text-zinc-900">{activeStage.label}</span>
              <span aria-hidden="true" className="text-zinc-300">
                ·
              </span>
              <span className="font-mono text-xs font-semibold text-zinc-600 tabular-nums">
                {progressPercent}%
              </span>
              <span aria-hidden="true" className="text-zinc-300">
                ·
              </span>
              <span className="text-xs text-zinc-500">
                {isSimulated ? 'Simulated preview' : `ETA: ${activeIdx === actualIdx ? order.estimatedDelivery : activeStage.etaText}`}
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">{activeStage.description}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleToggleAutoSimulate}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isAutoSimulating
                ? 'bg-zinc-900 text-white hover:bg-zinc-800'
                : 'bg-[#FC8019] text-white hover:bg-[#E86F0C]'
            }`}
          >
            {isAutoSimulating ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                Pause Simulation
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                {activeIdx >= DELIVERY_STAGES.length - 1 ? 'Replay Delivery' : 'Simulate Delivery'}
              </>
            )}
          </button>

          {!isDelivered && (
            <button
              type="button"
              onClick={handleNextStage}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Next Step
            </button>
          )}

          {(isSimulated || isAutoSimulating) && (
            <button
              type="button"
              onClick={handleResetSimulation}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowMap((prev) => !prev)}
            aria-expanded={showMap}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              showMap
                ? 'border-orange-200 bg-orange-50 text-[#FC8019]'
                : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            {showMap ? 'Hide Map' : 'Live Map'}
          </button>
        </div>
      </div>

      {/* Continuous Visual Progress Track */}
      <div className="space-y-3">
        <div
          role="progressbar"
          aria-label="Order delivery progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          aria-valuetext={`${activeStage.label} (${progressPercent}%)`}
          className="relative h-2 w-full bg-zinc-100 rounded-full overflow-hidden"
        >
          <div
            style={{ transform: `scaleX(${Math.max(0.06, progressRatio)})` }}
            className={`h-full w-full origin-left rounded-full transition-transform duration-500 ease-out motion-reduce:transition-none ${
              isDelivered ? 'bg-[#15803D]' : 'bg-[#FC8019]'
            }`}
          />
        </div>

        {/* Interactive Step Milestones */}
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {DELIVERY_STAGES.map((stage, idx) => {
            const completed = idx < activeIdx || (idx === activeIdx && isDelivered);
            const current = idx === activeIdx && !isDelivered;
            const StageIcon = stage.icon;

            return (
              <button
                key={stage.status}
                type="button"
                onClick={() => {
                  setShowMap(true);
                  setIsAutoSimulating(false);
                  setSimulatedIdx(idx);
                }}
                aria-current={idx === activeIdx ? 'step' : undefined}
                className="group flex flex-col items-center text-center gap-1.5 py-1 rounded-xl hover:bg-zinc-50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FC8019]"
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                    completed
                      ? 'bg-[#15803D] text-white'
                      : current
                        ? 'bg-[#FC8019] text-white ring-4 ring-orange-100'
                        : 'bg-zinc-100 text-zinc-400 group-hover:bg-zinc-200 group-hover:text-zinc-600'
                  }`}
                >
                  {completed ? <Check className="w-3.5 h-3.5" /> : <StageIcon className="w-3.5 h-3.5" />}
                </div>
                <span
                  className={`text-[11px] leading-tight px-0.5 ${
                    completed || current ? 'font-bold text-zinc-900' : 'font-medium text-zinc-400'
                  }`}
                >
                  {stage.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {showMap && (
        <LiveDeliveryMap
          order={order}
          activeStageIndex={activeIdx}
          isSimulated={isSimulated}
        />
      )}
    </div>
  );
};
