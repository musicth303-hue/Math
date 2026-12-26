import { useEffect } from 'react';

interface NumericKeypadProps {
  value: string;
  disabled?: boolean;
  accentHex?: string;
  onTap?: () => void;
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
  accentHex = '#2DD4BF',
  onTap,
  onChange,
  onSubmit,
}: NumericKeypadProps) {
  const appendDigit = (digit: string) => {
    if (disabled) return;
    onTap?.();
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
    onTap?.();
    if (value.startsWith('-')) {
      onChange(value.slice(1));
    } else {
      onChange(`-${value}`);
    }
  };

  const backspace = () => {
    if (disabled) return;
    onTap?.();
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

  const keyBase =
    'min-h-[54px] rounded-xl border border-white/10 border-b-4 border-b-[#050914] bg-[#141F36] font-bold shadow-sm transition active:translate-y-0.5 active:border-b-2 active:bg-[#1C2A47] disabled:opacity-45';

  return (
    <div className="w-full select-none">
      <div className="grid grid-cols-3 gap-2">
        {DIGIT_ROWS.flat().map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => appendDigit(digit)}
            className={`${keyBase} text-2xl text-[#F1F5F9] tabular-nums`}
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          disabled={disabled}
          onClick={toggleNegative}
          aria-label="Đổi dấu âm"
          className={`${keyBase} text-2xl text-[#FBBF24]`}
        >
          −
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => appendDigit('0')}
          className={`${keyBase} text-2xl text-[#F1F5F9] tabular-nums`}
        >
          0
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={backspace}
          aria-label="Xóa một ký tự"
          className={`${keyBase} text-base text-[#FB7185]`}
        >
          Xóa
        </button>
      </div>

      <button
        type="button"
        disabled={!canSubmit}
        onClick={onSubmit}
        style={
          canSubmit
            ? {
                backgroundColor: accentHex,
                borderBottomColor: 'rgba(6, 20, 32, 0.45)',
              }
            : undefined
        }
        className={`mt-2 min-h-[54px] w-full rounded-xl text-lg font-extrabold transition active:translate-y-0.5 ${
          canSubmit
            ? 'border-b-4 text-[#080E1A] shadow-md active:border-b-2'
            : 'border border-white/5 bg-[#11192C]/80 text-[#64748B]'
        }`}
      >
        OK
      </button>
    </div>
  );
}
