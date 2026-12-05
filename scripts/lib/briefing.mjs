import { chamferPath, cornerBrackets, signalBar } from './geometry.mjs';
import { dryBrushSweep } from './ink.mjs';
import { createRng, randRange } from './rng.mjs';
import { wrapSvg } from './svg.mjs';
import { renderMonoText, renderOutlinedText, wrapText } from './text.mjs';

const BRIEFING_COPY =
  'Dual-track student: BS in Data Science at IIT Madras and Computer Science at BPPIMT. ' +
  'I build deterministic, fail-closed software - verification gates, acoustic signal pipelines ' +
  'and digital twins - where the maths has to hold up in production.';

export function buildBriefingSvg(tokens, config) {
  const C = tokens.colors;
  const W = 1200;
  const H = 380;
  const audit = [];

  const frame = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 24, 24)}" fill="${C.BONE}" stroke="${C.PAPER_LINE}" stroke-width="1"/>`;
  const defs = `<clipPath id="briefing-clip"><path d="${chamferPath(0, 0, W, H, 24, 24)}"/></clipPath>`;

  // Faint ghost "01" behind content in PAPER-LINE
  const ghost = renderOutlinedText('displayBlack', '01', 64, 340, 340, {
    fill: C.PAPER_LINE,
    fillOpacity: 0.45,
    letterSpacingEm: 0.02,
  });

  // Left paragraph x=72..700, 30px NAVY text, greedy-wrapped, max 5 lines
  const leftAudit = Object.assign(audit, { bg: C.BONE, container: { x: 40, y: 24, w: 685, h: H - 48 } });
  const topLabel = renderMonoText('// DOSSIER_SUMMARY · INDIA (IST)', 72, 64, 16, {
    fontKey: 'monoMedium',
    fill: C.MUTE_BONE,
    letterSpacingEm: 0.14,
    audit: leftAudit,
  });

  const accentBar = signalBar(72, 80, 64, 6, C.SIGNAL_BONE, 6);

  const lines = wrapText('displayExtraBold', BRIEFING_COPY, 32, 628, 0.025).slice(0, 5);
  const lineNodes = [];
  let lineY = 134;
  const lineHeight = 42;
  for (const line of lines) {
    const out = renderOutlinedText('displayExtraBold', line, 72, lineY, 32, {
      fill: C.NAVY,
      letterSpacingEm: 0.025,
      precision: 0,
      audit: leftAudit,
    });
    lineNodes.push(out.xml);
    lineY += lineHeight;
  }

  // Subtle registration ticks bottom-left
  const bottomTag = renderMonoText('FOCUS // LINEAR ALGEBRA · VERIFICATION · ACOUSTIC SIGNAL', 72, 332, 16, {
    fontKey: 'monoBold',
    fill: C.MUTE_BONE,
    letterSpacingEm: 0.08,
    audit: leftAudit,
  });

  // Dotted vertical separator between text & medallion
  const divider = `<line x1="742" y1="54" x2="742" y2="${H - 54}" stroke="${C.PAPER_LINE}" stroke-width="1.5" stroke-dasharray="4 6"/>`;

  // Right medallion centered around (920, 190), r=120
  const mx = 920;
  const my = 190;
  const mr = 120;
  const rng = createRng(`${config.username || 'narayan-nkj'}-briefing-medallion`);

  // Ink-bleed sweeps around medallion edge (pure vector)
  const inkBleed1 = dryBrushSweep({
    seed: `${config.username || 'narayan-nkj'}-medallion-ink-1`,
    p0: { x: mx - 148, y: my + 82 },
    p1: { x: mx - 60, y: my + 126 },
    p2: { x: mx + 60, y: my + 116 },
    p3: { x: mx + 148, y: my + 62 },
    color: C.INK,
    strokeCount: 38,
    spread: 26,
    splatterCount: 16,
    minOpacity: 0.06,
    maxOpacity: 0.16,
  });

  // Short crisp ink splatter droplets around medallion top-right
  const splats = [];
  for (let i = 0; i < 14; i++) {
    const ang = randRange(rng, -Math.PI * 0.45, Math.PI * 0.35);
    const dist = randRange(rng, mr - 6, mr + 24);
    const sx = mx + Math.cos(ang) * dist;
    const sy = my + Math.sin(ang) * dist;
    const sr = randRange(rng, 1.2, 4.2);
    splats.push(`<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${sr.toFixed(1)}" fill="${C.INK}" fill-opacity="${randRange(rng, 0.12, 0.32).toFixed(2)}"/>`);
  }

  // Medallion core + white concentric sonar arcs + gold outer ring
  const medallionParts = [
    inkBleed1,
    splats.join(''),
    `<circle cx="${mx}" cy="${my}" r="${mr}" fill="none" stroke="${C.GOLD}" stroke-width="1.5"/>`,
    `<circle cx="${mx}" cy="${my}" r="${mr - 12}" fill="${C.INK}"/>`,
    `<circle cx="${mx}" cy="${my}" r="84" fill="none" stroke="${C.BONE}" stroke-width="1" stroke-opacity="0.35" stroke-dasharray="140 24 90 18"/>`,
    `<circle cx="${mx}" cy="${my}" r="60" fill="none" stroke="${C.BONE}" stroke-width="1.2" stroke-opacity="0.58" stroke-dasharray="110 18 70 14"/>`,
    `<circle cx="${mx}" cy="${my}" r="36" fill="none" stroke="${C.BONE}" stroke-width="1.2" stroke-opacity="0.82"/>`,
    `<line x1="${mx - 96}" y1="${my}" x2="${mx + 96}" y2="${my}" stroke="${C.BONE}" stroke-width="1" stroke-opacity="0.22"/>`,
    `<line x1="${mx}" y1="${my - 96}" x2="${mx}" y2="${my + 96}" stroke="${C.BONE}" stroke-width="1" stroke-opacity="0.22"/>`,
    `<circle cx="${mx}" cy="${my}" r="6" fill="${C.SIGNAL}"/>`,
    `<circle cx="${mx + 42}" cy="${my - 42}" r="3.5" fill="${C.GOLD}"/>`,
  ];

  // Vertical rotated mono text "SONAR · VERIFY · DEPLOY" alongside at x=1092
  // Placed inside transform group so rotated text sits vertically along x=1092, y=190
  const vertCaption = renderMonoText('SONAR · VERIFY · DEPLOY', 0, 0, 16, {
    fontKey: 'monoBold',
    fill: C.MUTE_BONE,
    letterSpacingEm: 0.14,
    align: 'center',
  });
  const vertW = vertCaption.metrics.advanceWidth;
  // Record rotated bounding box in audit manually: center (1092, 190), width ~16, height ~vertW
  audit.push({
    text: 'SONAR · VERIFY · DEPLOY',
    fontKey: 'monoBold',
    fontSize: 16,
    kind: 'live-text',
    fg: C.MUTE_BONE,
    bg: C.BONE,
    container: { x: 760, y: 24, w: W - 760, h: H - 48 },
    box: { x: 1084, y: 190 - vertW / 2, w: 16, h: vertW },
  });

  const vertGroup = `<g transform="translate(1092, ${my}) rotate(-90)">${vertCaption.xml}</g>`;

  const brackets = cornerBrackets(W, H, C.MUTE_BONE, { size: 24, inset: 16, strokeWidth: 1.5, opacity: 0.65 });

  const body = [
    frame,
    `<g clip-path="url(#briefing-clip)">`,
    ghost.xml,
    topLabel.xml,
    accentBar,
    lineNodes.join(''),
    bottomTag.xml,
    divider,
    medallionParts.join(''),
    vertGroup,
    `</g>`,
    brackets,
  ].join('');

  return {
    filename: 'briefing.svg',
    svg: wrapSvg(W, H, body, { defs }),
    audit,
  };
}
