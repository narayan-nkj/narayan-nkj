import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { chamferPath, cornerBrackets, dotGridPatternDef, signalBar } from './geometry.mjs';
import { dryBrushSweep } from './ink.mjs';
import { wrapSvg } from './svg.mjs';
import { FONT_PATHS, renderMonoText, renderOutlinedText, wrapText } from './text.mjs';
import { ROOT } from './tokens.mjs';

const REPO_CARDS = [
  {
    slug: 'SagaRSonaR',
    code: '01',
    title: 'S.A.G.A.R. - OCEAN-X',
    subtitle: 'SIH 2026 · PS 26057',
    desc: '14-stage sidescan-sonar pipeline for seabed anomaly detection.',
    stack: 'PYTHON · FASTAPI · PYTORCH · REACT 19 · MAPLIBRE',
  },
  {
    slug: 'claimcheck-retail-media',
    code: '02',
    title: 'CLAIMCHECK',
    subtitle: 'RETAIL MEDIA VERIFICATION GATE',
    desc: 'Fail-closed evidence gate for ad claims: ALLOW / REVIEW / BLOCK.',
    stack: 'TYPESCRIPT · NODE · EXPRESS · ROCM',
  },
  {
    slug: 'SIH26060',
    code: '03',
    title: 'NCPOR POLAR TWIN',
    subtitle: 'SIH 2026',
    desc: 'Digital twin for Maitri & Bharati stations: telemetry, alerts, logistics.',
    stack: 'REACT · VITE · NODE · MONGODB',
  },
  {
    slug: 'phantomdeps',
    code: '04',
    title: 'PHANTOMDEPS',
    subtitle: 'PRE-INSTALL AST GATE',
    desc: 'Static-AST gate that blocks hallucinated npm packages before install.',
    stack: 'TYPESCRIPT · NODE 20 · SHA-256 CHAIN',
  },
  {
    slug: 'Taskflow',
    code: '05',
    title: 'TASKFLOW',
    subtitle: 'STUDENT PRODUCTIVITY',
    desc: 'Calm deadline inspector for students, hackathons and dev workflows.',
    stack: 'REACT 18 · TYPESCRIPT · VITE',
  },
  {
    slug: 'Narayan.nkj',
    code: '06',
    title: 'PORTFOLIO SUITE',
    subtitle: 'CREATIVE DEVELOPER SHOWCASE',
    desc: 'Editorial portfolio of full-stack builds and research.',
    stack: 'HTML · CSS · TYPESCRIPT · VERCEL',
  },
];

export function buildSocialPngs(tokens, config) {
  const C = tokens.colors;
  const socialDir = path.join(ROOT, 'assets', 'social');
  fs.mkdirSync(socialDir, { recursive: true });
  const fontFiles = Object.values(FONT_PATHS);

  const outputs = [];

  // 1) Six 1280x640 social-preview PNGs
  for (const repo of REPO_CARDS) {
    const W = 1280;
    const H = 640;
    const defs = dotGridPatternDef(`soc-grid-${repo.code}`, 48, C.BONE, 0.05, 1.3);
    const frame = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 32, 32)}" fill="${C.NAVY}" stroke="${C.LINE}" stroke-width="1"/>`;
    const grid = `<rect width="${W}" height="${H}" fill="url(#soc-grid-${repo.code})"/>`;
    const ghost = renderOutlinedText('displayBlack', repo.code, 880, 560, 520, {
      fill: 'none',
      stroke: C.BONE,
      strokeWidth: 2,
      strokeOpacity: 0.07,
      letterSpacingEm: 0.02,
    });
    const sweep = dryBrushSweep({
      seed: `${config.username || 'narayan-nkj'}-social-${repo.slug}`,
      p0: { x: 20, y: 530 },
      p1: { x: 340, y: 470 },
      p2: { x: 760, y: 420 },
      p3: { x: 1120, y: 340 },
      color: C.BONE,
      strokeCount: 40,
      spread: 36,
      splatterCount: 16,
      minOpacity: 0.05,
      maxOpacity: 0.14,
    });
    const tag = renderMonoText(`// REPOSITORY · ${repo.code} · NARAYAN-NKJ/${repo.slug.toUpperCase()}`, 88, 92, 20, {
      fontKey: 'monoMedium',
      fill: C.MUTE,
      letterSpacingEm: 0.1,
    });
    const titleSz = repo.title.length > 16 ? 124 : 144;
    const title = renderOutlinedText('displayBlack', repo.title, 88, 250, titleSz, {
      fill: C.BONE,
      letterSpacingEm: 0.02,
    });
    const bar = signalBar(88, 276, 128, 10, C.SIGNAL, 10);
    const sub = renderMonoText(repo.subtitle, 88, 336, 24, {
      fontKey: 'monoBold',
      fill: C.GOLD,
      letterSpacingEm: 0.1,
    });
    const lines = wrapText('displayExtraBold', repo.desc, 38, 860, 0.02).slice(0, 2);
    const descXml = lines
      .map((ln, idx) => renderOutlinedText('displayExtraBold', ln, 88, 408 + idx * 50, 38, { fill: C.BONE, letterSpacingEm: 0.02, precision: 0 }).xml)
      .join('');
    const stackOut = renderMonoText(repo.stack, 88, 560, 20, {
      fontKey: 'monoMedium',
      fill: C.MUTE,
      letterSpacingEm: 0.1,
    });
    const brackets = cornerBrackets(W, H, C.MUTE, { size: 32, inset: 20, strokeWidth: 2, opacity: 0.7 });

    const svg = wrapSvg(W, H, [frame, grid, ghost.xml, sweep, tag.xml, title.xml, bar, sub.xml, descXml, stackOut.xml, brackets].join(''), { defs });
    const resvg = new Resvg(svg, {
      background: C.NAVY,
      fitTo: { mode: 'width', value: W },
      font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'JetBrains Mono' },
    });
    const outPath = path.join(socialDir, `${repo.slug}.png`);
    fs.writeFileSync(outPath, resvg.render().asPng());
    outputs.push(outPath);
  }

  // 2) avatar-512.png: NAVY with BONE "NKJ" monogram in chamfered frame + red notch, crisp at 40px
  const AW = 512;
  const avatarSvg = wrapSvg(
    AW,
    AW,
    [
      `<rect width="${AW}" height="${AW}" fill="${C.NAVY}"/>`,
      `<path d="${chamferPath(28, 28, AW - 56, AW - 56, 48, 48)}" fill="${C.NAVY_2}" stroke="${C.LINE}" stroke-width="6"/>`,
      `<path d="M ${AW - 120} 28 L ${AW - 28} 28 L ${AW - 28} 120 Z" fill="${C.SIGNAL}"/>`,
      `<line x1="64" y1="420" x2="176" y2="420" stroke="${C.GOLD}" stroke-width="8"/>`,
      renderOutlinedText('displayBlack', 'NKJ', AW / 2, 344, 240, {
        fill: C.BONE,
        letterSpacingEm: 0.04,
        align: 'center',
      }).xml,
    ].join(''),
  );
  const avatarResvg = new Resvg(avatarSvg, {
    background: C.NAVY,
    fitTo: { mode: 'width', value: AW },
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'JetBrains Mono' },
  });
  const avatarPath = path.join(socialDir, 'avatar-512.png');
  fs.writeFileSync(avatarPath, avatarResvg.render().asPng());
  outputs.push(avatarPath);

  return outputs;
}
