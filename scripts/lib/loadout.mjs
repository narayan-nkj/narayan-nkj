import * as simpleIcons from 'simple-icons';
import { chamferPath } from './geometry.mjs';
import { wrapSvg } from './svg.mjs';
import { renderMonoText, renderOutlinedText } from './text.mjs';

const ICON_BY_SLUG = new Map(
  Object.values(simpleIcons)
    .filter((ic) => ic && ic.slug && ic.path)
    .map((ic) => [ic.slug, ic.path]),
);

const ROWS = [
  {
    code: '01',
    title: 'LANGUAGES',
    items: [
      { label: 'PYTHON', slug: 'python', primary: true },
      { label: 'TYPESCRIPT', slug: 'typescript', primary: true },
      { label: 'JAVASCRIPT', slug: 'javascript', primary: false },
      { label: 'C/C++', slug: 'cplusplus', primary: false },
      { label: 'SQL', mono: 'SQL', primary: false },
    ],
  },
  {
    code: '02',
    title: 'BACKEND & SYSTEMS',
    items: [
      { label: 'FASTAPI', slug: 'fastapi', primary: true },
      { label: 'NODE.JS', slug: 'nodedotjs', primary: false },
      { label: 'EXPRESS', slug: 'express', primary: false },
      { label: 'ASYNCIO', mono: 'ASY', primary: false },
      { label: 'WEBSOCKETS', mono: 'WS', primary: false },
      { label: 'REDIS', slug: 'redis', primary: false },
      { label: 'SQLITE', slug: 'sqlite', primary: false },
    ],
  },
  {
    code: '03',
    title: 'FRONTEND & UI',
    items: [
      { label: 'REACT', slug: 'react', primary: true },
      { label: 'VITE', slug: 'vite', primary: false },
      { label: 'TAILWIND', slug: 'tailwindcss', primary: false },
      { label: 'MAPLIBRE', slug: 'maplibre', primary: false },
      { label: 'THREE.JS', slug: 'threedotjs', primary: false },
      { label: 'CANVAS', mono: '2D', primary: false },
    ],
  },
  {
    code: '04',
    title: 'AI & SIGNAL',
    items: [
      { label: 'PYTORCH', slug: 'pytorch', primary: true },
      { label: 'HF HUB', slug: 'huggingface', primary: false },
      { label: 'OPENCV', slug: 'opencv', primary: false },
      { label: 'NUMPY', slug: 'numpy', primary: false },
      { label: 'SCIPY', slug: 'scipy', primary: false },
      { label: 'SKLEARN', slug: 'scikitlearn', primary: false },
      { label: 'PANDAS', slug: 'pandas', primary: false },
    ],
  },
  {
    code: '05',
    title: 'DEVOPS',
    items: [
      { label: 'GIT', slug: 'git', primary: false },
      { label: 'DOCKER', slug: 'docker', primary: true },
      { label: 'ACTIONS', slug: 'githubactions', primary: false },
      { label: 'LINUX', slug: 'linux', primary: false },
      { label: 'MAKE', mono: 'MK', primary: false },
      { label: 'POSTMAN', slug: 'postman', primary: false },
    ],
  },
];

export function buildLoadoutSvg(tokens) {
  const C = tokens.colors;
  const W = 1200;
  const rowPitch = 112;
  const topPad = 48;
  const H = topPad + ROWS.length * rowPitch + 16; // 624
  const audit = [];

  const nodes = [
    `<path d="${chamferPath(0.5, 0.5, W - 1, H - 1, 24, 24)}" fill="${C.NAVY}" stroke="${C.LINE}" stroke-width="1"/>`,
  ];

  // Top meta bar legend (right-aligned primary notch explanation)
  nodes.push(`<rect x="${W - 256}" y="22" width="8" height="8" fill="${C.SIGNAL}"/>`);
  nodes.push(
    renderMonoText('PRIMARY STACK', W - 72, 31, 16, {
      fontKey: 'monoRegular',
      fill: C.MUTE,
      letterSpacingEm: 0.1,
      align: 'right',
      audit: Object.assign(audit, { bg: C.NAVY, container: { x: 700, y: 0, w: W - 700, h: 60 } }),
    }).xml,
  );

  ROWS.forEach((row, rIdx) => {
    const ry = topPad + rIdx * rowPitch;

    if (rIdx > 0) {
      nodes.push(`<line x1="72" y1="${ry - 6}" x2="${W - 72}" y2="${ry - 6}" stroke="${C.LINE}" stroke-width="1" stroke-opacity="0.6"/>`);
    }

    // Left label column x=72..360
    const catAudit = Object.assign(audit, { bg: C.NAVY, container: { x: 56, y: ry - 8, w: 320, h: rowPitch } });
    nodes.push(`<rect x="72" y="${ry + 28}" width="6" height="12" fill="${C.GOLD}"/>`);
    nodes.push(
      renderMonoText(`${row.code} // ${row.title}`, 88, ry + 40, 16, {
        fontKey: 'monoBold',
        fill: C.BONE,
        letterSpacingEm: 0.08,
        audit: catAudit,
      }).xml,
    );

    // Right tiles: 7 columns starting at x=376, pitch=108 => last col center=376 + 6*108 + 32 = 1056, right edge <= 1128
    const startX = 376;
    const colPitch = 108;
    const tileSize = 64;

    row.items.forEach((item, cIdx) => {
      const tx = startX + cIdx * colPitch;
      const ty = ry + 4;
      const tcx = tx + tileSize / 2;
      const tcy = ty + tileSize / 2;

      // Tile chamfered box (64x64)
      nodes.push(
        `<path d="${chamferPath(tx, ty, tileSize, tileSize, 10, 10)}" fill="${C.NAVY_2}" stroke="${C.LINE}" stroke-width="1"/>`,
      );

      // Small red corner notch for primary tools
      if (item.primary) {
        nodes.push(
          `<path d="M ${tx + tileSize - 12} ${ty} L ${tx + tileSize} ${ty} L ${tx + tileSize} ${ty + 12} Z" fill="${C.SIGNAL}"/>`,
        );
      }

      // Monochrome BONE glyph inside tile
      const iconPath = item.slug ? ICON_BY_SLUG.get(item.slug) : null;
      if (iconPath) {
        const scale = 1.2; // 24 * 1.2 = 28.8px centered in 64x64
        const ix = tcx - 12 * scale;
        const iy = tcy - 12 * scale;
        nodes.push(
          `<g transform="translate(${ix.toFixed(1)}, ${iy.toFixed(1)}) scale(${scale})"><path d="${iconPath}" fill="${C.BONE}"/></g>`,
        );
      } else {
        const monoOut = renderOutlinedText('displayBlack', item.mono || item.label.slice(0, 3), tcx, tcy + 10, 28, {
          fill: C.BONE,
          letterSpacingEm: 0.04,
          align: 'center',
          paddingOverride: 8,
          audit: Object.assign(audit, {
            bg: C.NAVY_2,
            container: { x: tx, y: ty, w: tileSize, h: tileSize },
          }),
        });
        nodes.push(monoOut.xml);
      }

      // 16px mono MUTE label beneath (centered on tile slot, 0 tracking on 10-char labels)
      const slotContainer = { x: tcx - colPitch / 2, y: ty + tileSize, w: colPitch, h: 38 };
      const tracking = item.label.length >= 9 ? 0 : 0.02;
      nodes.push(
        renderMonoText(item.label, tcx, ty + tileSize + 21, 16, {
          fontKey: 'monoRegular',
          fill: C.MUTE,
          letterSpacingEm: tracking,
          align: 'center',
          paddingOverride: 4,
          audit: Object.assign(audit, {
            bg: C.NAVY,
            container: slotContainer,
          }),
        }).xml,
      );
    });
  });

  return {
    filename: 'loadout.svg',
    svg: wrapSvg(W, H, nodes.join('')),
    audit,
  };
}
