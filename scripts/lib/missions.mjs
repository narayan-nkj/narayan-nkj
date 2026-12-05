import { chamferPath, signalBar } from './geometry.mjs';
import { createRng, randRange } from './rng.mjs';
import { wrapSvg } from './svg.mjs';
import { measureText, renderMonoText, renderOutlinedText } from './text.mjs';

const MISSIONS = [
  {
    id: '01',
    featured: true,
    title: 'S.A.G.A.R. - OCEAN-X',
    subtitle: 'SIH 2026 · PS 26057',
    status: 'FEATURED // PRIMARY',
    desc: '14-stage sidescan-sonar pipeline for seabed anomaly detection.',
    stack: ['PYTHON', 'FASTAPI', 'PYTORCH', 'REACT 19', 'MAPLIBRE'],
    metrics: [
      { value: '14', label: 'STAGES' },
      { value: 'SIDESCAN', label: 'SONAR INPUT' },
      { value: 'PS 26057', label: 'SIH PROBLEM' },
    ],
    motif: 'sagar',
  },
  {
    id: '02',
    featured: false,
    title: 'CLAIMCHECK',
    subtitle: 'RETAIL MEDIA VERIFICATION GATE',
    status: 'LIVE // VERIFIED',
    desc: 'Fail-closed evidence gate for ad claims: ALLOW / REVIEW / BLOCK.',
    stack: ['TYPESCRIPT', 'NODE', 'EXPRESS', 'ROCM'],
    motif: 'claimcheck',
  },
  {
    id: '03',
    featured: false,
    title: 'NCPOR POLAR TWIN',
    subtitle: 'SIH 2026',
    status: 'LIVE // DIGITAL TWIN',
    desc: 'Digital twin for Maitri & Bharati stations: telemetry, alerts, logistics.',
    stack: ['REACT', 'VITE', 'NODE', 'MONGODB'],
    motif: 'ncpor',
  },
  {
    id: '04',
    featured: false,
    title: 'PHANTOMDEPS',
    subtitle: 'PRE-INSTALL AST GATE',
    status: 'STATIC GATE // SHA-256',
    desc: 'Static-AST gate that blocks hallucinated npm packages before install.',
    stack: ['TYPESCRIPT', 'NODE 20', 'SHA-256 CHAIN'],
    motif: 'phantomdeps',
  },
  {
    id: '05',
    featured: false,
    title: 'TASKFLOW',
    subtitle: 'STUDENT PRODUCTIVITY',
    status: 'LIVE // WORKSPACE',
    desc: 'Calm deadline inspector for students, hackathons and dev workflows.',
    stack: ['REACT 18', 'TYPESCRIPT', 'VITE'],
    motif: 'taskflow',
  },
  {
    id: '06',
    featured: false,
    title: 'PORTFOLIO SUITE',
    subtitle: 'CREATIVE DEVELOPER SHOWCASE',
    status: 'LIVE // PRODUCTION',
    desc: 'Editorial portfolio of full-stack builds and research.',
    stack: ['HTML', 'CSS', 'TYPESCRIPT', 'VERCEL'],
    motif: 'portfolio',
  },
];

function renderChips(items, startX, y, bg, border, textColor, audit, container) {
  let cx = startX;
  const parts = [];
  for (const label of items) {
    const m = measureText('monoMedium', label, 16, 0.06);
    const chipW = Math.ceil(m.advanceWidth + 24);
    const chipH = 28;
    parts.push(
      `<path d="${chamferPath(cx, y, chipW, chipH, 6, 6)}" fill="${bg}" stroke="${border}" stroke-width="1"/>`,
    );
    parts.push(
      renderMonoText(label, cx + chipW / 2, y + 19, 16, {
        fontKey: 'monoMedium',
        fill: textColor,
        letterSpacingEm: 0.06,
        align: 'center',
        paddingOverride: 4,
        audit: Object.assign(audit, {
          bg,
          container: { x: cx, y: y - 4, w: chipW, h: chipH + 8 },
        }),
      }).xml,
    );
    cx += chipW + 10;
  }
  return parts.join('');
}

function buildSagarMotif(C, config, audit) {
  // Featured sonar monitor at x=798..1146, y=56..364
  const mx = 798;
  const my = 56;
  const mw = 348;
  const mh = 308;
  const rng = createRng(`${config.username || 'narayan-nkj'}-sagar-sonar`);

  const parts = [
    `<path d="${chamferPath(mx, my, mw, mh, 16, 16)}" fill="${C.INK}" stroke="${C.LINE}" stroke-width="1"/>`,
    renderMonoText('SONAR WATERFALL // STAGE 14', mx + 18, my + 28, 16, {
      fontKey: 'monoMedium',
      fill: C.MUTE,
      letterSpacingEm: 0.08,
      paddingOverride: 8,
      audit: Object.assign(audit, { bg: C.INK, container: { x: mx, y: my, w: mw, h: 48 } }),
    }).xml,
    `<line x1="${mx + 16}" y1="${my + 42}" x2="${mx + mw - 16}" y2="${my + 42}" stroke="${C.LINE}" stroke-width="1"/>`,
  ];

  // ~40 thin seeded horizontal sonar waterfall lines
  const linesTop = my + 56;
  const linesBottom = my + mh - 36;
  const lineCount = 40;
  const stepY = (linesBottom - linesTop) / (lineCount - 1);
  const anomIdx = 17;
  const anomX = mx + 224;
  let anomY = linesTop + anomIdx * stepY;

  for (let i = 0; i < lineCount; i++) {
    const y0 = linesTop + i * stepY;
    const pts = [];
    for (let s = 0; s <= 24; s++) {
      const px = mx + 18 + (s / 24) * (mw - 36);
      const distAnom = Math.hypot(px - anomX, y0 - anomY);
      const spike = distAnom < 28 ? Math.exp(-(distAnom * distAnom) / 180) * -6.5 : 0;
      const noise = randRange(rng, -1.6, 1.6);
      pts.push(`${s === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${(y0 + noise + spike).toFixed(1)}`);
    }
    const isNearAnom = Math.abs(i - anomIdx) <= 1;
    const stroke = isNearAnom ? C.BONE : C.MUTE;
    const op = isNearAnom ? 0.85 : randRange(rng, 0.22, 0.45);
    parts.push(
      `<path d="${pts.join(' ')}" fill="none" stroke="${stroke}" stroke-width="${isNearAnom ? 1.2 : 0.9}" stroke-opacity="${op.toFixed(2)}"/>`,
    );
  }

  // Bright anomaly blip circled in red with crosshair
  parts.push(
    `<circle cx="${anomX}" cy="${anomY.toFixed(1)}" r="4.5" fill="${C.SIGNAL}"/>`,
    `<circle cx="${anomX}" cy="${anomY.toFixed(1)}" r="16" fill="none" stroke="${C.SIGNAL}" stroke-width="1.5"/>`,
    `<line x1="${anomX - 24}" y1="${anomY.toFixed(1)}" x2="${anomX + 24}" y2="${anomY.toFixed(1)}" stroke="${C.SIGNAL}" stroke-width="1" stroke-opacity="0.85"/>`,
    `<line x1="${anomX}" y1="${(anomY - 24).toFixed(1)}" x2="${anomX}" y2="${(anomY + 24).toFixed(1)}" stroke="${C.SIGNAL}" stroke-width="1" stroke-opacity="0.85"/>`,
  );

  // Animating vertical scan line inside monitor
  parts.push(
    `<clipPath id="sagar-scan-clip"><rect x="${mx + 16}" y="${linesTop - 6}" width="${mw - 32}" height="${linesBottom - linesTop + 12}"/></clipPath>`,
    `<g clip-path="url(#sagar-scan-clip)">`,
    `<line class="anim-sonar-scan" x1="${mx + 18}" y1="${linesTop - 4}" x2="${mx + 18}" y2="${linesBottom + 4}" stroke="${C.SIGNAL}" stroke-width="2" stroke-opacity="0.8"/>`,
    `</g>`,
    renderMonoText('PS-26057 // ANOMALY LOCKED', mx + 18, my + mh - 14, 16, {
      fontKey: 'monoBold',
      fill: C.GOLD,
      letterSpacingEm: 0.08,
      paddingOverride: 8,
      audit: Object.assign(audit, { bg: C.INK, container: { x: mx, y: my + mh - 36, w: mw, h: 36 } }),
    }).xml,
  );

  return parts.join('');
}

function buildCompactMotif(motif, C, audit) {
  // Motif box x=812..1152 (w=340), y=24..176 (h=152)
  const mx = 812;
  const my = 24;
  const mw = 340;
  const mh = 152;
  const base = `<path d="${chamferPath(mx, my, mw, mh, 12, 12)}" fill="${C.INK}" stroke="${C.LINE}" stroke-width="1"/>`;

  if (motif === 'claimcheck') {
    // 3 stacked verdict stamps: ALLOW (outline BONE), REVIEW (outline GOLD), BLOCK (filled red) + gate bar
    const stamps = [
      { label: 'ALLOW', y: my + 18, fill: C.NAVY, stroke: C.BONE, fg: C.BONE },
      { label: 'REVIEW', y: my + 60, fill: C.NAVY, stroke: C.GOLD, fg: C.GOLD },
      { label: 'BLOCK', y: my + 102, fill: C.SIGNAL, stroke: C.SIGNAL, fg: C.INK },
    ];
    const items = [base];
    // Vertical gate bar on right
    items.push(`<rect x="${mx + mw - 42}" y="${my + 18}" width="8" height="116" fill="${C.LINE}"/>`);
    items.push(`<rect x="${mx + mw - 42}" y="${my + 102}" width="8" height="32" fill="${C.SIGNAL}"/>`);

    for (const st of stamps) {
      const box = { x: mx + 24, y: st.y, w: 236, h: 32 };
      items.push(`<path d="${chamferPath(box.x, box.y, box.w, box.h, 8, 8)}" fill="${st.fill}" stroke="${st.stroke}" stroke-width="1.5"/>`);
      items.push(
        renderMonoText(st.label, box.x + 18, box.y + 22, 16, {
          fontKey: 'monoBold',
          fill: st.fg,
          letterSpacingEm: 0.14,
          paddingOverride: 6,
          audit: Object.assign(audit, { bg: st.fill, container: { x: box.x, y: box.y - 4, w: box.w, h: box.h + 8 } }),
        }).xml,
      );
      items.push(`<line x1="${box.x + box.w + 8}" y1="${box.y + 16}" x2="${mx + mw - 48}" y2="${box.y + 16}" stroke="${st.stroke}" stroke-width="1" stroke-dasharray="3 3"/>`);
    }
    return items.join('');
  }

  if (motif === 'ncpor') {
    // Polar contour rings, 2 station dots MAITRI & BHARATI, sector readout
    const cx = mx + 92;
    const cy = my + 76;
    const parts = [
      base,
      `<circle cx="${cx}" cy="${cy}" r="54" fill="none" stroke="${C.MUTE}" stroke-width="1" stroke-opacity="0.35"/>`,
      `<circle cx="${cx}" cy="${cy}" r="36" fill="none" stroke="${C.MUTE}" stroke-width="1" stroke-opacity="0.5"/>`,
      `<circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="${C.GOLD}" stroke-width="1" stroke-opacity="0.7"/>`,
      `<line x1="${cx - 60}" y1="${cy}" x2="${cx + 60}" y2="${cy}" stroke="${C.LINE}" stroke-width="1"/>`,
      `<line x1="${cx}" y1="${cy - 60}" x2="${cx}" y2="${cy + 60}" stroke="${C.LINE}" stroke-width="1"/>`,
      `<circle cx="${cx - 24}" cy="${cy - 18}" r="4.5" fill="${C.SIGNAL}"/>`,
      `<circle cx="${cx + 28}" cy="${cy + 16}" r="4.5" fill="${C.BONE}"/>`,
      renderMonoText('MAITRI', cx + 82, cy - 22, 16, {
        fontKey: 'monoBold',
        fill: C.SIGNAL,
        letterSpacingEm: 0.1,
        paddingOverride: 6,
        audit: Object.assign(audit, { bg: C.INK, container: { x: mx + 150, y: my, w: mw - 150, h: mh } }),
      }).xml,
      renderMonoText('BHARATI', cx + 82, cy + 12, 16, {
        fontKey: 'monoBold',
        fill: C.BONE,
        letterSpacingEm: 0.1,
        paddingOverride: 6,
        audit: Object.assign(audit, { bg: C.INK, container: { x: mx + 150, y: my, w: mw - 150, h: mh } }),
      }).xml,
      renderMonoText('POLAR TELEMETRY', cx + 82, cy + 44, 16, {
        fontKey: 'monoRegular',
        fill: C.MUTE,
        letterSpacingEm: 0.04,
        paddingOverride: 6,
        audit: Object.assign(audit, { bg: C.INK, container: { x: mx + 150, y: my, w: mw - 150, h: mh } }),
      }).xml,
    ];
    return parts.join('');
  }

  if (motif === 'phantomdeps') {
    // Small AST tree of square nodes + dashed ghosted red node UNVERIFIED
    const root = { x: mx + 36, y: my + 62, w: 28, h: 28 };
    const n1 = { x: mx + 112, y: my + 28, w: 24, h: 24 };
    const n2 = { x: mx + 112, y: my + 98, w: 24, h: 24 };
    const ghost = { x: mx + 188, y: my + 98, w: 128, h: 28 };
    const verified = { x: mx + 188, y: my + 26, w: 128, h: 28 };

    return [
      base,
      `<path d="M ${root.x + 28} ${root.y + 14} H ${root.x + 54} V ${n1.y + 12} H ${n1.x}" fill="none" stroke="${C.MUTE}" stroke-width="1.5"/>`,
      `<path d="M ${root.x + 54} ${root.y + 14} V ${n2.y + 12} H ${n2.x}" fill="none" stroke="${C.MUTE}" stroke-width="1.5"/>`,
      `<line x1="${n1.x + 24}" y1="${n1.y + 12}" x2="${verified.x}" y2="${verified.y + 14}" stroke="${C.BONE}" stroke-width="1.5"/>`,
      `<line x1="${n2.x + 24}" y1="${n2.y + 12}" x2="${ghost.x}" y2="${ghost.y + 14}" stroke="${C.SIGNAL}" stroke-width="1.5" stroke-dasharray="4 3"/>`,
      `<rect x="${root.x}" y="${root.y}" width="${root.w}" height="${root.h}" fill="${C.NAVY_2}" stroke="${C.GOLD}" stroke-width="1.5"/>`,
      `<rect x="${n1.x}" y="${n1.y}" width="${n1.w}" height="${n1.h}" fill="${C.NAVY_2}" stroke="${C.BONE}" stroke-width="1.5"/>`,
      `<rect x="${n2.x}" y="${n2.y}" width="${n2.w}" height="${n2.h}" fill="${C.NAVY_2}" stroke="${C.SIGNAL}" stroke-width="1.5"/>`,
      `<rect x="${verified.x}" y="${verified.y}" width="${verified.w}" height="${verified.h}" fill="${C.NAVY}" stroke="${C.LINE}" stroke-width="1"/>`,
      renderMonoText('AST OK', verified.x + verified.w / 2, verified.y + 20, 16, {
        fontKey: 'monoMedium',
        fill: C.BONE,
        letterSpacingEm: 0.08,
        align: 'center',
        paddingOverride: 4,
        audit: Object.assign(audit, { bg: C.NAVY, container: verified }),
      }).xml,
      `<rect x="${ghost.x}" y="${ghost.y}" width="${ghost.w}" height="${ghost.h}" fill="${C.INK}" stroke="${C.SIGNAL}" stroke-width="1.5" stroke-dasharray="5 3"/>`,
      renderMonoText('UNVERIFIED', ghost.x + ghost.w / 2, ghost.y + 20, 16, {
        fontKey: 'monoBold',
        fill: C.SIGNAL,
        letterSpacingEm: 0.04,
        align: 'center',
        paddingOverride: 4,
        audit: Object.assign(audit, { bg: C.INK, container: ghost }),
      }).xml,
    ].join('');
  }

  if (motif === 'taskflow') {
    // 7-day strip with today highlighted in red and small deadline ticks
    const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const parts = [base];
    const cellW = 38;
    const gap = 6;
    const totalW = 7 * cellW + 6 * gap; // 302
    const sx = mx + (mw - totalW) / 2;
    const cy = my + 34;

    parts.push(
      renderMonoText('7-DAY SPRINT STRIP', mx + 20, my + 24, 16, {
        fontKey: 'monoMedium',
        fill: C.MUTE,
        letterSpacingEm: 0.08,
        paddingOverride: 6,
        audit: Object.assign(audit, { bg: C.INK, container: { x: mx, y: my, w: mw, h: 48 } }),
      }).xml,
    );

    days.forEach((d, idx) => {
      const dx = sx + idx * (cellW + gap);
      const isToday = idx === 3;
      const cellFill = isToday ? C.SIGNAL : C.NAVY_2;
      const cellBorder = isToday ? C.SIGNAL : C.LINE;
      const fg = isToday ? C.INK : C.BONE;
      parts.push(`<path d="${chamferPath(dx, cy + 8, cellW, 66, 6, 6)}" fill="${cellFill}" stroke="${cellBorder}" stroke-width="1"/>`);
      parts.push(
        renderMonoText(d, dx + cellW / 2, cy + 34, 16, {
          fontKey: 'monoBold',
          fill: fg,
          letterSpacingEm: 0,
          align: 'center',
          paddingOverride: 4,
          audit: Object.assign(audit, { bg: cellFill, container: { x: dx, y: cy + 8, w: cellW, h: 66 } }),
        }).xml,
      );
      // Deadline ticks inside day cell
      const tickCount = idx % 3 === 0 ? 3 : idx % 2 === 0 ? 2 : 1;
      for (let t = 0; t < tickCount; t++) {
        parts.push(`<rect x="${dx + 8}" y="${cy + 46 + t * 7}" width="${cellW - 16}" height="3" fill="${isToday ? C.INK : C.GOLD}" fill-opacity="${isToday ? 0.8 : 0.7}"/>`);
      }
    });

    parts.push(
      renderMonoText('TODAY // ACTIVE LOCK', mx + 20, my + mh - 14, 16, {
        fontKey: 'monoRegular',
        fill: C.GOLD,
        letterSpacingEm: 0.08,
        paddingOverride: 6,
        audit: Object.assign(audit, { bg: C.INK, container: { x: mx, y: my + mh - 34, w: mw, h: 34 } }),
      }).xml,
    );
    return parts.join('');
  }

  // portfolio: wireframe browser window with BONE blocks and cursor
  const bx = mx + 24;
  const by = my + 18;
  const bw = mw - 48;
  const bh = mh - 36;
  return [
    base,
    `<path d="${chamferPath(bx, by, bw, bh, 8, 8)}" fill="${C.NAVY}" stroke="${C.LINE}" stroke-width="1"/>`,
    `<line x1="${bx}" y1="${by + 24}" x2="${bx + bw}" y2="${by + 24}" stroke="${C.LINE}" stroke-width="1"/>`,
    `<rect x="${bx + 12}" y="${by + 9}" width="6" height="6" fill="${C.SIGNAL}"/>`,
    `<rect x="${bx + 24}" y="${by + 9}" width="6" height="6" fill="${C.MUTE}"/>`,
    `<rect x="${bx + 36}" y="${by + 9}" width="6" height="6" fill="${C.MUTE}"/>`,
    `<rect x="${bx + 16}" y="${by + 36}" width="110" height="22" fill="${C.BONE}" fill-opacity="0.88"/>`,
    `<rect x="${bx + 16}" y="${by + 68}" width="168" height="12" fill="${C.MUTE}" fill-opacity="0.35"/>`,
    `<rect x="${bx + 16}" y="${by + 88}" width="136" height="12" fill="${C.MUTE}" fill-opacity="0.25"/>`,
    `<rect x="${bx + 198}" y="${by + 36}" width="78" height="64" fill="${C.NAVY_2}" stroke="${C.GOLD}" stroke-width="1"/>`,
    // Vector cursor arrow
    `<path d="M ${bx + 232} ${by + 66} L ${bx + 232} ${by + 90} L ${bx + 239} ${by + 83} L ${bx + 245} ${by + 94} L ${bx + 249} ${by + 92} L ${bx + 243} ${by + 81} L ${bx + 252} ${by + 81} Z" fill="${C.SIGNAL}" stroke="${C.INK}" stroke-width="1"/>`,
  ].join('');
}

export function buildMissionSvgs(tokens, config) {
  const C = tokens.colors;
  const W = 1200;

  return MISSIONS.map((m) => {
    const audit = [];

    if (m.featured) {
      const H = 420;
      const bg = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 24, 24)}" fill="${C.BONE}" stroke="${C.PAPER_LINE}" stroke-width="1"/>`;
      const leftBar = `<path d="M 0 24 L 6 24 L 6 ${H} L 0 ${H} Z" fill="${C.SIGNAL_BONE}"/>`;
      const defs = `<clipPath id="mission-01-clip"><path d="${chamferPath(0, 0, W, H, 24, 24)}"/></clipPath>`;

      const leftContainer = { x: 48, y: 24, w: 736, h: H - 48 };
      const leftAudit = Object.assign(audit, { bg: C.BONE, container: leftContainer });

      const idxText = renderMonoText(`${m.id} // ${m.subtitle}`, 72, 60, 18, {
        fontKey: 'monoBold',
        fill: C.MUTE_BONE,
        letterSpacingEm: 0.1,
        audit: leftAudit,
      });

      const statusText = renderMonoText(m.status, 766, 60, 16, {
        fontKey: 'monoBold',
        fill: C.NAVY,
        letterSpacingEm: 0.1,
        align: 'right',
        audit: leftAudit,
      });

      const titleOut = renderOutlinedText('displayBlack', m.title, 72, 162, 82, {
        fill: C.NAVY,
        letterSpacingEm: 0.02,
        precision: 1,
        audit: leftAudit,
      });

      const redLine = signalBar(72, 182, 84, 7, C.SIGNAL_BONE, 7);

      const descOut = renderOutlinedText('displayExtraBold', m.desc, 72, 232, 28, {
        fill: C.NAVY,
        letterSpacingEm: 0.015,
        precision: 0,
        audit: leftAudit,
      });

      // Extra metric row on featured card
      const metricParts = [];
      m.metrics.forEach((met, idx) => {
        const mx = 72 + idx * 176;
        const my = 258;
        const mw = 160;
        const mh = 68;
        metricParts.push(`<path d="${chamferPath(mx, my, mw, mh, 10, 10)}" fill="${C.BONE}" stroke="${C.PAPER_LINE}" stroke-width="1.5"/>`);
        metricParts.push(`<line x1="${mx + 12}" y1="${my + 8}" x2="${mx + 44}" y2="${my + 8}" stroke="${C.SIGNAL_BONE}" stroke-width="2"/>`);
        metricParts.push(
          renderOutlinedText('displayBlack', met.value, mx + 14, my + 42, 30, {
            fill: C.NAVY,
            letterSpacingEm: 0.02,
            paddingOverride: 6,
            audit: Object.assign(audit, { bg: C.BONE, container: { x: mx, y: my, w: mw, h: mh } }),
          }).xml,
        );
        metricParts.push(
          renderMonoText(met.label, mx + 14, my + 58, 16, {
            fontKey: 'monoRegular',
            fill: C.MUTE_BONE,
            letterSpacingEm: 0.06,
            paddingOverride: 4,
            audit: Object.assign(audit, { bg: C.BONE, container: { x: mx, y: my, w: mw, h: mh } }),
          }).xml,
        );
      });

      const chips = renderChips(m.stack, 72, 354, C.BONE, C.MUTE_BONE, C.NAVY, audit, leftContainer);
      const motif = buildSagarMotif(C, config, audit);

      const style = `
        .anim-sonar-scan {
          transform-box: fill-box;
          transform-origin: center;
          animation: sonar-sweep 10s linear infinite;
        }
        @keyframes sonar-sweep {
          from { transform: translateX(0px); }
          to { transform: translateX(312px); }
        }
        @media (prefers-reduced-motion: reduce) {
          * { animation: none !important; }
        }
      `;

      const body = [
        bg,
        `<g clip-path="url(#mission-01-clip)">`,
        leftBar,
        idxText.xml,
        statusText.xml,
        titleOut.xml,
        redLine,
        descOut.xml,
        metricParts.join(''),
        chips,
        motif,
        `</g>`,
      ].join('');

      return {
        filename: `mission-${m.id}.svg`,
        svg: wrapSvg(W, H, body, { defs, style }),
        audit,
      };
    }

    // Standard mission card (02..06): 1200x200, NAVY-2, 1px LINE border, 6px red left bar, chamfers
    const H = 200;
    const bg = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 24, 24)}" fill="${C.NAVY_2}" stroke="${C.LINE}" stroke-width="1"/>`;
    const leftBar = `<path d="M 0 24 L 6 24 L 6 ${H} L 0 ${H} Z" fill="${C.SIGNAL}"/>`;
    const defs = `<clipPath id="mission-${m.id}-clip"><path d="${chamferPath(0, 0, W, H, 24, 24)}"/></clipPath>`;

    const leftContainer = { x: 48, y: 12, w: 748, h: H - 24 };
    const leftAudit = Object.assign(audit, { bg: C.NAVY_2, container: leftContainer });

    const idxOut = renderMonoText(m.id, 72, 40, 18, {
      fontKey: 'monoBold',
      fill: C.GOLD,
      letterSpacingEm: 0.08,
      paddingOverride: 10,
      audit: leftAudit,
    });
    const subOut = renderMonoText(`// ${m.subtitle}`, 110, 40, 16, {
      fontKey: 'monoMedium',
      fill: C.MUTE,
      letterSpacingEm: 0.1,
      paddingOverride: 10,
      audit: leftAudit,
    });
    const statusOut = renderMonoText(m.status, 780, 40, 16, {
      fontKey: 'monoRegular',
      fill: C.MUTE,
      letterSpacingEm: 0.08,
      align: 'right',
      paddingOverride: 10,
      audit: leftAudit,
    });

    const titleOut = renderOutlinedText('displayBlack', m.title, 72, 102, 56, {
      fill: C.BONE,
      letterSpacingEm: 0.02,
      precision: 1,
      paddingOverride: 10,
      audit: leftAudit,
    });

    const descOut = renderOutlinedText('displayExtraBold', m.desc, 72, 138, 26, {
      fill: C.BONE,
      letterSpacingEm: 0.015,
      precision: 0,
      paddingOverride: 10,
      audit: leftAudit,
    });

    const chips = renderChips(m.stack, 72, 154, C.NAVY, C.LINE, C.MUTE, audit, leftContainer);
    const motif = buildCompactMotif(m.motif, C, audit);

    const body = [
      bg,
      `<g clip-path="url(#mission-${m.id}-clip)">`,
      leftBar,
      idxOut.xml,
      subOut.xml,
      statusOut.xml,
      titleOut.xml,
      descOut.xml,
      chips,
      motif,
      `</g>`,
    ].join('');

    return {
      filename: `mission-${m.id}.svg`,
      svg: wrapSvg(W, H, body, { defs }),
      audit,
    };
  });
}
