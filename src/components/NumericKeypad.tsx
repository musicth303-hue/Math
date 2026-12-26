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
    'mr-surface-key rounded-[14px] font-extrabold select-none disabled:opacity-45 disabled:active:translate-y-0';
  const keyHeight = instantMode ? 'min-h-[60px]' : 'min-h-[54px]';

  return (
    <div className="mr-surface-recessed w-full rounded-[22px] p-2 select-none">
      <div className="grid grid-cols-3 gap-2">
        {DIGIT_ROWS.flat().map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => appendDigit(digit)}
            className={`${keyBase} ${keyHeight} text-2xl tracking-tight text-[#F8FAFC] tabular-nums`}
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
          className={`${keyBase} ${keyHeight} text-2xl tracking-tight text-[#F8FAFC] tabular-nums`}
        >
          0
        </button>

        {instantMode ? (
          <div
            aria-label="Chế độ bấm tức thì"
            className="mr-surface-recessed flex min-h-[60px] flex-col items-center justify-center rounded-[14px] px-1 text-center opacity-80"
            style={{ borderColor: 'rgba(167, 139, 250, 0.24)' }}
          >
            <span className="text-[10px] font-extrabold tracking-wide text-[#A78BFA] uppercase">
              Tức thì
            </span>
            <span className="text-[9px] font-medium text-[#94A3B8]">Tự chốt</span>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={backspace}
            aria-label="Xóa một ký tự"
            className={`${keyBase} ${keyHeight} text-[15px] font-extrabold text-[#FB7185]`}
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
                  backgroundImage: `linear-gradient(180deg, ${accentHex} 0%, ${accentHex} 100%)`,
                  borderColor: 'rgba(255, 255, 255, 0.35)',
                  borderBottomColor: 'rgba(4, 8, 16, 0.48)',
                  boxShadow:
                    'inset 0 1px 0 rgba(255, 255, 255, 0.48), inset 0 -2px 0 rgba(4, 8, 16, 0.26), 0 4px 0 rgba(4, 8, 16, 0.92), 0 9px 18px rgba(0, 0, 0, 0.42)',
                }
              : undefined
          }
          className={`mt-2 min-h-[54px] w-full rounded-[14px] text-lg font-extrabold tracking-wide transition-[transform,opacity] duration-100 ease-out ${
            canSubmit
              ? 'border text-[#060B14] active:translate-y-[2px]'
              : 'mr-surface-recessed text-[#64748B]'
          }`}
        >
          OK
        </button>
      )}
    </div>
  );
}
