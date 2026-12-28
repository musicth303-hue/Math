import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import {
  DEAD_ZONE_DP_2PA,
  DEAD_ZONE_MM_2PA,
  GAP_MM_STANDARD,
  OKABE_ITO_PLAYERS,
  PROMPT_CENTER_MM_3PB,
  PROMPT_PAD_MM,
  splitDisambiguatedDigits,
  type ArenaLayoutId,
  type PlayerId,
} from './arenaTypes';

export interface DisambiguatedTextProps {
  readonly text: string;
  readonly enabled?: boolean;
  readonly className?: string;
}

/**
 * Renders numerals in a clean sans/mono font (never 7-segment) and underlines
 * '6' and '9' (6̲ / 9̲) so rotated 180° players never misread them.
 */
export function DisambiguatedText({
  text,
  enabled = true,
  className = '',
}: DisambiguatedTextProps) {
  if (!enabled) {
    return <span className={`tabular-nums ${className}`}>{text}</span>;
  }
  const parts = splitDisambiguatedDigits(text);
  return (
    <span className={`tabular-nums ${className}`}>
      {parts.map((part, idx) =>
        part.underline ? (
          <span key={idx} className="mr-digit-underlined">
            {part.text}
          </span>
        ) : (
          <span key={idx}>{part.text}</span>
        )
      )}
    </span>
  );
}

export interface PlayerTokenBadgeProps {
  readonly playerId: PlayerId;
  readonly score?: number;
  readonly handicapped?: boolean;
  readonly compact?: boolean;
}

export function PlayerTokenBadge({
  playerId,
  score,
  handicapped = false,
  compact = false,
}: PlayerTokenBadgeProps) {
  const token = OKABE_ITO_PLAYERS[playerId];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-black tracking-tight tabular-nums ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
      style={{
        backgroundColor: token.bgHex,
        color: token.textHex,
      }}
    >
      <span aria-hidden="true">{token.symbol}</span>
      <span>{token.label}</span>
      {handicapped && (
        <span
          aria-label="Đang nhận chấp"
          className="rounded px-1 text-[9px] font-extrabold opacity-90"
          style={{
            border: `1px solid ${token.textHex}`,
          }}
        >
          H
        </span>
      )}
      {typeof score === 'number' && (
        <span
          className="ml-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-black"
          style={{
            backgroundColor:
              token.textHex === '#FFFFFF' ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.14)',
          }}
        >
          {score > 0 ? `+${score}` : score}
        </span>
      )}
    </span>
  );
}

export interface ArenaDeadZoneProps {
  readonly label?: string;
  readonly className?: string;
  readonly minHeightStyle?: string;
  readonly children?: ReactNode;
  readonly onSwallow?: (e: ReactPointerEvent<HTMLDivElement>) => void;
}

/**
 * Passive dead-zone spacer that visually separates player areas and absorbs stray taps
 * without blocking native browser gestures.
 */
export function ArenaDeadZone({
  label,
  className = '',
  minHeightStyle,
  children,
  onSwallow,
}: ArenaDeadZoneProps) {
  return (
    <div
      data-arena-deadzone="true"
      onPointerDown={(e) => {
        e.stopPropagation();
        onSwallow?.(e);
      }}
      style={minHeightStyle ? { minHeight: minHeightStyle } : undefined}
      className={`mr-arena-deadzone relative flex select-none items-center justify-center border-y border-white/10 bg-[#050911]/95 px-2 py-1 ${className}`}
    >
      {children ? (
        children
      ) : label ? (
        <span className="text-[10px] font-bold tracking-wider uppercase text-[#64748B]">
          {label}
        </span>
      ) : null}
    </div>
  );
}

export interface ArenaLayoutProps {
  readonly layoutId: ArenaLayoutId;
  readonly renderPlayerZone: (playerId: PlayerId, options: { rotated: boolean; compact: boolean; arcCorner?: 'tl' | 'tr' | 'bl' | 'br' }) => ReactNode;
  readonly renderPrompt: (options: { rotated: boolean; compact: boolean }) => ReactNode;
  readonly renderCenterControls?: () => ReactNode;
  readonly onDeadZoneTap?: () => void;
  /** Pass-and-Play handoff veil props */
  readonly handoffActive?: boolean;
  readonly handoffTeam?: PlayerId;
  readonly onRevealHandoff?: () => void;
}

/**
 * Geometric frame renderer for all 5 Local Party Arena layouts:
 * - 2p-a: 180° split with duplicated prompt & 14 mm (~88 dp) dead zone
 * - 3p-b: T-shape balanced area (2 top rotated 180° w/ 10 mm gap, 1 bottom 0°), 36 mm center prompt + 6 mm pad
 * - 4p-b: 4 quarter-circle corner arcs (10 mm gap) for 1-button buzzer games
 * - 4p-c: Orthogonal 2 top / 2 bottom (10 mm vertical gap + 6 mm horizontal pad) for 2–4 choice games
 * - pass-and-play: Full portrait 0° with tap-to-reveal handoff veil
 */
export function ArenaLayout({
  layoutId,
  renderPlayerZone,
  renderPrompt,
  renderCenterControls,
  onDeadZoneTap,
  handoffActive = false,
  handoffTeam = 'p1',
  onRevealHandoff,
}: ArenaLayoutProps) {
  if (layoutId === 'pass-and-play') {
    const teamToken = OKABE_ITO_PLAYERS[handoffTeam];
    return (
      <div
        data-arena-layout="pass-and-play"
        className="relative flex min-h-dvh w-full flex-col justify-between bg-[#080E1A] p-3 pb-24"
      >
        <div className="flex items-center justify-between gap-2 pb-2">
          {renderCenterControls?.()}
        </div>

        {handoffActive ? (
          <button
            type="button"
            data-arena-handoff-veil="true"
            onClick={onRevealHandoff}
            className="flex flex-1 flex-col items-center justify-center gap-4 rounded-[28px] border-2 p-6 text-center transition active:scale-[0.99]"
            style={{
              backgroundColor: '#0C1424',
              borderColor: teamToken.bgHex,
              touchAction: 'manipulation',
            }}
          >
            <span
              className="flex h-16 w-16 items-center justify-center rounded-2xl text-3xl font-black shadow-lg"
              style={{
                backgroundColor: teamToken.bgHex,
                color: teamToken.textHex,
              }}
            >
              {teamToken.symbol}
            </span>
            <div>
              <p className="text-xs font-bold tracking-widest uppercase text-[#94A3B8]">
                Giao máy kín
              </p>
              <p className="mt-1 text-2xl font-black text-[#F8FAFC]">
                Lượt {teamToken.label} · {teamToken.defaultName}
              </p>
              <p className="mt-2 text-sm font-medium text-[#CBD5E1]">
                Chạm bất kỳ chỗ nào để mở đề (tap-to-reveal)
              </p>
            </div>
          </button>
        ) : (
          <div className="flex flex-1 flex-col gap-3">
            <div className="mr-surface-raised rounded-[24px] p-4">
              {renderPrompt({ rotated: false, compact: false })}
            </div>
            <div className="flex flex-1 flex-col">
              {renderPlayerZone(handoffTeam, { rotated: false, compact: false })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (layoutId === '2p-a') {
    return (
      <div
        data-arena-layout="2p-a"
        className="flex min-h-dvh w-full flex-col bg-[#080E1A]"
      >
        {/* Top half — P2 rotated 180° */}
        <section className="flex flex-1 rotate-180 flex-col justify-between gap-2 p-3">
          <div className="flex-1">
            {renderPlayerZone('p2', { rotated: false, compact: false })}
          </div>
          <div className="mr-surface-raised rounded-2xl px-3 py-2.5 text-center">
            {renderPrompt({ rotated: false, compact: false })}
          </div>
        </section>

        {/* Dead zone: exact 14 mm / ~88 dp floor */}
        <ArenaDeadZone
          minHeightStyle={`max(${DEAD_ZONE_DP_2PA}px, ${DEAD_ZONE_MM_2PA}mm)`}
          className="shrink-0"
          onSwallow={onDeadZoneTap}
        >
          <div className="flex w-full flex-col items-center justify-center gap-1.5">
            {renderCenterControls?.()}
            <span className="text-[9px] font-bold tracking-widest uppercase text-[#64748B]">
              Vùng chết {DEAD_ZONE_MM_2PA} mm (~{DEAD_ZONE_DP_2PA} dp)
            </span>
          </div>
        </ArenaDeadZone>

        {/* Bottom half — P1 at 0° */}
        <section className="flex flex-1 flex-col justify-between gap-2 p-3 pb-4">
          <div className="mr-surface-raised rounded-2xl px-3 py-2.5 text-center">
            {renderPrompt({ rotated: false, compact: false })}
          </div>
          <div className="flex-1">
            {renderPlayerZone('p1', { rotated: false, compact: false })}
          </div>
        </section>
      </div>
    );
  }

  if (layoutId === '3p-b') {
    return (
      <div
        data-arena-layout="3p-b"
        className="flex min-h-dvh w-full flex-col bg-[#080E1A]"
      >
        {/* Top bar of T-shape: P2 & P3 rotated 180°, separated by 10 mm gap */}
        <section
          className="grid flex-[1.1] grid-cols-2 p-2.5"
          style={{ columnGap: `${GAP_MM_STANDARD}mm` }}
        >
          <div className="flex rotate-180 flex-col">
            {renderPlayerZone('p2', { rotated: false, compact: true })}
          </div>
          <div className="flex rotate-180 flex-col">
            {renderPlayerZone('p3', { rotated: false, compact: true })}
          </div>
        </section>

        {/* Center prompt hub: 36 mm height + 6 mm padding */}
        <ArenaDeadZone
          minHeightStyle={`${PROMPT_CENTER_MM_3PB}mm`}
          className="shrink-0"
          onSwallow={onDeadZoneTap}
        >
          <div
            className="flex w-full flex-col items-center justify-center gap-2 text-center"
            style={{ padding: `${PROMPT_PAD_MM}mm` }}
          >
            <div className="w-full rotate-180 opacity-90">
              {renderPrompt({ rotated: false, compact: true })}
            </div>
            <div className="flex w-full items-center justify-center gap-2">
              {renderCenterControls?.()}
            </div>
            <div className="w-full">
              {renderPrompt({ rotated: false, compact: true })}
            </div>
          </div>
        </ArenaDeadZone>

        {/* Bottom stem of T-shape: P1 at 0° */}
        <section className="flex flex-1 flex-col p-2.5 pb-4">
          {renderPlayerZone('p1', { rotated: false, compact: false })}
        </section>
      </div>
    );
  }

  if (layoutId === '4p-b') {
    return (
      <div
        data-arena-layout="4p-b"
        className="relative flex min-h-dvh w-full flex-col justify-between bg-[#080E1A] p-2 pb-4"
        style={{ rowGap: `${GAP_MM_STANDARD}mm` }}
      >
        {/* Top row corner arcs (10 mm gap) */}
        <section
          className="grid flex-1 grid-cols-2"
          style={{ columnGap: `${GAP_MM_STANDARD}mm` }}
        >
          <div className="flex rotate-180 flex-col overflow-hidden rounded-tl-[88px] rounded-tr-2xl rounded-br-2xl rounded-bl-2xl">
            {renderPlayerZone('p2', { rotated: false, compact: true, arcCorner: 'tl' })}
          </div>
          <div className="flex rotate-180 flex-col overflow-hidden rounded-tl-2xl rounded-tr-[88px] rounded-br-2xl rounded-bl-2xl">
            {renderPlayerZone('p3', { rotated: false, compact: true, arcCorner: 'tr' })}
          </div>
        </section>

        {/* Central floating prompt & controls inside dead-zone crosshair */}
        <div
          data-arena-deadzone="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            onDeadZoneTap?.();
          }}
          className="pointer-events-auto relative z-10 mx-auto flex w-full flex-col items-center justify-center gap-2 rounded-3xl border border-white/15 bg-[#050911]/95 px-3 py-2.5 text-center shadow-xl"
        >
          <div className="w-full rotate-180 opacity-90">
            {renderPrompt({ rotated: false, compact: true })}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {renderCenterControls?.()}
          </div>
          <div className="w-full">
            {renderPrompt({ rotated: false, compact: true })}
          </div>
        </div>

        {/* Bottom row corner arcs (10 mm gap) */}
        <section
          className="grid flex-1 grid-cols-2"
          style={{ columnGap: `${GAP_MM_STANDARD}mm` }}
        >
          <div className="flex flex-col overflow-hidden rounded-tl-2xl rounded-tr-[88px] rounded-br-2xl rounded-bl-2xl">
            {renderPlayerZone('p1', { rotated: false, compact: true, arcCorner: 'bl' })}
          </div>
          <div className="flex flex-col overflow-hidden rounded-tl-[88px] rounded-tr-2xl rounded-br-2xl rounded-bl-2xl">
            {renderPlayerZone('p4', { rotated: false, compact: true, arcCorner: 'br' })}
          </div>
        </section>
      </div>
    );
  }

  // 4p-c: Orthogonal 2 top / 2 bottom (10 mm vertical gap + 6 mm horizontal pad)
  return (
    <div
      data-arena-layout="4p-c"
      className="flex min-h-dvh w-full flex-col bg-[#080E1A]"
    >
      <section
        className="grid flex-1 grid-cols-2 py-2.5"
        style={{ paddingLeft: `${PROMPT_PAD_MM}mm`, paddingRight: `${PROMPT_PAD_MM}mm`, columnGap: `${PROMPT_PAD_MM}mm` }}
      >
        <div className="flex rotate-180 flex-col gap-1.5">
          <div className="flex-1">
            {renderPlayerZone('p2', { rotated: false, compact: true })}
          </div>
          <div className="mr-surface-raised rounded-xl px-2 py-1.5 text-center">
            {renderPrompt({ rotated: false, compact: true })}
          </div>
        </div>
        <div className="flex rotate-180 flex-col gap-1.5">
          <div className="flex-1">
            {renderPlayerZone('p3', { rotated: false, compact: true })}
          </div>
          <div className="mr-surface-raised rounded-xl px-2 py-1.5 text-center">
            {renderPrompt({ rotated: false, compact: true })}
          </div>
        </div>
      </section>

      <ArenaDeadZone
        minHeightStyle={`${GAP_MM_STANDARD}mm`}
        className="shrink-0"
        onSwallow={onDeadZoneTap}
      >
        <div className="flex w-full items-center justify-center gap-2 py-1">
          {renderCenterControls?.()}
          <span className="hidden text-[9px] font-bold tracking-widest uppercase text-[#64748B] min-[380px]:inline">
            Khe {GAP_MM_STANDARD} mm · đệm {PROMPT_PAD_MM} mm
          </span>
        </div>
      </ArenaDeadZone>

      <section
        className="grid flex-1 grid-cols-2 py-2.5 pb-4"
        style={{ paddingLeft: `${PROMPT_PAD_MM}mm`, paddingRight: `${PROMPT_PAD_MM}mm`, columnGap: `${PROMPT_PAD_MM}mm` }}
      >
        <div className="flex flex-col gap-1.5">
          <div className="mr-surface-raised rounded-xl px-2 py-1.5 text-center">
            {renderPrompt({ rotated: false, compact: true })}
          </div>
          <div className="flex-1">
            {renderPlayerZone('p1', { rotated: false, compact: true })}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="mr-surface-raised rounded-xl px-2 py-1.5 text-center">
            {renderPrompt({ rotated: false, compact: true })}
          </div>
          <div className="flex-1">
            {renderPlayerZone('p4', { rotated: false, compact: true })}
          </div>
        </div>
      </section>
    </div>
  );
}
