import { chamferPath } from './geometry.mjs';
import { wrapSvg } from './svg.mjs';
import { renderMonoText } from './text.mjs';

const BUTTON_SPECS = [
  // Project action buttons (180x48, 18px labels)
  { filename: 'btn-source.svg', label: 'SOURCE ->', style: 'dark', accent: 'SIGNAL' },
  { filename: 'btn-live.svg', label: 'LIVE ->', style: 'signal', accent: 'INK' },
  { filename: 'btn-dataset.svg', label: 'DATASET ->', style: 'dark', accent: 'GOLD' },
  { filename: 'btn-docs.svg', label: 'DOCS ->', style: 'dark', accent: 'BONE' },
  { filename: 'btn-all-repos.svg', label: 'ALL REPOS ->', style: 'dark', accent: 'SIGNAL' },
  // Comms action buttons (180x48, 18px labels)
  { filename: 'btn-portfolio.svg', label: 'PORTFOLIO', style: 'dark', accent: 'SIGNAL' },
  { filename: 'btn-linkedin.svg', label: 'LINKEDIN', style: 'dark', accent: 'GOLD' },
  { filename: 'btn-email.svg', label: 'EMAIL', style: 'signal', accent: 'INK' },
  { filename: 'btn-instagram.svg', label: 'INSTAGRAM', style: 'outlined-bone', accent: 'MUTE_BONE' },
];

export function buildButtonSvgs(tokens) {
  const C = tokens.colors;
  const W = 180;
  const H = 48;

  return BUTTON_SPECS.map((spec) => {
    const audit = [];
    const container = { x: 0, y: 0, w: W, h: H };

    let bg = C.NAVY_2;
    let border = C.LINE;
    let fg = C.BONE;
    let leftBarColor = C[spec.accent] || C.SIGNAL;

    if (spec.style === 'signal') {
      bg = C.SIGNAL;
      border = C.SIGNAL;
      fg = C.INK;
      leftBarColor = C.INK;
    } else if (spec.style === 'outlined-bone') {
      bg = C.BONE;
      border = C.MUTE_BONE;
      fg = C.MUTE_BONE;
      leftBarColor = null;
    }

    const frame = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 10, 10)}" fill="${bg}" stroke="${border}" stroke-width="${spec.style === 'outlined-bone' ? 1.5 : 1}"/>`;
    const tick = leftBarColor
      ? `<rect x="12" y="14" width="4" height="20" fill="${leftBarColor}"/>`
      : '';

    const textOut = renderMonoText(spec.label, leftBarColor ? W / 2 + 4 : W / 2, 30, 18, {
      fontKey: 'monoBold',
      fill: fg,
      letterSpacingEm: 0.08,
      align: 'center',
      paddingOverride: 8,
      audit: Object.assign(audit, { bg, container }),
    });

    const body = [frame, tick, textOut.xml].join('');
    return {
      filename: spec.filename,
      svg: wrapSvg(W, H, body),
      audit,
    };
  });
}
