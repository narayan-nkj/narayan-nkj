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
import { buildSocialPngs } from './lib/social.mjs';

const args = new Set(process.argv.slice(2));
const skipSocial = args.has('--no-social');

const tokens = loadTokens();
const config = loadConfig();

const profileDataPath = path.join(ROOT, 'data', 'profile.json');
const profileData = fs.existsSync(profileDataPath)
  ? JSON.parse(fs.readFileSync(profileDataPath, 'utf8'))
  : {
      lastSyncDate: new Date().toISOString().slice(0, 10),
      generatedAtUtc: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
      totalCommits12Mo: 0,
      publicRepos: 0,
      currentStreak: 0,
      longestStreak: 0,
      weeks: [],
      languages: [],
      recentEvents: [],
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

// Assemble README.md from README.tpl.md
function renderButtonLink(href, imgName, alt) {
  return `  <a href="${href}"><img src="./assets/${imgName}" alt="${alt}" width="180"></a>`;
}

const missionLinks = [
  {
    svg: 'mission-01.svg',
    alt: 'Mission 01: S.A.G.A.R. - Ocean-X (SIH 2026 PS 26057) — 14-stage sidescan-sonar pipeline for seabed anomaly detection.',
    repo: 'https://github.com/narayan-nkj/SagaRSonaR',
    buttons: [
      ['https://github.com/narayan-nkj/SagaRSonaR', 'btn-source.svg', 'Source code for S.A.G.A.R. - Ocean-X'],
      ['https://huggingface.co/datasets/narayan-nkj/sagar-sss', 'btn-dataset.svg', 'Sonar dataset on Hugging Face'],
    ],
  },
  {
    svg: 'mission-02.svg',
    alt: 'Mission 02: ClaimCheck — Fail-closed evidence gate for ad claims: ALLOW / REVIEW / BLOCK.',
    repo: 'https://github.com/narayan-nkj/claimcheck-retail-media',
    buttons: [
      ['https://github.com/narayan-nkj/claimcheck-retail-media', 'btn-source.svg', 'Source code for ClaimCheck'],
      ['https://claimcheck-ruddy-nu.vercel.app', 'btn-live.svg', 'Live ClaimCheck deployment'],
    ],
  },
  {
    svg: 'mission-03.svg',
    alt: 'Mission 03: NCPOR Polar Twin — Digital twin for Maitri & Bharati stations: telemetry, alerts, logistics.',
    repo: 'https://github.com/narayan-nkj/SIH26060',
    buttons: [
      ['https://github.com/narayan-nkj/SIH26060', 'btn-source.svg', 'Source code for NCPOR Polar Twin'],
      ['https://ncporpolartwin.vercel.app', 'btn-live.svg', 'Live NCPOR Polar Twin deployment'],
    ],
  },
  {
    svg: 'mission-04.svg',
    alt: 'Mission 04: PhantomDeps — Static-AST gate that blocks hallucinated npm packages before install.',
    repo: 'https://github.com/narayan-nkj/phantomdeps',
    buttons: [
      ['https://github.com/narayan-nkj/phantomdeps', 'btn-source.svg', 'Source code for PhantomDeps'],
      ['https://github.com/narayan-nkj/phantomdeps/blob/main/docs/product-contract.md', 'btn-docs.svg', 'Product contract documentation for PhantomDeps'],
    ],
  },
  {
    svg: 'mission-05.svg',
    alt: 'Mission 05: TaskFlow — Calm deadline inspector for students, hackathons and dev workflows.',
    repo: 'https://github.com/narayan-nkj/Taskflow',
    buttons: [
      ['https://github.com/narayan-nkj/Taskflow', 'btn-source.svg', 'Source code for TaskFlow'],
      ['https://taskflow-five-nu-26.vercel.app', 'btn-live.svg', 'Live TaskFlow deployment'],
    ],
  },
  {
    svg: 'mission-06.svg',
    alt: 'Mission 06: Portfolio Suite — Editorial portfolio of full-stack builds and research.',
    repo: 'https://github.com/narayan-nkj/Narayan.nkj',
    buttons: [
      ['https://github.com/narayan-nkj/Narayan.nkj', 'btn-source.svg', 'Source code for Portfolio Suite'],
      ['https://narayan-nkj.vercel.app', 'btn-live.svg', 'Live portfolio website'],
    ],
  },
];

const missionsBlock = missionLinks
  .map((m) => {
    const card = `<p align="center">\n  <a href="${m.repo}">\n    <img src="./assets/${m.svg}" alt="${m.alt}" width="100%">\n  </a>\n</p>`;
    const btns = `<p align="right">\n${m.buttons.map(([url, img, alt]) => renderButtonLink(url, img, alt)).join('\n')}\n</p>`;
    return `${card}\n\n${btns}`;
  })
  .join('\n\n');

const commsCfg = config.comms || {};
const commsOrder = [
  { key: 'portfolio', img: 'btn-portfolio.svg', alt: 'Portfolio website' },
  { key: 'linkedin', img: 'btn-linkedin.svg', alt: 'LinkedIn profile' },
  { key: 'email', img: 'btn-email.svg', alt: 'Send email', prefix: 'mailto:' },
  { key: 'instagram', img: 'btn-instagram.svg', alt: 'Instagram profile' },
];

const activeComms = commsOrder
  .map((item) => {
    const raw = (commsCfg[item.key] || '').trim();
    if (!raw) return null;
    const href = item.prefix && !raw.startsWith(item.prefix) ? `${item.prefix}${raw}` : raw;
    return renderButtonLink(href, item.img, item.alt);
  })
  .filter(Boolean);

const commsButtonsBlock = activeComms.length > 0
  ? `<p align="center">\n${activeComms.join('\n')}\n</p>`
  : '';

const tplPath = path.join(ROOT, 'README.tpl.md');
const tpl = fs.readFileSync(tplPath, 'utf8');

const commitsStr = Number(profileData.totalCommits12Mo || 0).toLocaleString('en-US');
const reposStr = String(Number(profileData.publicRepos || 0));
const langAlt = (profileData.languages || [])
  .map((l) => `${l.name} ${l.percent}%`)
  .join(', ');

const renderedReadme = tpl
  .replace('{{HERO_LINK}}', commsCfg.portfolio || 'https://narayan-nkj.vercel.app')
  .replace('{{TICKER_ALT}}', `Last sync ${profileData.lastSyncDate}, ${commitsStr} commits in 12 months, ${reposStr} public repos, IIT Madras, BPPIMT, India IST`)
  .replace('{{PLATES_ALT}}', `${commitsStr} commits past 12 months, ${reposStr} non-fork public repos, 14 S.A.G.A.R. sonar stages, 77K+ ClaimCheck ops/sec`)
  .replace('{{MISSIONS_BLOCK}}', missionsBlock)
  .replace('{{ACTIVITY_ALT}}', `${commitsStr} contributions, current streak ${profileData.currentStreak || 0} days, longest streak ${profileData.longestStreak || 0} days`)
  .replace('{{LANGUAGES_ALT}}', langAlt || 'Public repository language breakdown')
  .replace('{{COMMS_BUTTONS_BLOCK}}', commsButtonsBlock)
  .replace('{{LAST_SYNC_ALT}}', profileData.generatedAtUtc || profileData.lastSyncDate);

fs.writeFileSync(path.join(ROOT, 'README.md'), renderedReadme, 'utf8');
console.log('[OK] Assembled README.md from README.tpl.md');

if (!skipSocial) {
  const socialOuts = buildSocialPngs(tokens, config);
  console.log(`[OK] Generated ${socialOuts.length} social PNGs and avatar in assets/social/`);
}
