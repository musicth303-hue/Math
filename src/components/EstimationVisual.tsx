import type { VisualSpec } from '../engine/types';

interface EstimationVisualProps {
  visual: VisualSpec;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

export function EstimationVisual({ visual }: EstimationVisualProps) {
  if (visual.kind === 'angle') {
    const cx = 110;
    const cy = 84;
    const rayLen = 72;
    const arcR = 30;
    // SVG Y grows downward, so negate angles to render standard CCW math angles
    const start = polarToCartesian(cx, cy, rayLen, -visual.startDeg);
    const end = polarToCartesian(cx, cy, rayLen, -(visual.startDeg + visual.degrees));
    const arcStart = polarToCartesian(cx, cy, arcR, -visual.startDeg);
    const arcEnd = polarToCartesian(cx, cy, arcR, -(visual.startDeg + visual.degrees));
    const largeArc = visual.degrees > 180 ? 1 : 0;

    return (
      <div className="mt-3 flex justify-center">
        <svg
          viewBox="0 0 220 130"
          className="h-32 w-full max-w-[240px] rounded-xl mr-surface-well p-1"
          role="img"
          aria-label="Hình góc cần ước lượng"
        >
          <path
            d={`M ${arcStart.x.toFixed(1)} ${arcStart.y.toFixed(1)} A ${arcR} ${arcR} 0 ${largeArc} 0 ${arcEnd.x.toFixed(1)} ${arcEnd.y.toFixed(1)}`}
            fill="none"
            stroke="#FBBF24"
            strokeWidth="3"
          />
          <line
            x1={cx}
            y1={cy}
            x2={start.x}
            y2={start.y}
            stroke="#E2E8F0"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <line
            x1={cx}
            y1={cy}
            x2={end.x}
            y2={end.y}
            stroke="#2DD4BF"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx={cx} cy={cy} r="4.5" fill="#FBBF24" />
        </svg>
      </div>
    );
  }

  if (visual.kind === 'bar') {
    const barW = 200;
    const fillW = (visual.percent / 100) * barW;
    return (
      <div className="mt-4 flex justify-center">
        <svg
          viewBox="0 0 240 60"
          className="h-16 w-full max-w-[260px] rounded-xl mr-surface-well"
          role="img"
          aria-label="Thanh tỉ lệ cần ước lượng phần trăm"
        >
          <rect
            x="20"
            y="18"
            width={barW}
            height="24"
            rx="8"
            fill="#1E293B"
            stroke="#334155"
            strokeWidth="1.5"
          />
          <rect
            x="20"
            y="18"
            width={fillW}
            height="24"
            rx="8"
            fill="#2DD4BF"
          />
          {/* Subtle midpoint tick hint */}
          <line
            x1="120"
            y1="14"
            x2="120"
            y2="46"
            stroke="#64748B"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        </svg>
      </div>
    );
  }

  if (visual.kind === 'pie') {
    const cx = 70;
    const cy = 65;
    const r = 48;
    const sweepDeg = (visual.percent / 100) * 360;
    const p1 = polarToCartesian(cx, cy, r, visual.startDeg);
    const p2 = polarToCartesian(cx, cy, r, visual.startDeg + sweepDeg);
    const largeArc = sweepDeg > 180 ? 1 : 0;

    return (
      <div className="mt-3 flex justify-center">
        <svg
          viewBox="0 0 140 130"
          className="h-32 w-36 rounded-xl mr-surface-well"
          role="img"
          aria-label="Hình tròn chia phần cần ước lượng"
        >
          <circle cx={cx} cy={cy} r={r} fill="#1E293B" stroke="#334155" strokeWidth="1.5" />
          <path
            d={`M ${cx} ${cy} L ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)} Z`}
            fill="#2DD4BF"
          />
          <circle cx={cx} cy={cy} r="3" fill="#0B1120" />
        </svg>
      </div>
    );
  }

  // area comparison: small square vs larger square scaled by sqrt(ratio)
  const smallSide = 26;
  const maxBigSide = 86;
  const bigSide = Math.min(maxBigSide, smallSide * Math.sqrt(visual.ratio));
  const smallY = 104 - smallSide;
  const bigY = 104 - bigSide;

  return (
    <div className="mt-3 flex justify-center">
      <svg
        viewBox="0 0 220 124"
        className="h-32 w-full max-w-[240px] rounded-xl mr-surface-well"
        role="img"
        aria-label="So sánh diện tích tương đối giữa hai hình vuông"
      >
        <rect
          x="36"
          y={smallY}
          width={smallSide}
          height={smallSide}
          rx="4"
          fill="#FBBF24"
        />
        <text
          x={36 + smallSide / 2}
          y={118}
          textAnchor="middle"
          fontSize="11"
          fill="#94A3B8"
          fontWeight="600"
        >
          {visual.labelA}
        </text>

        <rect
          x="108"
          y={bigY}
          width={bigSide}
          height={bigSide}
          rx="6"
          fill="#2DD4BF"
        />
        <text
          x={108 + bigSide / 2}
          y={118}
          textAnchor="middle"
          fontSize="11"
          fill="#94A3B8"
          fontWeight="600"
        >
          {visual.labelB}
        </text>
      </svg>
    </div>
  );
}
