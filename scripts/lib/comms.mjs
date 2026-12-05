import { chamferPath, cornerBrackets, signalBar } from './geometry.mjs';
import { dryBrushSweep } from './ink.mjs';
import { wrapSvg } from './svg.mjs';
import { renderMonoText, renderOutlinedText } from './text.mjs';

const FOOTER_QUOTE = 'The craft of engineering lies in turning mathematical beauty into dependable, unyielding reality.';

export function buildCommsSvg(tokens, config) {
  const C = tokens.colors;
  const W = 1200;
  const H = 260;
  const audit = [];
  const container = { x: 40, y: 12, w: W - 80, h: H - 24 };
  const scopedAudit = Object.assign(audit, { bg: C.BONE, container });

  const frame = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 24, 24)}" fill="${C.BONE}" stroke="${C.PAPER_LINE}" stroke-width="1"/>`;
  const ghost = renderOutlinedText('displayBlack', '05', 900, 232, 260, {
    fill: C.PAPER_LINE,
    fillOpacity: 0.45,
    letterSpacingEm: 0.02,
  });

  const tag = renderMonoText('// UPLINK_PROTOCOL · OPEN FOR RESEARCH & ENGINEERING', 72, 62, 16, {
    fontKey: 'monoBold',
    fill: C.MUTE_BONE,
    letterSpacingEm: 0.12,
    paddingOverride: 8,
    audit: scopedAudit,
  });

  const title = renderOutlinedText('displayBlack', 'OPEN CHANNEL', 72, 152, 92, {
    fill: C.NAVY,
    letterSpacingEm: 0.02,
    precision: 1,
    paddingOverride: 8,
    audit: scopedAudit,
  });

  const bar = signalBar(72, 170, 96, 8, C.SIGNAL_BONE, 8);

  const line = renderOutlinedText('displayExtraBold', "Let's build something verifiable.", 72, 218, 30, {
    fill: C.NAVY,
    letterSpacingEm: 0.02,
    precision: 0,
    paddingOverride: 8,
    audit: scopedAudit,
  });

  // Right gold/navy medallion registration badge
  const rx = 1046;
  const ry = 130;
  const emblem = [
    `<circle cx="${rx}" cy="${ry}" r="66" fill="none" stroke="${C.GOLD}" stroke-width="1.5"/>`,
    `<circle cx="${rx}" cy="${ry}" r="50" fill="none" stroke="${C.PAPER_LINE}" stroke-width="1.5" stroke-dasharray="6 4"/>`,
    `<circle cx="${rx}" cy="${ry}" r="20" fill="${C.NAVY}"/>`,
    `<circle cx="${rx}" cy="${ry}" r="5" fill="${C.SIGNAL_BONE}"/>`,
  ].join('');

  const brackets = cornerBrackets(W, H, C.MUTE_BONE, { size: 24, inset: 16, strokeWidth: 1.5, opacity: 0.6 });

  const defs = `<clipPath id="comms-clip"><path d="${chamferPath(0, 0, W, H, 24, 24)}"/></clipPath>`;
  const body = [
    frame,
    `<g clip-path="url(#comms-clip)">`,
    ghost.xml,
    tag.xml,
    title.xml,
    bar,
    line.xml,
    emblem,
    `</g>`,
    brackets,
  ].join('');

  return {
    filename: 'comms.svg',
    svg: wrapSvg(W, H, body, { defs }),
    audit,
  };
}

export function buildFooterSvg(tokens, config, profileData) {
  const C = tokens.colors;
  const W = 1200;
  const H = 160;
  const audit = [];
  const container = { x: 40, y: 12, w: W - 80, h: H - 24 };
  const scopedAudit = Object.assign(audit, { bg: C.INK, container });

  const frame = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 24, 24)}" fill="${C.INK}" stroke="${C.LINE}" stroke-width="1"/>`;
  const defs = `<clipPath id="footer-clip"><path d="${chamferPath(0, 0, W, H, 24, 24)}"/></clipPath>`;

  const sweep = dryBrushSweep({
    seed: `${config.username || 'narayan-nkj'}-footer-sweep`,
    p0: { x: 48, y: 146 },
    p1: { x: 380, y: 128 },
    p2: { x: 760, y: 150 },
    p3: { x: 1180, y: 132 },
    color: C.BONE,
    strokeCount: 40,
    spread: 30,
    splatterCount: 16,
    minOpacity: 0.04,
    maxOpacity: 0.14,
  });

  const quoteOut = renderOutlinedText('displayExtraBold', `"${FOOTER_QUOTE}"`, W / 2, 74, 28, {
    fill: C.BONE,
    letterSpacingEm: 0.02,
    precision: 0,
    align: 'center',
    paddingOverride: 10,
    audit: scopedAudit,
  });

  const syncStamp = profileData.generatedAtUtc || profileData.lastSyncDate || '2026-12-05 UTC';
  const eofOut = renderMonoText(`END OF FILE // NKJ · LAST SYNC ${syncStamp}`, W / 2, 114, 16, {
    fontKey: 'monoMedium',
    fill: C.MUTE,
    letterSpacingEm: 0.1,
    align: 'center',
    paddingOverride: 10,
    audit: scopedAudit,
  });

  const accentCorner = `<line x1="${W - 24}" y1="${H - 1}" x2="${W - 1}" y2="${H - 24}" stroke="${C.SIGNAL}" stroke-width="2"/>`;

  const body = [
    frame,
    `<g clip-path="url(#footer-clip)">`,
    sweep,
    quoteOut.xml,
    eofOut.xml,
    `</g>`,
    accentCorner,
  ].join('');

  return {
    filename: 'footer.svg',
    svg: wrapSvg(W, H, body, { defs }),
    audit,
  };
}
