import { chamferPath } from './geometry.mjs';
import { wrapSvg } from './svg.mjs';
import { measureText, renderMonoText } from './text.mjs';

export function buildTickerSvg(tokens, config, profileData) {
  const C = tokens.colors;
  const W = 1200;
  const H = 56;
  const audit = [];
  audit.bg = C.INK;
  audit.container = { x: 40, y: 0, w: W - 80, h: H };

  const syncDate = profileData.lastSyncDate || '2026-12-05';
  const commits = Number(profileData.totalCommits12Mo || 0).toLocaleString('en-US');
  const repos = Number(profileData.publicRepos || 0);

  const segments = [
    `LAST SYNC ${syncDate}`,
    `${commits} COMMITS / 12 MO`,
    `${repos} REPOS`,
    'IIT MADRAS',
    'BPPIMT',
    'INDIA IST',
  ];

  // Build static line (centered for reduced-motion)
  const staticStr = segments.join(' · ');
  const staticText = renderMonoText(staticStr, W / 2, 34, 18, {
    fontKey: 'monoMedium',
    fill: C.MUTE,
    letterSpacingEm: 0.06,
    align: 'center',
    className: 'ticker-static',
    audit,
  });

  // Build seamless two-copy marquee track separated by 8x8 SIGNAL squares
  const gap = 34;
  const squareSize = 8;
  let cursor = 0;
  const oneCopyParts = [];
  for (const seg of segments) {
    const m = measureText('monoMedium', seg, 18, 0.08);
    oneCopyParts.push(
      renderMonoText(seg, cursor, 34, 18, {
        fontKey: 'monoMedium',
        fill: C.MUTE,
        letterSpacingEm: 0.08,
        exactTextLength: true,
      }).xml,
    );
    cursor += m.advanceWidth + gap / 2 - squareSize / 2;
    oneCopyParts.push(
      `<rect x="${cursor.toFixed(1)}" y="24" width="${squareSize}" height="${squareSize}" fill="${C.SIGNAL}"/>`,
    );
    cursor += squareSize + gap / 2;
  }
  const loopWidth = cursor;

  const trackGroup = [
    `<g class="anim-ticker-track">`,
    `<g transform="translate(48, 0)">${oneCopyParts.join('')}</g>`,
    `<g transform="translate(${(48 + loopWidth).toFixed(1)}, 0)">${oneCopyParts.join('')}</g>`,
    `</g>`,
  ].join('');

  const defs = `<clipPath id="ticker-clip"><rect x="40" y="2" width="${W - 80}" height="${H - 4}"/></clipPath>`;
  const frame = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 20, 20)}" fill="${C.INK}" stroke="${C.LINE}" stroke-width="1"/>`;
  const sideTicks = [
    `<rect x="24" y="20" width="4" height="16" fill="${C.SIGNAL}"/>`,
    `<rect x="${W - 28}" y="20" width="4" height="16" fill="${C.LINE}"/>`,
  ].join('');

  const body = [
    frame,
    sideTicks,
    `<g clip-path="url(#ticker-clip)">${trackGroup}${staticText.xml}</g>`,
  ].join('');

  const style = `
    .ticker-static { display: none; }
    .anim-ticker-track {
      transform-box: fill-box;
      transform-origin: center;
      animation: ticker-scroll 40s linear infinite;
    }
    @keyframes ticker-scroll {
      from { transform: translateX(0px); }
      to { transform: translateX(-${loopWidth.toFixed(1)}px); }
    }
    @media (prefers-reduced-motion: reduce) {
      * { animation: none !important; }
      .anim-ticker-track { display: none; }
      .ticker-static { display: inline; }
    }
  `;

  return {
    filename: 'ticker.svg',
    svg: wrapSvg(W, H, body, { defs, style }),
    audit,
  };
}
