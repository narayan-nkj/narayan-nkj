import fs from 'node:fs';
import path from 'node:path';
import { optimize } from 'svgo';
import { ROOT } from './tokens.mjs';

export function wrapSvg(width, height, body, { style = '', defs = '' } = {}) {
  const chunks = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">`,
  ];
  if (defs) chunks.push(`<defs>${defs}</defs>`);
  if (style) chunks.push(`<style>${style}</style>`);
  chunks.push(body);
  chunks.push('</svg>');
  return chunks.join('');
}

export function optimizeSvg(svgContent) {
  const result = optimize(svgContent, {
    multipass: true,
    plugins: [
      {
        name: 'preset-default',
        params: {
          overrides: {
            removeViewBox: false,
            cleanupIds: false,
            inlineStyles: false,
            minifyStyles: false,
            removeUselessDefs: false,
            convertPathData: false,
          },
        },
      },
    ],
  });
  return result.data;
}

export function writeAssetSvg(filename, rawSvg) {
  const optimized = optimizeSvg(rawSvg);
  const outPath = path.join(ROOT, 'assets', filename);
  fs.writeFileSync(outPath, optimized, 'utf8');
  return {
    path: outPath,
    bytes: Buffer.byteLength(optimized, 'utf8'),
    svg: optimized,
  };
}
