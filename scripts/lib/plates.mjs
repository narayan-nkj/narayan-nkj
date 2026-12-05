import { chamferPath } from './geometry.mjs';
import { wrapSvg } from './svg.mjs';
import { renderMonoText, renderOutlinedText } from './text.mjs';

export function buildPlatesSvg(tokens, config, profileData) {
  const C = tokens.colors;
  const W = 1200;
  const H = 240;
  const audit = [];

  const bg = `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 24, 24)}" fill="${C.INK}" stroke="${C.LINE}" stroke-width="1"/>`;

  const commitsDisplay = Number(profileData.totalCommits12Mo || 0).toLocaleString('en-US');
  const reposDisplay = String(Number(profileData.publicRepos || 0));

  const plates = [
    { value: commitsDisplay, unit: 'PAST 12 MO', label: 'COMMITS' },
    { value: reposDisplay, unit: 'NON-FORK', label: 'PUBLIC REPOS' },
    { value: '14', unit: 'SONAR STAGES', label: 'S.A.G.A.R.' },
    { value: '77K+', unit: 'OPS / SEC', label: 'CLAIMCHECK' },
  ];

  // 4 plates across x=72..1128 (w=1056): plateW=234, gap=40 => 4*234 + 3*40 = 1056
  const startX = 72;
  const plateW = 234;
  const gap = 40;
  const plateY = 24;
  const plateH = 192;

  const nodes = [bg];

  plates.forEach((p, idx) => {
    const px = startX + idx * (plateW + gap);
    const cx = px + plateW / 2;
    const plateContainer = { x: px, y: plateY, w: plateW, h: plateH };
    const plateAudit = Object.assign(audit, { bg: C.NAVY, container: plateContainer });

    // Tall outlined chamfered plate
    nodes.push(
      `<path d="${chamferPath(px, plateY, plateW, plateH, 18, 18)}" fill="${C.NAVY}" stroke="${C.LINE}" stroke-width="1"/>`,
    );

    // 32px gold hairline centered on top
    nodes.push(
      `<line x1="${cx - 16}" y1="${plateY + 12}" x2="${cx + 16}" y2="${plateY + 12}" stroke="${C.GOLD}" stroke-width="2"/>`,
    );

    // Numeral in Big Shoulders ~78-104px BONE (fit safely with >=16px horizontal padding)
    const numFontSize = p.value.length >= 4 ? 78 : 104;
    const numOut = renderOutlinedText('displayBlack', p.value, cx, plateY + 122, numFontSize, {
      fill: C.BONE,
      letterSpacingEm: 0.02,
      align: 'center',
      audit: plateAudit,
    });
    nodes.push(numOut.xml);

    // Gold mono unit
    const unitOut = renderMonoText(p.unit, cx, plateY + 150, 16, {
      fontKey: 'monoBold',
      fill: C.GOLD,
      letterSpacingEm: 0.1,
      align: 'center',
      audit: plateAudit,
    });
    nodes.push(unitOut.xml);

    // MUTE mono label
    const labelOut = renderMonoText(p.label, cx, plateY + 174, 16, {
      fontKey: 'monoMedium',
      fill: C.MUTE,
      letterSpacingEm: 0.1,
      align: 'center',
      audit: plateAudit,
    });
    nodes.push(labelOut.xml);

    // Dotted vertical connector between plates
    if (idx < plates.length - 1) {
      const connX = px + plateW + gap / 2;
      nodes.push(
        `<line x1="${connX}" y1="${plateY + 26}" x2="${connX}" y2="${plateY + plateH - 26}" stroke="${C.LINE}" stroke-width="1.5" stroke-dasharray="3 6"/>`,
      );
      nodes.push(`<circle cx="${connX}" cy="${plateY + 26}" r="2.5" fill="${C.GOLD}"/>`);
      nodes.push(`<circle cx="${connX}" cy="${plateY + plateH - 26}" r="2.5" fill="${C.SIGNAL}"/>`);
    }
  });

  return {
    filename: 'plates.svg',
    svg: wrapSvg(W, H, nodes.join('')),
    audit,
  };
}
