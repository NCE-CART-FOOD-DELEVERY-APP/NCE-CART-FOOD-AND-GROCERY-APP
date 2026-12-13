import React, { useState } from 'react';
import { CheckCircle2, MessageSquare, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { submitOrderFeedback } from '../services/marketplaceService';
import type { Order } from '../types';
import { formatTimestampWithTime } from '../utils/format';

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

interface StarSelectorProps {
  label: string;
  value: number;
  onChange: (val: number) => void;
  disabled?: boolean;
}

const StarSelector: React.FC<StarSelectorProps> = ({ label, value, onChange, disabled }) => {
  const [hovered, setHovered] = useState(0);
  const displayValue = hovered || value;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-zinc-800">{label}</span>
        <span className="text-zinc-500 font-medium tabular-nums">
          {displayValue > 0 ? `${displayValue}/5 · ${RATING_LABELS[displayValue]}` : 'Tap to rate'}
        </span>
      </div>
      <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= displayValue;
          return (
            <button
              key={star}
              type="button"
              disabled={disabled}
              role="radio"
              aria-checked={value === star}
              aria-label={`${label}: ${star} ${star === 1 ? 'star' : 'stars'}`}
              onMouseEnter={() => setHovered(star)}
              onMouseLeave={() => setHovered(0)}
              onClick={() => onChange(star)}
              className="p-1.5 rounded-lg hover:bg-orange-50 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#FC8019]"
            >
              <Star
                className={`w-5 h-5 transition-colors ${
                  filled ? 'fill-[#FC8019] text-[#FC8019]' : 'text-zinc-300'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface OrderFeedbackPanelProps {
  order: Order;
}

export const OrderFeedbackPanel: React.FC<OrderFeedbackPanelProps> = ({ order }) => {
  const { notify } = useStore();
  const [foodRating, setFoodRating] = useState(0);
  const [deliveryRating, setDeliveryRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (order.status !== 'Delivered' && !(order.status === 'Return Requested' && order.feedback)) {
    return null;
  }

  if (order.feedback) {
    const fb = order.feedback;
    return (
      <div className="pt-4 border-t border-zinc-100 space-y-2.5">
        <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
          <span className="font-bold text-zinc-900 inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
            Your Order Review
          </span>
          <span className="text-zinc-500 tabular-nums">
            Submitted {formatTimestampWithTime(fb.submittedAt)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-zinc-600 font-medium">Food Quality:</span>
            <span className="inline-flex items-center gap-0.5" aria-label={`Food quality rated ${fb.foodRating} out of 5`}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`w-3.5 h-3.5 ${
                    s <= fb.foodRating ? 'fill-[#FC8019] text-[#FC8019]' : 'text-zinc-300'
                  }`}
                />
              ))}
            </span>
            <span className="font-bold text-zinc-900 tabular-nums">{fb.foodRating}/5</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-zinc-600 font-medium">Delivery Service:</span>
            <span className="inline-flex items-center gap-0.5" aria-label={`Delivery service rated ${fb.deliveryRating} out of 5`}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`w-3.5 h-3.5 ${
                    s <= fb.deliveryRating ? 'fill-[#15803D] text-[#15803D]' : 'text-zinc-300'
                  }`}
                />
              ))}
            </span>
            <span className="font-bold text-zinc-900 tabular-nums">{fb.deliveryRating}/5</span>
          </div>
        </div>

        {fb.comment && (
          <p className="text-xs text-zinc-700 bg-[#F8F8F8] rounded-xl px-3.5 py-2.5 leading-relaxed">
            &ldquo;{fb.comment}&rdquo;
          </p>
        )}
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (foodRating < 1 || deliveryRating < 1) {
      notify('Please rate both Food Quality and Delivery Service (1 to 5 stars)', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await submitOrderFeedback(order.id, {
        foodRating,
        deliveryRating,
        comment,
      });
      notify('Thank you! Your order rating & review have been saved.');
    } catch {
      notify('Could not submit feedback right now. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="pt-4 border-t border-zinc-100 space-y-4">
      <div>
        <h3 className="text-xs font-bold text-zinc-900 inline-flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-[#FC8019]" />
          Rate Your Completed Order
        </h3>
        <p className="text-xs text-zinc-500 mt-0.5">
          How was the food quality and doorstep delivery experience?
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StarSelector
          label="Food Quality"
          value={foodRating}
          onChange={setFoodRating}
          disabled={submitting}
        />
        <StarSelector
          label="Delivery Service"
          value={deliveryRating}
          onChange={setDeliveryRating}
          disabled={submitting}
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor={`order-review-${order.id}`} className="font-semibold text-zinc-700">
            Written Review (Optional)
          </label>
          <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
            {comment.length}/1000
          </span>
        </div>
        <textarea
          id={`order-review-${order.id}`}
          rows={2}
          maxLength={1000}
          disabled={submitting}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Tell us about taste, freshness, packaging, or delivery rider punctuality..."
          className="w-full px-3.5 py-2.5 bg-[#F8F8F8] focus:bg-white border border-zinc-200 focus:border-[#FC8019] rounded-xl text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none resize-y"
        />
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          {submitting ? 'Submitting...' : 'Submit Feedback'}
        </button>
      </div>
    </form>
  );
};
