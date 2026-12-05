import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadTokens, loadConfig } from './lib/tokens.mjs';
import { writeAssetSvg } from './lib/svg.mjs';
import { buildHeroSvg } from './lib/hero.mjs';
import { buildTickerSvg } from './lib/ticker.mjs';
import { buildHeaderSvgs } from './lib/headers.mjs';
import { buildBriefingSvg } from './lib/briefing.mjs';
import { buildPlatesSvg } from './lib/plates.mjs';
import { buildLoadoutSvg } from './lib/loadout.mjs';
import { buildMissionSvgs } from './lib/missions.mjs';
import { buildButtonSvgs } from './lib/buttons.mjs';
import { buildActivityGridSvg, buildLanguagesSvg, buildLogSvg } from './lib/telemetry.mjs';
import { buildCommsSvg, buildFooterSvg } from './lib/comms.mjs';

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

const results = [
  buildHeroSvg(tokens, config, profileData),
  buildTickerSvg(tokens, config, profileData),
  ...buildHeaderSvgs(tokens),
  buildBriefingSvg(tokens, config),
  buildPlatesSvg(tokens, config, profileData),
  buildLoadoutSvg(tokens),
  ...buildMissionSvgs(tokens, config),
  ...buildButtonSvgs(tokens),
  buildActivityGridSvg(tokens, profileData),
  buildLanguagesSvg(tokens, profileData),
  buildLogSvg(tokens, profileData),
  buildCommsSvg(tokens, config),
  buildFooterSvg(tokens, config, profileData),
];

const builtSvgs = [];
const allTexts = [];

for (const { filename, svg, audit } of results) {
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
