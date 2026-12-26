import { useEffect } from 'react';

interface NumericKeypadProps {
  value: string;
  disabled?: boolean;
  onChange: (next: string) => void;
  onSubmit: () => void;
}

const MAX_LENGTH = 8;

const DIGIT_ROWS = [
  ['7', '8', '9'],
  ['4', '5', '6'],
  ['1', '2', '3'],
] as const;

export function NumericKeypad({
  value,
  disabled = false,
  onChange,
  onSubmit,
}: NumericKeypadProps) {
  const appendDigit = (digit: string) => {
    if (disabled) return;
    if (value.replace('-', '').length >= MAX_LENGTH) return;
    if (value === '0') {
      onChange(digit);
      return;
    }
    if (value === '-0') {
      onChange(`-${digit}`);
      return;
    }
    onChange(`${value}${digit}`);
  };

  const toggleNegative = () => {
    if (disabled) return;
    if (value.startsWith('-')) {
      onChange(value.slice(1));
    } else {
      onChange(`-${value}`);
    }
  };

  const backspace = () => {
    if (disabled) return;
    if (value.length === 0) return;
    onChange(value.slice(0, -1));
  };

  // Convenience for desktop keyboard testing without ever mounting a native <input>
  useEffect(() => {
    if (disabled) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === '-') {
        e.preventDefault();
        toggleNegative();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Enter' && value.length > 0 && value !== '-') {
        e.preventDefault();
        onSubmit();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  const canSubmit = !disabled && value.length > 0 && value !== '-';

  return (
    <div className="w-full select-none">
      <div className="grid grid-cols-3 gap-2">
        {DIGIT_ROWS.flat().map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => appendDigit(digit)}
            className="min-h-[54px] rounded-xl bg-[#131C31] text-2xl font-semibold text-[#E2E8F0] tabular-nums shadow-sm transition active:scale-[0.97] active:bg-[#1A2642] disabled:opacity-50"
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          disabled={disabled}
          onClick={toggleNegative}
          aria-label="Đổi dấu âm"
          className="min-h-[54px] rounded-xl bg-[#131C31] text-2xl font-semibold text-[#FBBF24] transition active:scale-[0.97] active:bg-[#1A2642] disabled:opacity-50"
        >
          −
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => appendDigit('0')}
          className="min-h-[54px] rounded-xl bg-[#131C31] text-2xl font-semibold text-[#E2E8F0] tabular-nums transition active:scale-[0.97] active:bg-[#1A2642] disabled:opacity-50"
        >
          0
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={backspace}
          aria-label="Xóa một ký tự"
          className="min-h-[54px] rounded-xl bg-[#131C31] text-base font-semibold text-[#FB7185] transition active:scale-[0.97] active:bg-[#1A2642] disabled:opacity-50"
        >
          Xóa
        </button>
      </div>

      <button
        type="button"
        disabled={!canSubmit}
        onClick={onSubmit}
        className="mt-2 min-h-[54px] w-full rounded-xl bg-[#2DD4BF] text-lg font-bold text-[#0B1120] transition active:scale-[0.985] disabled:bg-[#131C31] disabled:text-[#64748B]"
      >
        OK
      </button>
    </div>
  );
}
