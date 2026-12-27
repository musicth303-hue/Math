import type { SessionModeId } from '../engine/types';
import { getModeArtworkMeta } from '../utils/homeLayout';

interface ModeCardArtworkProps {
  mode: SessionModeId;
  variant: 'banner' | 'tile';
  className?: string;
}

/**
 * Tilted 2.5D editorial vector artwork anchored cleanly to the card's right edge.
 * Zero SVG blur filters are used so Android scrolling stays locked at 60fps.
 */
export function ModeCardArtwork({ mode, variant, className = '' }: ModeCardArtworkProps) {
  const meta = getModeArtworkMeta(mode);
  const accent = meta.accentHex;
  const isBanner = variant === 'banner';
  const strokeMain = isBanner ? 0.96 : 0.88;

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      style={{
        transform: `rotate(${meta.tiltDeg}deg)`,
        opacity: isBanner ? 0.97 : 0.86,
      }}
    >
      {meta.family === 'adaptiveStar' && (
        <g>
          {/* Extruded base */}
          <path
            d="M64 14L77 44L109 47L85 68L92 100L64 83L36 100L43 68L19 47L51 44L64 14Z"
            fill="#020617"
            fillOpacity="0.6"
          />
          <path
            d="M58 10L71 40L103 43L79 64L86 96L58 79L30 96L37 64L13 43L45 40L58 10Z"
            fill={accent}
            fillOpacity="0.28"
            stroke={accent}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M58 26L65 44L84 46L70 59L74 78L58 68L42 78L46 59L32 46L51 44L58 26Z"
            fill="#F8FAFC"
            fillOpacity="0.82"
          />
        </g>
      )}

      {meta.family === 'blocks24' && (
        <g>
          {/* Extruded 2×2 puzzle tiles matching the reference chunky bevel blocks */}
          <rect x="20" y="20" width="42" height="42" rx="10" fill="#020617" fillOpacity="0.58" />
          <rect x="14" y="14" width="42" height="42" rx="10" fill={accent} fillOpacity="0.28" stroke={accent} strokeWidth="2.2" />
          <text x="35" y="42" textAnchor="middle" fill="#F8FAFC" fillOpacity="0.9" fontSize="22" fontWeight="900" fontFamily="ui-monospace, monospace">2</text>

          <rect x="69" y="20" width="42" height="42" rx="10" fill="#020617" fillOpacity="0.58" />
          <rect x="63" y="14" width="42" height="42" rx="10" fill={accent} fillOpacity="0.55" stroke="#F8FAFC" strokeOpacity="0.45" strokeWidth="1.8" />
          <text x="84" y="42" textAnchor="middle" fill="#060B14" fontSize="22" fontWeight="900" fontFamily="ui-monospace, monospace">4</text>

          <rect x="20" y="69" width="42" height="42" rx="10" fill="#020617" fillOpacity="0.58" />
          <rect x="14" y="63" width="42" height="42" rx="10" fill="#F8FAFC" fillOpacity="0.16" stroke={accent} strokeOpacity="0.65" strokeWidth="1.8" />
          <text x="35" y="90" textAnchor="middle" fill="#F8FAFC" fillOpacity="0.85" fontSize="22" fontWeight="900" fontFamily="ui-monospace, monospace">×</text>

          <rect x="69" y="69" width="42" height="42" rx="10" fill="#020617" fillOpacity="0.58" />
          <rect x="63" y="63" width="42" height="42" rx="10" fill="#FDE68A" fillOpacity="0.88" stroke="#F8FAFC" strokeOpacity="0.65" strokeWidth="1.8" />
          <text x="84" y="91" textAnchor="middle" fill="#080E1A" fontSize="20" fontWeight="900" fontFamily="ui-monospace, monospace">24</text>
        </g>
      )}

      {(meta.family === 'calcudokuGrid' || meta.family === 'schulteGrid' || meta.family === 'sumpleteGrid') && (
        <g>
          {/* Chunky tilted 3×3 beveled grid reminiscent of Cross-Math / KenKen */}
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => {
              const x = 14 + c * 31;
              const y = 14 + r * 31;
              const highlight = (r + c) % 2 === 0;
              const strong = r === 0 && c === 0;
              return (
                <g key={`${r}-${c}`}>
                  <rect x={x + 4} y={y + 5} width="26" height="26" rx="6" fill="#020617" fillOpacity="0.6" />
                  <rect
                    x={x}
                    y={y}
                    width="26"
                    height="26"
                    rx="6"
                    fill={strong ? '#F8FAFC' : accent}
                    fillOpacity={strong ? 0.78 : highlight ? 0.48 : 0.22}
                    stroke="#F8FAFC"
                    strokeOpacity={strong ? 0.7 : 0.25}
                    strokeWidth="1.3"
                  />
                </g>
              );
            })
          )}
          {meta.family === 'calcudokuGrid' && (
            <path
              d="M14 44H74V104"
              stroke="#F8FAFC"
              strokeOpacity="0.82"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {meta.family === 'sumpleteGrid' && (
            <path d="M21 21L33 33M33 21L21 33" stroke="#060B14" strokeWidth="3" strokeLinecap="round" />
          )}
        </g>
      )}

      {meta.family === 'raindrops' && (
        <g>
          <path
            d="M48 16C48 16 26 42 26 60A22 22 0 0 0 70 60C70 42 48 16 48 16Z"
            fill="#020617"
            fillOpacity="0.52"
            transform="translate(5 6)"
          />
          <path
            d="M48 16C48 16 26 42 26 60A22 22 0 0 0 70 60C70 42 48 16 48 16Z"
            fill={accent}
            fillOpacity="0.55"
            stroke="#F8FAFC"
            strokeOpacity="0.5"
            strokeWidth="2"
          />
          <path d="M38 62A10 10 0 0 0 47 72" stroke="#F8FAFC" strokeOpacity="0.85" strokeWidth="3" strokeLinecap="round" />
          <path
            d="M90 38C90 38 76 55 76 66A14 14 0 0 0 104 66C104 55 90 38 90 38Z"
            fill={accent}
            fillOpacity="0.34"
            stroke={accent}
            strokeWidth="2"
          />
          <circle cx="92" cy="96" r="10" fill="#FDE68A" fillOpacity="0.72" />
        </g>
      )}

      {meta.family === 'arithmetic' && (
        <g>
          <rect x="23" y="24" width="84" height="84" rx="22" fill="#020617" fillOpacity="0.58" />
          <rect x="18" y="18" width="84" height="84" rx="22" fill={accent} fillOpacity="0.22" stroke={accent} strokeOpacity="0.65" strokeWidth="2.4" />
          <path
            d="M66 18L36 62H60L54 102L88 54H64L66 18Z"
            fill="#020617"
            fillOpacity="0.58"
            transform="translate(4 5)"
          />
          <path
            d="M66 18L36 62H60L54 102L88 54H64L66 18Z"
            fill={accent}
            fillOpacity="0.72"
            stroke="#F8FAFC"
            strokeOpacity="0.78"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
      )}

      {meta.family === 'eye' && (
        <g>
          <path
            d="M12 60C28 32 92 32 108 60C92 88 28 88 12 60Z"
            fill="#020617"
            fillOpacity="0.55"
            transform="translate(4 5)"
          />
          <path
            d="M12 60C28 32 92 32 108 60C92 88 28 88 12 60Z"
            fill={accent}
            fillOpacity="0.28"
            stroke={accent}
            strokeOpacity={strokeMain}
            strokeWidth="3.2"
          />
          <circle cx="60" cy="60" r="19" fill={accent} fillOpacity="0.62" stroke="#F8FAFC" strokeOpacity="0.72" strokeWidth="2.2" />
          <circle cx="60" cy="60" r="7.5" fill="#060B14" />
          <circle cx="54.5" cy="54.5" r="3.4" fill="#F8FAFC" fillOpacity="0.95" />
        </g>
      )}

      {meta.family === 'wave' && (
        <g>
          <path
            d="M10 82Q34 26 56 62T110 28"
            stroke="#020617"
            strokeOpacity="0.55"
            strokeWidth="8"
            strokeLinecap="round"
            transform="translate(3 5)"
          />
          <path d="M10 82Q34 26 56 62T110 28" stroke={accent} strokeWidth="6" strokeLinecap="round" />
          <circle cx="32" cy="48" r="7" fill="#F8FAFC" fillOpacity="0.88" />
          <circle cx="56" cy="62" r="7" fill={accent} />
          <circle cx="96" cy="36" r="8" fill="#FDE68A" fillOpacity="0.88" />
        </g>
      )}

      {meta.family === 'operators' && (
        <g>
          <circle cx="38" cy="39" r="18" fill="#020617" fillOpacity="0.54" />
          <circle cx="34" cy="34" r="18" fill={accent} fillOpacity="0.48" stroke={accent} strokeWidth="2.2" />
          <path d="M26 34H42M34 26V42" stroke="#F8FAFC" strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="88" cy="45" r="16" fill="#020617" fillOpacity="0.54" />
          <circle cx="84" cy="40" r="16" fill="#F8FAFC" fillOpacity="0.22" stroke={accent} strokeWidth="2.2" />
          <path d="M77 40H91" stroke="#F8FAFC" strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="50" cy="91" r="17" fill="#020617" fillOpacity="0.54" />
          <circle cx="46" cy="86" r="17" fill="#F8FAFC" fillOpacity="0.2" stroke="#F8FAFC" strokeOpacity="0.55" strokeWidth="2" />
          <path d="M40 80L52 92M52 80L40 92" stroke={accent} strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="93" cy="92" r="14" fill="#020617" fillOpacity="0.54" />
          <circle cx="90" cy="88" r="14" fill={accent} fillOpacity="0.78" stroke="#F8FAFC" strokeOpacity="0.45" strokeWidth="1.5" />
          <path d="M84 88H96" stroke="#060B14" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}

      {meta.family === 'gauge' && (
        <g>
          <circle cx="64" cy="67" r="40" fill="#020617" fillOpacity="0.52" />
          <circle cx="60" cy="62" r="40" fill={accent} fillOpacity="0.22" stroke={accent} strokeWidth="5" strokeDasharray="165 95" strokeLinecap="round" />
          <circle cx="60" cy="62" r="26" stroke="#F8FAFC" strokeOpacity="0.34" strokeWidth="2.2" />
          <path d="M60 62L88 36" stroke="#F8FAFC" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="60" cy="62" r="7.5" fill={accent} stroke="#F8FAFC" strokeOpacity="0.7" strokeWidth="2" />
        </g>
      )}

      {meta.family === 'parabola' && (
        <g>
          <path d="M14 90H106M60 16V104" stroke="#F8FAFC" strokeOpacity="0.38" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M18 22Q60 120 102 22" stroke="#020617" strokeOpacity="0.6" strokeWidth="8.5" strokeLinecap="round" transform="translate(3 5)" />
          <path d="M18 22Q60 120 102 22" stroke={accent} strokeWidth="6.5" strokeLinecap="round" />
          <circle cx="38" cy="59" r="5.5" fill="#F8FAFC" />
          <circle cx="82" cy="59" r="5.5" fill="#F8FAFC" />
          <circle cx="60" cy="71" r="7" fill={accent} stroke="#F8FAFC" strokeOpacity="0.75" strokeWidth="1.8" />
        </g>
      )}

      {meta.family === 'fraction' && (
        <g>
          <path d="M24 96L96 24" stroke="#020617" strokeOpacity="0.56" strokeWidth="9.5" strokeLinecap="round" transform="translate(4 5)" />
          <path d="M24 96L96 24" stroke="#F8FAFC" strokeOpacity="0.94" strokeWidth="7.5" strokeLinecap="round" />
          <circle cx="40" cy="41" r="18" fill="#020617" fillOpacity="0.52" />
          <circle cx="36" cy="36" r="18" fill={accent} fillOpacity="0.56" stroke={accent} strokeWidth="2.6" />
          <circle cx="88" cy="89" r="18" fill="#020617" fillOpacity="0.52" />
          <circle cx="84" cy="84" r="18" fill={accent} fillOpacity="0.82" stroke="#F8FAFC" strokeOpacity="0.68" strokeWidth="2.2" />
        </g>
      )}

      {meta.family === 'binary' && (
        <g>
          <rect x="20" y="25" width="22" height="32" rx="8" fill="#020617" fillOpacity="0.56" />
          <rect x="16" y="20" width="22" height="32" rx="8" fill={accent} fillOpacity="0.62" stroke="#F8FAFC" strokeOpacity="0.45" strokeWidth="1.6" />
          <text x="27" y="42" textAnchor="middle" fill="#060B14" fontSize="18" fontWeight="900" fontFamily="ui-monospace, monospace">1</text>

          <rect x="50" y="25" width="54" height="32" rx="8" fill="#020617" fillOpacity="0.56" />
          <rect x="46" y="20" width="54" height="32" rx="8" fill={accent} fillOpacity="0.28" stroke={accent} strokeWidth="2.2" />
          <text x="73" y="42" textAnchor="middle" fill="#F8FAFC" fillOpacity="0.9" fontSize="18" fontWeight="900" fontFamily="ui-monospace, monospace">01</text>

          <rect x="20" y="67" width="54" height="32" rx="8" fill="#020617" fillOpacity="0.56" />
          <rect x="16" y="62" width="54" height="32" rx="8" fill="#F8FAFC" fillOpacity="0.86" />
          <text x="43" y="84" textAnchor="middle" fill="#060B14" fontSize="18" fontWeight="900" fontFamily="ui-monospace, monospace">10</text>

          <rect x="82" y="67" width="22" height="32" rx="8" fill="#020617" fillOpacity="0.56" />
          <rect x="78" y="62" width="22" height="32" rx="8" fill={accent} fillOpacity="0.78" />
          <text x="89" y="84" textAnchor="middle" fill="#060B14" fontSize="18" fontWeight="900" fontFamily="ui-monospace, monospace">0</text>
        </g>
      )}

      {meta.family === 'primeTree' && (
        <g>
          <path d="M60 28L30 82M60 28L90 82" stroke="#F8FAFC" strokeOpacity="0.45" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="60" cy="28" r="16" fill={accent} fillOpacity="0.65" stroke="#F8FAFC" strokeOpacity="0.5" strokeWidth="2" />
          <circle cx="30" cy="82" r="15" fill={accent} fillOpacity="0.34" stroke={accent} strokeWidth="2.5" />
          <circle cx="90" cy="82" r="15" fill="#FDE68A" fillOpacity="0.85" />
          <text x="60" y="34" textAnchor="middle" fill="#060B14" fontSize="14" fontWeight="900" fontFamily="ui-monospace, monospace">12</text>
          <text x="30" y="88" textAnchor="middle" fill="#F8FAFC" fontSize="14" fontWeight="900" fontFamily="ui-monospace, monospace">3</text>
          <text x="90" y="88" textAnchor="middle" fill="#060B14" fontSize="14" fontWeight="900" fontFamily="ui-monospace, monospace">4</text>
        </g>
      )}

      {meta.family === 'flashBolt' && (
        <g>
          <rect x="14" y="24" width="92" height="72" rx="16" fill={accent} fillOpacity="0.2" stroke={accent} strokeWidth="2.5" />
          <path d="M66 30L42 62H58L52 90L78 56H62L66 30Z" fill="#F8FAFC" fillOpacity="0.88" />
        </g>
      )}

      {meta.family === 'mathlerTiles' && (
        <g>
          <rect x="12" y="24" width="28" height="32" rx="7" fill={accent} fillOpacity="0.85" />
          <rect x="46" y="24" width="28" height="32" rx="7" fill="#F8FAFC" fillOpacity="0.22" stroke="#F8FAFC" strokeOpacity="0.5" strokeWidth="1.5" />
          <rect x="80" y="24" width="28" height="32" rx="7" fill="#020617" fillOpacity="0.55" stroke={accent} strokeOpacity="0.45" strokeWidth="1.5" />
          <rect x="12" y="64" width="28" height="32" rx="7" fill="#020617" fillOpacity="0.55" stroke={accent} strokeOpacity="0.45" strokeWidth="1.5" />
          <rect x="46" y="64" width="28" height="32" rx="7" fill="#FDE68A" fillOpacity="0.82" />
          <rect x="80" y="64" width="28" height="32" rx="7" fill={accent} fillOpacity="0.52" />
        </g>
      )}

      {meta.family === 'scale' && (
        <g>
          <path d="M60 22V94M36 94H84M22 40H98" stroke="#F8FAFC" strokeOpacity="0.8" strokeWidth="5" strokeLinecap="round" />
          <path d="M22 40L10 68H34L22 40Z" fill={accent} fillOpacity="0.45" stroke={accent} strokeWidth="2" />
          <path d="M98 40L86 68H110L98 40Z" fill={accent} fillOpacity="0.72" stroke="#F8FAFC" strokeOpacity="0.55" strokeWidth="2" />
          <circle cx="60" cy="22" r="8" fill={accent} />
        </g>
      )}

      {meta.family === 'angleGeo' && (
        <g>
          <path d="M18 96H104M18 96L86 22" stroke="#F8FAFC" strokeOpacity="0.85" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M18 96L104 96L86 22Z" fill={accent} fillOpacity="0.22" />
          <path d="M58 96A40 40 0 0 0 46 65" stroke={accent} strokeWidth="6" strokeLinecap="round" />
          <circle cx="18" cy="96" r="7" fill={accent} />
        </g>
      )}

      {meta.family === 'memoryRings' && (
        <g>
          <circle cx="60" cy="60" r="44" stroke={accent} strokeOpacity="0.34" strokeWidth="4" />
          <circle cx="60" cy="60" r="30" stroke={accent} strokeOpacity="0.62" strokeWidth="5" />
          <circle cx="60" cy="60" r="16" fill={accent} fillOpacity="0.58" stroke="#F8FAFC" strokeOpacity="0.7" strokeWidth="2" />
          <rect x="74" y="18" width="22" height="28" rx="6" fill="#F8FAFC" fillOpacity="0.2" stroke="#F8FAFC" strokeOpacity="0.55" strokeWidth="1.5" />
        </g>
      )}
    </svg>
  );
}
