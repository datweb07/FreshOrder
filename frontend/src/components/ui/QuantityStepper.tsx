import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { parseDecimalInput, roundQty2 } from '../../utils/cart-math';
import { formatDecimalVN } from '../../utils/format';

interface QuantityStepperProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit: string;
  productName: string;
  onChange: (nextQty: number) => void;
  compact?: boolean;
}

export function QuantityStepper({
  value,
  min = 0.5,
  max,
  step = 0.5,
  unit,
  productName,
  onChange,
  compact = false,
}: QuantityStepperProps) {
  const [text, setText] = useState(() => formatDecimalVN(value, 2));

  useEffect(() => {
    setText(formatDecimalVN(value, 2));
  }, [value]);

  const handleDecrement = () => {
    const next = roundQty2(Math.max(min, value - step));
    onChange(next);
  };

  const handleIncrement = () => {
    const raw = roundQty2(value + step);
    const next = max !== undefined && max > 0 ? Math.min(max, raw) : raw;
    onChange(roundQty2(next));
  };

  const commitText = () => {
    const parsed = parseDecimalInput(text);
    if (parsed === null) {
      setText(formatDecimalVN(value, 2));
      return;
    }
    const clamped = Math.max(min, parsed);
    onChange(roundQty2(clamped));
    setText(formatDecimalVN(clamped, 2));
  };

  const btnSize = compact ? 'h-9 w-9' : 'h-11 w-11';
  const inputHeight = compact ? 'h-9 w-16 text-sm' : 'h-11 w-20 text-base';

  return (
    <div className="inline-flex items-center rounded-full border border-line bg-white">
      <button
        type="button"
        onClick={handleDecrement}
        disabled={value <= min}
        aria-label={`Giảm số lượng ${productName}`}
        className={`flex ${btnSize} items-center justify-center rounded-l-full text-ink transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40`}
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>

      <input
        type="text"
        inputMode="decimal"
        aria-label={`Số lượng ${productName} (${unit})`}
        value={text}
        onChange={(e) => {
          const val = e.target.value;
          setText(val);
          const parsed = parseDecimalInput(val);
          if (parsed !== null && parsed >= min) {
            onChange(parsed);
          }
        }}
        onBlur={commitText}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commitText();
          }
        }}
        className={`${inputHeight} border-x border-line bg-transparent text-center font-medium text-ink focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary`}
      />

      <button
        type="button"
        onClick={handleIncrement}
        disabled={max !== undefined && value >= max}
        aria-label={`Tăng số lượng ${productName}`}
        className={`flex ${btnSize} items-center justify-center rounded-r-full text-ink transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40`}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
