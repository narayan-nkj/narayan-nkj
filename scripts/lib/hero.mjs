import { chamferPath, cornerBrackets, dotGridPatternDef, signalBar } from './geometry.mjs';
import { dryBrushSweep } from './ink.mjs';
import { wrapSvg } from './svg.mjs';
import { renderMonoText, renderOutlinedText } from './text.mjs';

export function buildHeroSvg(tokens, config, profileData) {
  const C = tokens.colors;
  const W = 1200;
  const H = 520;
  const audit = [];
  audit.bg = C.NAVY;
  audit.container = { x: 0, y: 0, w: W, h: H };

  // Radar center & radius
  const rx = 944;
  const ry = 268;
  const rr = 152;

  // Defs: dot grid, soft red glow on radar, grayscale fade for sweep wedge, radar clip
  const defs = [
    dotGridPatternDef('hero-dot-grid', 48, C.BONE, 0.05, 1.3),
    `<radialGradient id="radar-red-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${C.SIGNAL}" stop-opacity="0.18"/><stop offset="55%" stop-color="${C.SIGNAL}" stop-opacity="0.06"/><stop offset="100%" stop-color="${C.NAVY}" stop-opacity="0"/></radialGradient>`,
    `<linearGradient id="sweep-fade" gradientUnits="userSpaceOnUse" x1="${rx}" y1="${ry - rr}" x2="${rx - 130}" y2="${ry - 60}"><stop offset="0%" stop-color="${C.BONE}" stop-opacity="0.28"/><stop offset="100%" stop-color="${C.BONE}" stop-opacity="0"/></linearGradient>`,
    `<clipPath id="hero-clip"><path d="${chamferPath(0, 0, W, H, 24, 56)}"/></clipPath>`,
  ].join('');

  // Layer a: Opaque chamfered NAVY base + 48px dot grid
  const baseOutline = chamferPath(0.5, 0.5, W - 1, H - 1, 24, 56);
  const layerBase = [
    `<path d="${baseOutline}" fill="${C.NAVY}" stroke="${C.LINE}" stroke-width="1"/>`,
    `<g clip-path="url(#hero-clip)">`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#hero-dot-grid)"/>`,
  ].join('');

  // Layer b: Ghost watermark "NKJ", outlined 2px bone at 6%, ~520px tall, bleeding off right edge
  const ghost = renderOutlinedText('displayBlack', 'NKJ', 765, 488, 520, {
    fill: 'none',
    stroke: C.BONE,
    strokeWidth: 2,
    strokeOpacity: 0.06,
    letterSpacingEm: 0.02,
    audit: Object.assign([], { bg: C.NAVY, container: audit.container }),
  });
  // Push ghost separately marked decorative so bounds bleed is allowed
  audit.push({
    text: 'NKJ',
    fontKey: 'displayBlack',
    fontSize: 520,
    kind: 'outlined',
    fg: C.BONE,
    bg: C.NAVY,
    container: audit.container,
    box: ghost.box,
    decorative: true,
  });

  // Layer c: Pure-vector ink sweep from lower-left under title toward right + 1px gold hairline
  const inkSweep = dryBrushSweep({
    seed: `${config.username || 'narayan-nkj'}-hero-sweep`,
    p0: { x: -24, y: 448 },
    p1: { x: 220, y: 410 },
    p2: { x: 520, y: 365 },
    p3: { x: 825, y: 295 },
    color: C.BONE,
    strokeCount: 44,
    spread: 40,
    splatterCount: 18,
    minOpacity: 0.05,
    maxOpacity: 0.14,
  });
  const goldHairline = `<line x1="42" y1="454" x2="736" y2="352" stroke="${C.GOLD}" stroke-width="1" stroke-opacity="0.72"/>`;

  // Layer d: Left editorial block at x=72
  const leftContainer = { x: 40, y: 40, w: 675, h: H - 80 };
  const leftAudit = Object.assign(audit, { bg: C.NAVY, container: leftContainer });

  const tagSquare = `<rect x="72" y="62" width="10" height="10" fill="${C.SIGNAL}"/>`;
  const tagText = renderMonoText('// OPERATOR_FILE · NKJ', 94, 74, 20, {
    fontKey: 'monoMedium',
    fill: C.MUTE,
    letterSpacingEm: 0.14,
    audit: leftAudit,
  });

  const nameLine1 = renderOutlinedText('displayBlack', 'NARAYAN', 72, 188, 136, {
    fill: C.BONE,
    letterSpacingEm: 0.02,
    audit: leftAudit,
  });
  const nameLine2 = renderOutlinedText('displayBlack', 'KUMAR JHA', 72, 310, 136, {
    fill: C.BONE,
    letterSpacingEm: 0.02,
    audit: leftAudit,
  });

  const redBar = signalBar(72, 328, 96, 8, C.SIGNAL, 8);

  const strap = renderMonoText('ACOUSTIC INTELLIGENCE & VERIFICATION', 72, 374, 26, {
    fontKey: 'monoBold',
    fill: C.GOLD,
    letterSpacingEm: 0.04,
    audit: leftAudit,
  });

  const role = renderMonoText('BS DATA SCIENCE @ IIT MADRAS · CSE @ BPPIMT', 72, 412, 22, {
    fontKey: 'monoRegular',
    fill: C.MUTE,
    letterSpacingEm: 0.04,
    audit: leftAudit,
  });

  // Outlined chamfered chip "CLASS // SENTINEL"
  const chipLabel = 'CLASS // SENTINEL';
  const chipTextTmp = renderMonoText(chipLabel, 0, 0, 16, { fontKey: 'monoMedium', letterSpacingEm: 0.12 });
  const chipW = Math.ceil(28 + chipTextTmp.metrics.advanceWidth + 22);
  const chipContainer = { x: 72, y: 432, w: chipW, h: 36 };
  const chipPath = `<path d="${chamferPath(chipContainer.x, chipContainer.y, chipContainer.w, chipContainer.h, 10, 10)}" fill="${C.NAVY_2}" stroke="${C.LINE}" stroke-width="1"/>`;
  const chipAccent = `<rect x="${chipContainer.x + 12}" y="${chipContainer.y + 13}" width="6" height="10" fill="${C.SIGNAL}"/>`;
  const chipText = renderMonoText(chipLabel, chipContainer.x + 28, chipContainer.y + 24, 16, {
    fontKey: 'monoMedium',
    fill: C.BONE,
    letterSpacingEm: 0.12,
    audit: Object.assign(audit, { bg: C.NAVY_2, container: { x: chipContainer.x, y: chipContainer.y - 6, w: chipContainer.w, h: chipContainer.h + 12 } }),
  });

  // Top-right status chip "ONLINE · IST" (inside 40px edge margin)
  const statusLabel = 'ONLINE · IST';
  const statusTextTmp = renderMonoText(statusLabel, 0, 0, 16, { fontKey: 'monoMedium', letterSpacingEm: 0.12 });
  const statusW = Math.ceil(36 + statusTextTmp.metrics.advanceWidth + 20);
  const statusContainer = { x: W - 44 - statusW, y: 44, w: statusW, h: 34 };
  const statusChip = `<path d="${chamferPath(statusContainer.x, statusContainer.y, statusContainer.w, statusContainer.h, 10, 10)}" fill="${C.NAVY_2}" stroke="${C.LINE}" stroke-width="1"/>`;
  const statusDot = `<circle class="anim-status-dot" cx="${statusContainer.x + 20}" cy="${statusContainer.y + 17}" r="4.5" fill="${C.GOLD}"/>`;
  const statusText = renderMonoText(statusLabel, statusContainer.x + 36, statusContainer.y + 23, 16, {
    fontKey: 'monoMedium',
    fill: C.BONE,
    letterSpacingEm: 0.12,
    audit: Object.assign(audit, { bg: C.NAVY_2, container: { x: statusContainer.x, y: statusContainer.y - 8, w: statusContainer.w, h: statusContainer.h + 16 } }),
  });

  // Layer e: Radar medallion centered at (930, 260), r=170
  const radarParts = [
    `<circle cx="${rx}" cy="${ry}" r="205" fill="url(#radar-red-glow)"/>`,
    `<line x1="${rx - rr - 14}" y1="${ry}" x2="${rx + rr + 14}" y2="${ry}" stroke="${C.LINE}" stroke-width="1"/>`,
    `<line x1="${rx}" y1="${ry - rr - 14}" x2="${rx}" y2="${ry + rr + 14}" stroke="${C.LINE}" stroke-width="1"/>`,
    `<circle cx="${rx}" cy="${ry}" r="${rr + 10}" fill="none" stroke="${C.GOLD}" stroke-width="1" stroke-opacity="0.7"/>`,
  ];

  for (const rRing of [42, 85, 128, rr]) {
    radarParts.push(
      `<circle cx="${rx}" cy="${ry}" r="${rRing}" fill="none" stroke="${C.MUTE}" stroke-width="1" stroke-opacity="0.4"/>`,
    );
  }
  radarParts.push(`<circle cx="${rx}" cy="${ry}" r="4" fill="${C.SIGNAL}"/>`);

  // Tick marks every 10 deg, longer every 30 deg
  for (let deg = 0; deg < 360; deg += 10) {
    const rad = ((deg - 90) * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const r0 = rr - (isMajor ? 10 : 5);
    const r1 = rr;
    const x0 = rx + Math.cos(rad) * r0;
    const y0 = ry + Math.sin(rad) * r0;
    const x1 = rx + Math.cos(rad) * r1;
    const y1 = ry + Math.sin(rad) * r1;
    radarParts.push(
      `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${C.MUTE}" stroke-width="${isMajor ? 1.5 : 1}" stroke-opacity="${isMajor ? 0.7 : 0.4}"/>`,
    );
  }

  // Cardinal labels N / E / S / W
  const radarAudit = Object.assign(audit, { bg: C.NAVY, container: { x: 700, y: 40, w: W - 740, h: H - 80 } });
  const cardinals = [
    ['N', rx, ry - rr - 18, 'center'],
    ['S', rx, ry + rr + 29, 'center'],
    ['E', rx + rr + 20, ry + 6, 'left'],
    ['W', rx - rr - 20, ry + 6, 'right'],
  ];
  for (const [label, cx, cy, align] of cardinals) {
    radarParts.push(
      renderMonoText(label, cx, cy, 16, {
        fontKey: 'monoBold',
        fill: C.MUTE,
        letterSpacingEm: 0.08,
        align,
        audit: radarAudit,
      }).xml,
    );
  }

  // Rotating sweep wedge (50 deg trailing wedge from 0 deg back to -50 deg)
  const sweepAngleRad = (-50 * Math.PI) / 180;
  const sx1 = rx;
  const sy1 = ry - rr;
  const sx2 = rx + Math.sin(sweepAngleRad) * rr;
  const sy2 = ry - Math.cos(sweepAngleRad) * rr;
  const sweepPath = `M ${rx} ${ry} L ${sx1} ${sy1} A ${rr} ${rr} 0 0 0 ${sx2.toFixed(1)} ${sy2.toFixed(1)} Z`;
  // Note invisible symmetric circle r=rr inside .anim-radar-sweep guarantees fill-box center == (rx, ry)
  radarParts.push(
    `<g class="anim-radar-sweep"><circle cx="${rx}" cy="${ry}" r="${rr}" fill="none" stroke="none"/><path d="${sweepPath}" fill="url(#sweep-fade)"/><line x1="${rx}" y1="${ry}" x2="${rx}" y2="${ry - rr}" stroke="${C.BONE}" stroke-width="1.5" stroke-opacity="0.7"/></g>`,
  );

  // 6 contact dots with mono codenames
  const contacts = [
    { name: 'SAGAR', angle: 34, dist: 102, primary: true, align: 'left', dx: 10, dy: 5 },
    { name: 'CLAIMCHECK', angle: 118, dist: 72, primary: false, align: 'left', dx: 10, dy: 5 },
    { name: 'NCPOR', angle: 158, dist: 112, primary: false, align: 'left', dx: 10, dy: 5 },
    { name: 'PHANTOMDEPS', angle: 214, dist: 92, primary: false, align: 'right', dx: -10, dy: 5 },
    { name: 'TASKFLOW', angle: 292, dist: 68, primary: false, align: 'right', dx: -10, dy: 5 },
    { name: 'PORTFOLIO', angle: 332, dist: 108, primary: false, align: 'right', dx: -10, dy: 5 },
  ];

  contacts.forEach((c, idx) => {
    const rad = ((c.angle - 90) * Math.PI) / 180;
    const cx = rx + Math.cos(rad) * c.dist;
    const cy = ry + Math.sin(rad) * c.dist;
    const dotColor = c.primary ? C.SIGNAL : C.BONE;
    const delaySec = ((c.angle / 360) * 10).toFixed(2);
    radarParts.push(
      `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="${dotColor}"/>`,
    );
    radarParts.push(
      `<circle class="anim-contact-${idx}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="10" fill="none" stroke="${dotColor}" stroke-width="1.5" style="animation-delay:${delaySec}s"/>`,
    );
    radarParts.push(
      renderMonoText(c.name, cx + c.dx, cy + c.dy, 16, {
        fontKey: 'monoMedium',
        fill: c.primary ? C.SIGNAL : C.BONE,
        letterSpacingEm: 0.08,
        align: c.align,
        audit: radarAudit,
      }).xml,
    );
  });

  // Layer f: Corner brackets & 2px red edge along 56px bottom-right chamfer
  const hudFrame = [
    cornerBrackets(W, H, C.MUTE, { size: 28, inset: 16, strokeWidth: 1.5, opacity: 0.72, omitBottomRight: true }),
    `<line x1="${W - 56}" y1="${H - 1}" x2="${W - 1}" y2="${H - 56}" stroke="${C.SIGNAL}" stroke-width="2.5"/>`,
  ].join('');

  const body = [
    layerBase,
    ghost.xml,
    inkSweep,
    goldHairline,
    tagSquare,
    tagText.xml,
    nameLine1.xml,
    nameLine2.xml,
    redBar,
    strap.xml,
    role.xml,
    chipPath,
    chipAccent,
    chipText.xml,
    statusChip,
    statusDot,
    statusText.xml,
    radarParts.join(''),
    `</g>`,
    hudFrame,
  ].join('');

  const style = `
    .anim-radar-sweep {
      transform-box: fill-box;
      transform-origin: center;
      animation: radar-spin 10s linear infinite;
    }
    .anim-status-dot {
      transform-box: fill-box;
      transform-origin: center;
      animation: status-pulse 8s ease-in-out infinite;
    }
    [class*="anim-contact-"] {
      transform-box: fill-box;
      transform-origin: center;
      opacity: 0;
      animation: contact-flash 10s ease-out infinite;
    }
    @keyframes radar-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes status-pulse {
      0%, 100% { opacity: 0.45; transform: scale(0.92); }
      50% { opacity: 1; transform: scale(1.15); }
    }
    @keyframes contact-flash {
      0% { opacity: 0.95; transform: scale(0.7); }
      14% { opacity: 0; transform: scale(1.6); }
      100% { opacity: 0; transform: scale(1.6); }
    }
    @media (prefers-reduced-motion: reduce) {
      * { animation: none !important; }
      [class*="anim-contact-"] { opacity: 0.45 !important; }
    }
  `;

  return {
    filename: 'hero.svg',
    svg: wrapSvg(W, H, body, { defs, style }),
    audit,
  };
}
