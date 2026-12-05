import { chamferPath } from './geometry.mjs';
import { wrapSvg } from './svg.mjs';
import { renderMonoText, renderOutlinedText, truncateToWidth } from './text.mjs';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function buildActivityGridSvg(tokens, profileData) {
  const C = tokens.colors;
  const W = 1200;
  const H = 330;
  const audit = [];

  const frame = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 24, 24)}" fill="${C.NAVY}" stroke="${C.LINE}" stroke-width="1"/>`;
  const container = { x: 40, y: 12, w: W - 80, h: H - 24 };
  const scopedAudit = Object.assign(audit, { bg: C.NAVY, container });

  const total = Number(profileData.totalCommits12Mo || 0).toLocaleString('en-US');
  const curStreak = `${Number(profileData.currentStreak || 0)}D`;
  const maxStreak = `${Number(profileData.longestStreak || 0)}D`;

  const topParts = [
    renderMonoText('// 53-WEEK CONTRIBUTION MATRIX', 72, 46, 16, {
      fontKey: 'monoBold',
      fill: C.MUTE,
      letterSpacingEm: 0.12,
      paddingOverride: 8,
      audit: scopedAudit,
    }).xml,
  ];

  // Top-right 3 compact readouts: TOTAL 12 MO, CURRENT STREAK, LONGEST STREAK
  const readouts = [
    { label: 'TOTAL 12 MO', value: total, x: 715, accent: C.SIGNAL },
    { label: 'CURRENT STREAK', value: curStreak, x: 900, accent: C.GOLD },
    { label: 'LONGEST STREAK', value: maxStreak, x: 1075, accent: C.BONE },
  ];
  for (const r of readouts) {
    topParts.push(
      renderOutlinedText('displayBlack', r.value, r.x, 54, 34, {
        fill: r.accent === C.GOLD ? C.GOLD : r.accent === C.SIGNAL ? C.BONE : C.BONE,
        letterSpacingEm: 0.02,
        align: 'right',
        paddingOverride: 8,
        audit: scopedAudit,
      }).xml,
    );
    topParts.push(
      renderMonoText(r.label, r.x, 76, 16, {
        fontKey: 'monoRegular',
        fill: C.MUTE,
        letterSpacingEm: 0.06,
        align: 'right',
        paddingOverride: 8,
        audit: scopedAudit,
      }).xml,
    );
  }

  // 53x7 grid: 14px cells, 4px gap => 53*18 - 4 = 950px; centered at x=125
  const weeks = (profileData.weeks || []).slice(-53);
  const cellSize = 14;
  const gap = 4;
  const pitch = cellSize + gap;
  const gridW = 53 * pitch - gap; // 950
  const gridX = Math.round((W - gridW) / 2); // 125
  const gridY = 128;

  const allCounts = weeks.flatMap((w) => (w.contributionDays || []).map((d) => d.contributionCount));
  const maxCount = Math.max(1, ...allCounts);

  const cellNodes = [];
  const monthLabels = [];
  let prevMonth = -1;
  let lastLabelX = -100;

  for (let wIdx = 0; wIdx < 53; wIdx++) {
    const colX = gridX + wIdx * pitch;
    const week = weeks[wIdx];
    const days = week?.contributionDays || [];

    if (days[0]?.date) {
      const mIdx = Number.parseInt(days[0].date.slice(5, 7), 10) - 1;
      if (mIdx !== prevMonth && colX - lastLabelX >= 56 && colX <= gridX + gridW - 44) {
        monthLabels.push(
          renderMonoText(MONTHS[mIdx] || '', colX, gridY - 12, 16, {
            fontKey: 'monoRegular',
            fill: C.MUTE,
            letterSpacingEm: 0.06,
            paddingOverride: 8,
            audit: scopedAudit,
          }).xml,
        );
        lastLabelX = colX;
      }
      prevMonth = mIdx;
    }

    for (let dIdx = 0; dIdx < 7; dIdx++) {
      const cy = gridY + dIdx * pitch;
      const count = days[dIdx]?.contributionCount || 0;
      if (count <= 0) {
        cellNodes.push(
          `<rect x="${colX}" y="${cy}" width="${cellSize}" height="${cellSize}" rx="2" fill="${C.INK}" stroke="${C.LINE}" stroke-width="1"/>`,
        );
      } else {
        const ratio = count / maxCount;
        if (ratio >= 0.72) {
          cellNodes.push(
            `<rect x="${colX}" y="${cy}" width="${cellSize}" height="${cellSize}" rx="2" fill="${C.SIGNAL}"/>`,
          );
        } else {
          const op = ratio >= 0.45 ? 0.85 : ratio >= 0.22 ? 0.56 : 0.30;
          cellNodes.push(
            `<rect x="${colX}" y="${cy}" width="${cellSize}" height="${cellSize}" rx="2" fill="${C.BONE}" fill-opacity="${op}"/>`,
          );
        }
      }
    }
  }

  // Day-of-week markers (M, W, F) on left of grid
  for (const [rowIdx, label] of [[1, 'M'], [3, 'W'], [5, 'F']]) {
    cellNodes.push(
      renderMonoText(label, gridX - 18, gridY + rowIdx * pitch + 12, 16, {
        fontKey: 'monoRegular',
        fill: C.MUTE,
        letterSpacingEm: 0,
        align: 'right',
        paddingOverride: 8,
        audit: scopedAudit,
      }).xml,
    );
  }

  // Bottom intensity legend + scanline
  const legY = gridY + 7 * pitch + 24;
  const legItems = [
    { fill: C.INK, stroke: C.LINE, op: 1 },
    { fill: C.BONE, stroke: 'none', op: 0.3 },
    { fill: C.BONE, stroke: 'none', op: 0.56 },
    { fill: C.BONE, stroke: 'none', op: 0.85 },
    { fill: C.SIGNAL, stroke: 'none', op: 1 },
  ];
  const legParts = [
    renderMonoText('IDLE', gridX + gridW - 144, legY + 12, 16, {
      fontKey: 'monoRegular',
      fill: C.MUTE,
      letterSpacingEm: 0.04,
      align: 'right',
      paddingOverride: 8,
      audit: scopedAudit,
    }).xml,
    renderMonoText('PEAK', gridX + gridW, legY + 12, 16, {
      fontKey: 'monoBold',
      fill: C.SIGNAL,
      letterSpacingEm: 0.04,
      align: 'right',
      paddingOverride: 8,
      audit: scopedAudit,
    }).xml,
  ];
  legItems.forEach((it, idx) => {
    const lx = gridX + gridW - 134 + idx * 17;
    legParts.push(
      `<rect x="${lx}" y="${legY}" width="13" height="13" rx="2" fill="${it.fill}" fill-opacity="${it.op}" stroke="${it.stroke}" stroke-width="${it.stroke === 'none' ? 0 : 1}"/>`,
    );
  });

  const defs = `<clipPath id="grid-scan-clip"><rect x="${gridX}" y="${gridY - 4}" width="${gridW}" height="${7 * pitch + 8}"/></clipPath>`;
  const scanBeam = [
    `<g clip-path="url(#grid-scan-clip)">`,
    `<line class="anim-grid-scan" x1="${gridX}" y1="${gridY - 2}" x2="${gridX}" y2="${gridY + 7 * pitch}" stroke="${C.SIGNAL}" stroke-width="2" stroke-opacity="0.78"/>`,
    `</g>`,
  ].join('');

  const style = `
    .anim-grid-scan {
      transform-box: fill-box;
      transform-origin: center;
      animation: grid-sweep 10s linear infinite;
    }
    @keyframes grid-sweep {
      from { transform: translateX(0px); }
      to { transform: translateX(${gridW}px); }
    }
    @media (prefers-reduced-motion: reduce) {
      * { animation: none !important; }
    }
  `;

  const body = [
    frame,
    topParts.join(''),
    monthLabels.join(''),
    cellNodes.join(''),
    scanBeam,
    legParts.join(''),
  ].join('');

  return {
    filename: 'activity-grid.svg',
    svg: wrapSvg(W, H, body, { defs, style }),
    audit,
  };
}

export function buildLanguagesSvg(tokens, profileData) {
  const C = tokens.colors;
  const W = 1200;
  const H = 200;
  const audit = [];
  const container = { x: 40, y: 10, w: W - 80, h: H - 20 };
  const scopedAudit = Object.assign(audit, { bg: C.INK, container });

  const frame = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 24, 24)}" fill="${C.INK}" stroke="${C.LINE}" stroke-width="1"/>`;
  const header = [
    renderMonoText('// LANGUAGE DISTRIBUTION (PUBLIC REPOS BY BYTES)', 72, 46, 16, {
      fontKey: 'monoBold',
      fill: C.MUTE,
      letterSpacingEm: 0.1,
      paddingOverride: 8,
      audit: scopedAudit,
    }).xml,
    renderMonoText(`${(profileData.languages || []).length} SEGMENTS`, W - 72, 46, 16, {
      fontKey: 'monoRegular',
      fill: C.GOLD,
      letterSpacingEm: 0.08,
      align: 'right',
      paddingOverride: 8,
      audit: scopedAudit,
    }).xml,
  ].join('');

  // Segmented bar 1056x28 at x=72, y=68
  const barX = 72;
  const barY = 68;
  const barW = 1056;
  const barH = 28;
  const langs = (profileData.languages || []).slice(0, 6);
  const totalBytes = langs.reduce((acc, l) => acc + (l.bytes || 0), 0) || 1;

  // Grayscale ramp (top language in SIGNAL red, next 5 in BONE opacity ramp)
  const fills = [
    { color: C.SIGNAL, op: 1 },
    { color: C.BONE, op: 0.92 },
    { color: C.BONE, op: 0.68 },
    { color: C.BONE, op: 0.48 },
    { color: C.BONE, op: 0.30 },
    { color: C.BONE, op: 0.16 },
  ];

  const defs = `<clipPath id="lang-bar-clip"><path d="${chamferPath(barX, barY, barW, barH, 8, 8)}"/></clipPath>`;
  const segParts = [];
  let cx = barX;
  langs.forEach((lang, idx) => {
    const isLast = idx === langs.length - 1;
    const segW = isLast ? barX + barW - cx : Math.max(8, Math.round((lang.bytes / totalBytes) * barW));
    const st = fills[idx] || fills[fills.length - 1];
    segParts.push(`<rect x="${cx}" y="${barY}" width="${Math.max(1, segW - (isLast ? 0 : 2))}" height="${barH}" fill="${st.color}" fill-opacity="${st.op}"/>`);
    cx += segW;
  });

  const barWrap = [
    `<g clip-path="url(#lang-bar-clip)">${segParts.join('')}</g>`,
    `<path d="${chamferPath(barX, barY, barW, barH, 8, 8)}" fill="none" stroke="${C.LINE}" stroke-width="1"/>`,
  ].join('');

  // Legend below bar in crisp evenly spaced 6-column row (y=130..165)
  const legendParts = [];
  const colW = Math.floor(barW / Math.max(1, langs.length));
  langs.forEach((lang, idx) => {
    const lx = barX + idx * colW;
    const st = fills[idx] || fills[fills.length - 1];
    legendParts.push(`<rect x="${lx}" y="124" width="10" height="10" fill="${st.color}" fill-opacity="${st.op}"/>`);
    legendParts.push(
      renderMonoText(`${lang.percent.toFixed(1)}%`, lx + 18, 134, 16, {
        fontKey: 'monoBold',
        fill: idx === 0 ? C.SIGNAL : C.BONE,
        letterSpacingEm: 0.04,
        paddingOverride: 6,
        audit: Object.assign(audit, { bg: C.INK, container: { x: lx - 8, y: 112, w: colW + 8, h: 72 } }),
      }).xml,
    );
    legendParts.push(
      renderMonoText(lang.name.toUpperCase(), lx, 160, 16, {
        fontKey: 'monoRegular',
        fill: C.MUTE,
        letterSpacingEm: 0.04,
        paddingOverride: 6,
        audit: Object.assign(audit, { bg: C.INK, container: { x: lx - 8, y: 112, w: colW + 8, h: 72 } }),
      }).xml,
    );
  });

  const body = [frame, header, barWrap, legendParts.join('')].join('');
  return {
    filename: 'languages.svg',
    svg: wrapSvg(W, H, body, { defs }),
    audit,
  };
}

export function buildLogSvg(tokens, profileData) {
  const C = tokens.colors;
  const W = 1200;
  const H = 300;
  const audit = [];
  const container = { x: 40, y: 10, w: W - 80, h: H - 20 };
  const scopedAudit = Object.assign(audit, { bg: C.NAVY_2, container });

  const frame = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 24, 24)}" fill="${C.NAVY_2}" stroke="${C.LINE}" stroke-width="1"/>`;

  // Terminal header bar + three small squares (MUTE, MUTE, SIGNAL red)
  const headerBar = [
    `<line x1="72" y1="62" x2="${W - 72}" y2="62" stroke="${C.LINE}" stroke-width="1"/>`,
    `<rect x="72" y="34" width="10" height="10" fill="${C.MUTE}"/>`,
    `<rect x="90" y="34" width="10" height="10" fill="${C.MUTE}"/>`,
    `<rect x="108" y="34" width="10" height="10" fill="${C.SIGNAL}"/>`,
    renderMonoText('recent_ops.log', 132, 44, 18, {
      fontKey: 'monoBold',
      fill: C.BONE,
      letterSpacingEm: 0.06,
      paddingOverride: 8,
      audit: scopedAudit,
    }).xml,
    renderMonoText('PUBLIC EVENTS // 7D WINDOW', W - 72, 44, 16, {
      fontKey: 'monoRegular',
      fill: C.MUTE,
      letterSpacingEm: 0.08,
      align: 'right',
      paddingOverride: 8,
      audit: scopedAudit,
    }).xml,
  ].join('');

  const events = (profileData.recentEvents || []).slice(0, 6);
  const rows = [];
  let rowY = 98;
  const rowStep = 30;
  const maxLineWidth = 1020;

  if (events.length === 0) {
    rows.push(
      renderMonoText('> NO PUBLIC OPS IN LAST 7 DAYS', 72, 130, 18, {
        fontKey: 'monoMedium',
        fill: C.MUTE,
        letterSpacingEm: 0.06,
        paddingOverride: 8,
        audit: scopedAudit,
      }).xml,
    );
    rowY = 160;
  } else {
    for (const ev of events) {
      const kindPadded = ev.kind.padEnd(7, ' ');
      const repoPadded = truncateToWidth('monoMedium', ev.repo, 18, 260, 0.02);
      const prefix = `> ${ev.date}  ${kindPadded}  ${repoPadded}  `;
      const prefixOut = renderMonoText(prefix, 72, rowY, 18, {
        fontKey: 'monoMedium',
        fill: C.MUTE,
        letterSpacingEm: 0.02,
        paddingOverride: 8,
        audit: scopedAudit,
      });
      rows.push(prefixOut.xml);

      const summaryStartX = 72 + prefixOut.metrics.advanceWidth + 6;
      const availSummaryW = Math.max(120, W - 72 - summaryStartX - 24);
      const truncatedSummary = truncateToWidth('monoRegular', ev.summary, 18, availSummaryW, 0.02);
      rows.push(
        renderMonoText(truncatedSummary, summaryStartX, rowY, 18, {
          fontKey: 'monoRegular',
          fill: C.BONE,
          letterSpacingEm: 0.02,
          paddingOverride: 8,
          audit: scopedAudit,
        }).xml,
      );
      rowY += rowStep;
    }
  }

  // Blinking red block cursor on prompt line at end (>= 8s loop)
  const cursorY = Math.min(rowY - 6, H - 46);
  const promptOut = renderMonoText('> _', 72, cursorY + 12, 18, {
    fontKey: 'monoBold',
    fill: C.GOLD,
    letterSpacingEm: 0.04,
    paddingOverride: 8,
    audit: scopedAudit,
  });
  const blockCursor = `<rect class="anim-log-cursor" x="${(72 + promptOut.metrics.advanceWidth - 10).toFixed(1)}" y="${cursorY - 4}" width="11" height="19" fill="${C.SIGNAL}"/>`;

  const style = `
    .anim-log-cursor {
      animation: log-blink 8s ease-in-out infinite;
    }
    @keyframes log-blink {
      0%, 45%, 100% { opacity: 1; }
      50%, 95% { opacity: 0.15; }
    }
    @media (prefers-reduced-motion: reduce) {
      * { animation: none !important; }
    }
  `;

  return {
    filename: 'log.svg',
    svg: wrapSvg(W, H, [frame, headerBar, rows.join(''), promptOut.xml, blockCursor].join(''), { style }),
    audit,
  };
}
