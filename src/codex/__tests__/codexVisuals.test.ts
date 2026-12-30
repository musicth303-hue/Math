// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readdirSync, readFileSync, statSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BACKDROP_CROSS_BLEND_MS,
  BACKDROP_FLIP_PULSE_MS,
  BACKDROP_ZONES,
  CODEX_DOMAINS,
  CodexBackdrop,
  CodexCardView,
  CodexGallery,
  RARITY_GLYPHS,
  TILT_MAX_GRID_DEG,
  TILT_MAX_HERO_DEG,
  WILL_CHANGE_RELEASE_MS,
  clampTiltAngle,
  computeBackdropBlend,
  computeBackdropDpr,
} from '../index';
import { selectCardMotifKey } from '../CodexCardView';

function getCodexRoot(): string {
  const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
  return resolve(cwd, 'src/codex');
}

function readCodexFile(relPath: string): string {
  return readFileSync(resolve(getCodexRoot(), relPath), 'utf8');
}

function listProductionCodexFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === '__tests__') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...listProductionCodexFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe('codexVisuals — pure helpers & constants', () => {
  it('exports visual components through barrel index', () => {
    expect(typeof CodexBackdrop).toBe('function');
    expect(typeof CodexCardView).toBe('function');
    expect(typeof CodexGallery).toBe('function');
  });

  it('caps DPR at 1.5 and forces 1.0 in ECO mode', () => {
    expect(computeBackdropDpr(1, false)).toBe(1);
    expect(computeBackdropDpr(1.25, false)).toBe(1.25);
    expect(computeBackdropDpr(1.5, false)).toBe(1.5);
    expect(computeBackdropDpr(2, false)).toBe(1.5);
    expect(computeBackdropDpr(3.5, false)).toBe(1.5);
    expect(computeBackdropDpr(0, false)).toBe(1);
    expect(computeBackdropDpr(Number.NaN, false)).toBe(1);
    expect(computeBackdropDpr(2.5, true)).toBe(1);
    expect(computeBackdropDpr(1.5, true)).toBe(1);
  });

  it('covers all 7 Codex domains plus axiom_shop in backdrop zones', () => {
    expect(BACKDROP_ZONES).toHaveLength(8);
    for (const domain of CODEX_DOMAINS) {
      expect(BACKDROP_ZONES).toContain(domain.id);
    }
    expect(BACKDROP_ZONES).toContain('axiom_shop');
  });

  it('uses exact timing constants for cross-blend, flip pulse, and will-change release', () => {
    expect(BACKDROP_CROSS_BLEND_MS).toBe(480);
    expect(BACKDROP_FLIP_PULSE_MS).toBe(280);
    expect(WILL_CHANGE_RELEASE_MS).toBe(280);
    expect(computeBackdropBlend(0, 480)).toBe(0);
    expect(computeBackdropBlend(240, 480)).toBeGreaterThan(0.4);
    expect(computeBackdropBlend(240, 480)).toBeLessThan(0.6);
    expect(computeBackdropBlend(480, 480)).toBe(1);
    expect(computeBackdropBlend(900, 480)).toBe(1);
  });

  it('clamps GPU tilt angles to ±7° (grid) and ±11° (hero)', () => {
    expect(TILT_MAX_GRID_DEG).toBe(7);
    expect(TILT_MAX_HERO_DEG).toBe(11);
    expect(clampTiltAngle(12, 'grid')).toBe(7);
    expect(clampTiltAngle(-15, 'grid')).toBe(-7);
    expect(clampTiltAngle(3.5, 'grid')).toBe(3.5);
    expect(clampTiltAngle(25, 'hero')).toBe(11);
    expect(clampTiltAngle(-25, 'hero')).toBe(-11);
    expect(clampTiltAngle(Number.NaN, 'grid')).toBe(0);
  });

  it('maps each rarity to a distinct shape glyph independent of color', () => {
    expect(RARITY_GLYPHS).toEqual({
      common: '●',
      rare: '◆',
      epic: '◈',
      mythic: '✦',
    });
    expect(new Set(Object.values(RARITY_GLYPHS)).size).toBe(4);
  });

  it('assigns 8 distinct SVG motifs within each Codex domain', () => {
    for (const domain of CODEX_DOMAINS) {
      const motifs = new Set<string>();
      for (let num = 1; num <= 8; num++) {
        motifs.add(selectCardMotifKey(domain.id, num, `${domain.id}_0${num}`));
      }
      expect(motifs.size, `domain ${domain.id} should have 8 distinct motifs`).toBe(8);
    }
    expect(selectCardMotifKey('arithmetic', 1, 'arithmetic_01')).not.toBe(
      selectCardMotifKey('arithmetic', 2, 'arithmetic_02')
    );
  });
});

describe('codexVisuals — static safety audit across src/codex/', () => {
  const prodFiles = listProductionCodexFiles(getCodexRoot());

  it('finds zero forbidden patterns across every production file in src/codex/', () => {
    expect(prodFiles.length).toBeGreaterThanOrEqual(8);
    const forbidden: readonly { label: string; pattern: RegExp }[] = [
      { label: 'shadowBlur', pattern: new RegExp('shadow' + 'Blur') },
      { label: 'touch-none', pattern: new RegExp('touch-' + 'none') },
      { label: 'preventDefault', pattern: new RegExp('prevent' + 'Default') },
      { label: 'legendary', pattern: new RegExp("'legen" + "dary'") },
      { label: 'eval(', pattern: new RegExp('\\beval\\s*\\(') },
      { label: 'new Function', pattern: new RegExp('new\\s+' + 'Function\\b') },
      {
        label: 'static SVG id="..."',
        pattern: new RegExp(
          '<(?:svg|linearGradient|radialGradient|clipPath|mask|filter|pattern)\\b[^>]*\\bid\\s*=\\s*["\']'
        ),
      },
    ];

    for (const filePath of prodFiles) {
      const content = readFileSync(filePath, 'utf8');
      for (const rule of forbidden) {
        expect(rule.pattern.test(content), `${filePath} matched forbidden ${rule.label}`).toBe(
          false
        );
      }
    }
  });

  it('keeps codexTheme.css strictly scoped under .mr-codex-root with DR10 tokens', () => {
    const css = readCodexFile('codexTheme.css');
    const requiredTokens = [
      '.mr-codex-root',
      '--bg-void: #0B0D11',
      '--bg-canvas: #0E1117',
      '--surface-1: #141821',
      '--surface-2: #1B202C',
      '--surface-3: #222836',
      'rgba(20, 24, 33, 0.78)',
      '--ink-primary: #ECEAE4',
      '--ink-secondary: #B5B9C4',
      '--ink-muted: #8E96A6',
      '--ink-muted-alt: #969EAE',
      '--rarity-common: #A8B0BC',
      '--rarity-rare: #9CC2DC',
      '--rarity-epic: #D8BF8E',
      '--rarity-mythic: #E8BC7A',
      '--mythic-platinum: #E6E8ED',
      '--signal-orange: #E07A54',
      '--state-success: #8FC4A8',
      '--state-error: #EC8B7A',
      '135deg',
      '14px',
      '9px',
      'tabular-nums',
      'line-height: 1.4',
      'padding-block: 1px',
      '26px minmax(96px, 1fr) auto',
      'content-visibility: auto',
      'prefers-reduced-motion',
      'prefers-reduced-transparency',
      'translate3d',
    ];
    for (const token of requiredTokens) {
      expect(css, `missing token ${token}`).toContain(token);
    }

    // Verify no translucent rgba() on text color declarations
    expect(css).not.toMatch(/(?:^|[;\s])color\s*:\s*rgba\(/m);
  });

  it('enforces DPR 1.5, alpha:false, no gradient APIs, and lifecycle guards in CodexBackdrop.tsx', () => {
    const src = readCodexFile('CodexBackdrop.tsx');
    expect(src).toContain('alpha: false');
    expect(src).toContain('1.5');
    expect(src).toContain("position: 'fixed'");
    expect(src).toContain('zIndex: -10');
    expect(src).toContain("pointerEvents: 'none'");
    expect(src).toContain('document.hidden');
    expect(src).toContain('prefers-reduced-motion');
    expect(src).toContain('axiom_shop');
    expect(src).toContain('480');
    expect(src).toContain('280');
    expect(src).not.toMatch(new RegExp('create' + 'LinearGradient'));
    expect(src).not.toMatch(new RegExp('create' + 'RadialGradient'));
  });

  it('enforces useId, passive tilt, scrollGuard, and full reset hooks in CodexCardView.tsx', () => {
    const src = readCodexFile('CodexCardView.tsx');
    expect(src).toContain('useId');
    expect(src).toContain('pointercancel');
    expect(src).toContain('pointerleave');
    expect(src).toContain('visibilitychange');
    expect(src).toContain('willChange');
    expect(src).toContain('pan-y');
    expect(src).toContain('passive: true');
    expect(src).toContain('aria-label');
    expect(src).toContain('aria-pressed');
    expect(src).toContain('48px');
  });

  it('wires backdrop, isolation, onZoneChange, and Hero Inspect in CodexGallery.tsx', () => {
    const src = readCodexFile('CodexGallery.tsx');
    expect(src).toContain('mr-codex-root');
    expect(src).toContain('CodexBackdrop');
    expect(src).toContain('onZoneChange');
    expect(src).toContain('mr-codex-grid-item');
    expect(src).toContain('variant="hero"');
  });
});
