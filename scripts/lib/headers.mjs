import { chamferPath } from './geometry.mjs';
import { wrapSvg } from './svg.mjs';
import { renderMonoText, renderOutlinedText } from './text.mjs';

const SECTIONS = [
  { num: '01', title: 'BRIEFING', tag: '// BRIEFING' },
  { num: '02', title: 'LOADOUT', tag: '// LOADOUT' },
  { num: '03', title: 'MISSIONS', tag: '// MISSIONS' },
  { num: '04', title: 'TELEMETRY', tag: '// TELEMETRY' },
  { num: '05', title: 'COMMS', tag: '// COMMS' },
];

export function buildHeaderSvgs(tokens) {
  const C = tokens.colors;
  const W = 1200;
  const H = 104;

  return SECTIONS.map(({ num, title, tag }) => {
    const audit = [];
    const container = { x: 0, y: 0, w: W, h: H };
    const scopedAudit = Object.assign(audit, { bg: C.INK, container });

    const bg = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 24, 24)}" fill="${C.INK}" stroke="${C.LINE}" stroke-width="1"/>`;
    // Subtle corner tick mark top-right
    const trTick = `<path d="M ${W - 36} 12 L ${W - 12} 12 L ${W - 12} 36" fill="none" stroke="${C.LINE}" stroke-width="1"/>`;

    // Gold index "01" in 44x44 chamfered outlined square at x=72, y=22
    const idxBox = `<path d="${chamferPath(72, 22, 44, 44, 10, 10)}" fill="${C.NAVY}" stroke="${C.GOLD}" stroke-width="1.5"/>`;
    const idxText = renderMonoText(num, 94, 50, 18, {
      fontKey: 'monoBold',
      fill: C.GOLD,
      letterSpacingEm: 0.06,
      align: 'center',
      audit: Object.assign(audit, { bg: C.NAVY, container: { x: 56, y: 4, w: 76, h: 80 } }),
    });

    // Title in Big Shoulders 64px BONE
    const titlePath = renderOutlinedText('displayBlack', title, 136, 70, 64, {
      fill: C.BONE,
      letterSpacingEm: 0.03,
      audit: Object.assign(audit, { bg: C.INK, container }),
    });

    // Right-aligned tag "// BRIEFING" mono 18px MUTE
    const tagText = renderMonoText(tag, W - 72, 56, 18, {
      fontKey: 'monoMedium',
      fill: C.MUTE,
      letterSpacingEm: 0.14,
      align: 'right',
      audit: Object.assign(audit, { bg: C.INK, container }),
    });

    // Full-width 1px LINE rule with first 96px in 3px SIGNAL red
    const rule = [
      `<line x1="72" y1="86" x2="${W - 72}" y2="86" stroke="${C.LINE}" stroke-width="1"/>`,
      `<rect x="72" y="84.5" width="96" height="3" fill="${C.SIGNAL}"/>`,
      `<rect x="${W - 80}" y="83" width="8" height="6" fill="${C.GOLD}"/>`,
    ].join('');

    const body = [bg, trTick, idxBox, idxText.xml, titlePath.xml, tagText.xml, rule].join('');

    return {
      filename: `header-${num}.svg`,
      svg: wrapSvg(W, H, body),
      audit,
    };
  });
}
