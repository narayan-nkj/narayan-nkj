import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadTokens, loadConfig } from './lib/tokens.mjs';
import { writeAssetSvg } from './lib/svg.mjs';
import { buildHeroSvg } from './lib/hero.mjs';
import { buildTickerSvg } from './lib/ticker.mjs';

const tokens = loadTokens();
const config = loadConfig();

const profileDataPath = path.join(ROOT, 'data', 'profile.json');
const profileData = fs.existsSync(profileDataPath)
  ? JSON.parse(fs.readFileSync(profileDataPath, 'utf8'))
  : {
      lastSyncDate: new Date().toISOString().slice(0, 10),
      totalCommits12Mo: 0,
      publicRepos: 0,
    };

const builders = [
  () => buildHeroSvg(tokens, config, profileData),
  () => buildTickerSvg(tokens, config, profileData),
];

const builtSvgs = [];
const allTexts = [];

for (const runBuilder of builders) {
  const { filename, svg, audit } = runBuilder();
  const res = writeAssetSvg(filename, svg);
  builtSvgs.push(filename);
  for (const item of audit) {
    allTexts.push({ file: filename, ...item });
  }
  console.log(`[OK] Built assets/${filename} (${(res.bytes / 1024).toFixed(1)} KB)`);
}

fs.writeFileSync(
  path.join(ROOT, 'data', 'layout-manifest.json'),
  JSON.stringify({ svgs: builtSvgs, texts: allTexts }, null, 2),
  'utf8',
);
console.log('[OK] Wrote data/layout-manifest.json');
