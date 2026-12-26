import { useEffect } from 'react';

interface NumericKeypadProps {
  value: string;
  disabled?: boolean;
  instantMode?: boolean;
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
  instantMode = false,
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
    if (disabled || instantMode) return;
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
      } else if (!instantMode && e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (!instantMode && e.key === 'Enter' && value.length > 0 && value !== '-') {
        e.preventDefault();
        onSubmit();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  const canSubmit = !disabled && !instantMode && value.length > 0 && value !== '-';

  const keyBase =
    'rounded-xl border border-white/10 border-b-4 border-b-[#050914] bg-[#141F36] font-bold shadow-sm transition active:translate-y-0.5 active:border-b-2 active:bg-[#1C2A47] disabled:opacity-45';
  const keyHeight = instantMode ? 'min-h-[60px]' : 'min-h-[54px]';

  return (
    <div className="w-full select-none">
      <div className="grid grid-cols-3 gap-2">
        {DIGIT_ROWS.flat().map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => appendDigit(digit)}
            className={`${keyBase} ${keyHeight} text-2xl text-[#F1F5F9] tabular-nums`}
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          disabled={disabled}
          onClick={toggleNegative}
          aria-label="Đổi dấu âm"
          className={`${keyBase} ${keyHeight} text-2xl text-[#FBBF24]`}
        >
          −
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => appendDigit('0')}
          className={`${keyBase} ${keyHeight} text-2xl text-[#F1F5F9] tabular-nums`}
        >
          0
        </button>

        {instantMode ? (
          <div
            aria-label="Chế độ bấm tức thì"
            className="flex min-h-[60px] flex-col items-center justify-center rounded-xl border border-[#A78BFA]/25 bg-[#11192C]/60 px-1 text-center opacity-70"
          >
            <span className="text-[10px] font-bold tracking-wide text-[#A78BFA] uppercase">
              Tức thì
            </span>
            <span className="text-[9px] text-[#94A3B8]">Tự chốt</span>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={backspace}
            aria-label="Xóa một ký tự"
            className={`${keyBase} ${keyHeight} text-base text-[#FB7185]`}
          >
            Xóa
          </button>
        )}
      </div>

      {!instantMode && (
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
      )}
    </div>
  );
}
