import type { ReactNode } from 'react';

// Landing illustrations (PM0.4-S51, D-225): abstract line drawings in the Logo A palette. Charcoal
// lines (--foreground), green highlights (--primary; emerald in dark mode), gold (--highlight) only
// for milestone dots, which sit on the page surface, never on a green fill (D-219). Lines stay 2 px
// at any size (non-scaling stroke). Decorative: hidden from assistive tech. Loaded with the landing
// page only (S52).

const INK = 'var(--foreground)';
const GREEN = 'var(--primary)';
const GOLD = 'var(--highlight)';
const GROUND = 'var(--border)';

function Frame({ className, children }: { className?: string | undefined; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 320 180"
      className={className}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke={INK}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const line = { vectorEffect: 'non-scaling-stroke' } as const;

/** Seed to tree: growth by stages, with a milestone at the top (D-225). */
export function SeedToTree({ className }: { className?: string }) {
  return (
    <Frame className={className}>
      <path {...line} d="M12 160 H308" stroke={GROUND} />
      {/* The path of progress runs above every plant, never across the leaves. */}
      <path
        {...line}
        d="M30 136 C70 128 110 120 150 98 S226 44 262 30"
        stroke={GREEN}
        strokeDasharray="2 7"
      />
      <ellipse {...line} cx="30" cy="154" rx="8" ry="5" />
      <path {...line} d="M105 160 V140 M105 146 C97 140 90 140 87 132 C97 131 103 136 105 144" />
      <path
        {...line}
        d="M105 143 C111 135 119 132 124 126 C118 136 112 141 105 143"
        stroke={GREEN}
      />
      <path {...line} d="M185 160 V112" />
      <path
        {...line}
        d="M185 128 C170 125 163 113 166 101 C179 104 186 114 185 128 M185 121 C197 114 207 103 205 91 C191 94 184 107 185 121"
        stroke={GREEN}
      />
      <path {...line} d="M270 160 V96 M270 112 L256 98 M270 104 L285 89" />
      <circle {...line} cx="270" cy="72" r="26" stroke={GREEN} />
      <circle cx="262" cy="30" r="5" fill={GOLD} stroke="none" />
    </Frame>
  );
}

/** Sketch to prototype: a rough idea becomes a working product (D-225). */
export function SketchToPrototype({ className }: { className?: string }) {
  return (
    <Frame className={className}>
      <path {...line} d="M12 160 H308" stroke={GROUND} />
      {/* The sketch: a dashed outline with rough marks. */}
      <rect {...line} x="28" y="58" width="92" height="82" rx="6" strokeDasharray="5 6" />
      <circle {...line} cx="56" cy="86" r="11" />
      <path {...line} d="M76 82 H104 M76 94 H98 M42 116 C58 110 74 122 104 114" />
      {/* Moving forward. */}
      <path {...line} d="M134 100 H182" stroke={GREEN} strokeDasharray="2 7" />
      <path {...line} d="M176 92 L186 100 L176 108" stroke={GREEN} />
      {/* The prototype: a solid device with a working element. */}
      <rect {...line} x="200" y="46" width="86" height="106" rx="12" />
      <path {...line} d="M216 66 H270" />
      <rect {...line} x="216" y="80" width="54" height="30" rx="4" stroke={GREEN} />
      <path {...line} d="M216 124 H252 M216 136 H240" />
      <circle cx="296" cy="40" r="5" fill={GOLD} stroke="none" />
    </Frame>
  );
}

/** Connected nodes: people and ideas linking up, around one active project (D-225). */
export function ConnectedNodes({ className }: { className?: string }) {
  const nodes: [number, number][] = [
    [60, 60],
    [56, 132],
    [124, 34],
    [130, 150],
    [222, 46],
    [246, 128],
  ];
  return (
    <Frame className={className}>
      {nodes.map(([x, y]) => (
        <path key={`l${x}`} {...line} d={`M160 92 L${x} ${y}`} stroke={GREEN} />
      ))}
      <path {...line} d="M246 128 L282 80" strokeDasharray="2 7" />
      <path {...line} d="M60 60 L124 34 M56 132 L130 150 M222 46 L246 128" strokeDasharray="2 7" />
      {nodes.map(([x, y]) => (
        <circle key={`n${x}`} {...line} cx={x} cy={y} r="11" fill="var(--background)" />
      ))}
      <circle {...line} cx="160" cy="92" r="20" stroke={GREEN} fill="var(--background)" />
      <circle {...line} cx="160" cy="92" r="7" stroke={GREEN} />
      <circle cx="288" cy="74" r="5" fill={GOLD} stroke="none" />
    </Frame>
  );
}
