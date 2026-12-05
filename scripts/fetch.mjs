import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, loadConfig } from './lib/tokens.mjs';

const config = loadConfig();
const username = config.username || 'narayan-nkj';

function resolveToken() {
  if (process.env.PROFILE_TOKEN && process.env.PROFILE_TOKEN.trim()) {
    return { token: process.env.PROFILE_TOKEN.trim(), hasPrivateScope: true };
  }
  if (process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim()) {
    return { token: process.env.GITHUB_TOKEN.trim(), hasPrivateScope: false };
  }
  try {
    const cliToken = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (cliToken) return { token: cliToken, hasPrivateScope: true };
  } catch {
    // ignore missing gh cli
  }
  return { token: '', hasPrivateScope: false };
}

function computeStreaks(days) {
  let longest = 0;
  let running = 0;
  for (const d of days) {
    if (d.contributionCount > 0) {
      running += 1;
      if (running > longest) longest = running;
    } else {
      running = 0;
    }
  }

  let current = 0;
  let i = days.length - 1;
  // Allow today to still be 0 without resetting yesterday's streak
  if (i >= 0 && days[i].contributionCount === 0) {
    i -= 1;
  }
  while (i >= 0 && days[i].contributionCount > 0) {
    current += 1;
    i -= 1;
  }
  return { currentStreak: current, longestStreak: longest };
}

function summarizeEvent(ev) {
  const date = (ev.created_at || '').slice(0, 10);
  const fullRepo = ev.repo?.name || '';
  const repoShort = fullRepo.includes('/') ? fullRepo.split('/')[1] : fullRepo;
  const p = ev.payload || {};

  if (ev.type === 'PushEvent') {
    const branch = (p.ref || '').replace('refs/heads/', '') || 'main';
    const commitMsg = Array.isArray(p.commits) && p.commits[0]?.message
      ? String(p.commits[0].message).split('\n')[0].trim()
      : '';
    const summary = commitMsg || `pushed to ${branch}`;
    return { date, kind: 'PUSH', repo: repoShort, summary };
  }
  if (ev.type === 'PullRequestEvent') {
    const action = p.action || 'updated';
    const title = p.pull_request?.title ? String(p.pull_request.title).split('\n')[0].trim() : `PR ${action}`;
    return { date, kind: 'PR', repo: repoShort, summary: `${action}: ${title}` };
  }
  if (ev.type === 'ReleaseEvent') {
    const tag = p.release?.tag_name || p.release?.name || 'release';
    return { date, kind: 'RELEASE', repo: repoShort, summary: `${p.action || 'published'} ${tag}` };
  }
  return null;
}

async function main() {
  const { token, hasPrivateScope } = resolveToken();
  if (!token) {
    throw new Error('No GITHUB_TOKEN / PROFILE_TOKEN / gh auth token available.');
  }

  const gqlQuery = `
    query($login: String!) {
      user(login: $login) {
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
          totalCount
          nodes {
            name
            languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node { name }
              }
            }
          }
        }
        contributionsCollection {
          totalCommitContributions
          restrictedContributionsCount
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
        }
      }
    }
  `;

  let gqlJson;
  try {
    const gqlRes = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'narayan-nkj-profile-sync',
      },
      body: JSON.stringify({ query: gqlQuery, variables: { login: username } }),
    });

    if (!gqlRes.ok) {
      throw new Error(`GraphQL API failed with HTTP ${gqlRes.status}`);
    }
    gqlJson = await gqlRes.json();
  } catch (err) {
    if (err?.cause?.code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY') {
      const out = execFileSync(
        'gh',
        ['api', 'graphql', '-f', `query=${gqlQuery}`, '-F', `login=${username}`],
        { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
      );
      gqlJson = JSON.parse(out);
    } else {
      throw err;
    }
  }
  if (gqlJson.errors?.length) {
    throw new Error(`GraphQL error: ${gqlJson.errors.map((e) => e.message).join('; ')}`);
  }

  const user = gqlJson.data?.user;
  if (!user) throw new Error('GraphQL user payload missing.');

  const calendar = user.contributionsCollection?.contributionCalendar;
  const weeks = calendar?.weeks || [];
  const totalCommits12Mo = Number(calendar?.totalContributions || 0);
  const publicRepos = Number(user.repositories?.totalCount || 0);

  // Sanity guard: refuse blank / zeroed states
  if (weeks.length < 40 || totalCommits12Mo <= 0 || publicRepos <= 0) {
    throw new Error(`Insane metrics guard triggered (weeks=${weeks.length}, commits=${totalCommits12Mo}, repos=${publicRepos}). Keeping existing data/profile.json.`);
  }

  const days = weeks.flatMap((w) => w.contributionDays || []);
  const { currentStreak, longestStreak } = computeStreaks(days);

  // Aggregate language bytes across public non-fork repos
  const langMap = new Map();
  for (const repo of user.repositories?.nodes || []) {
    for (const edge of repo.languages?.edges || []) {
      const name = edge.node?.name;
      const size = Number(edge.size || 0);
      if (name && size > 0) {
        langMap.set(name, (langMap.get(name) || 0) + size);
      }
    }
  }
  const sortedLangs = [...langMap.entries()]
    .map(([name, bytes]) => ({ name, bytes }))
    .sort((a, b) => b.bytes - a.bytes);
  const totalLangBytes = sortedLangs.reduce((acc, item) => acc + item.bytes, 0);

  const top5 = sortedLangs.slice(0, 5);
  const otherBytes = sortedLangs.slice(5).reduce((acc, item) => acc + item.bytes, 0);
  const languages = [...top5];
  if (otherBytes > 0) languages.push({ name: 'OTHER', bytes: otherBytes });
  for (const l of languages) {
    l.percent = totalLangBytes > 0 ? Number(((l.bytes / totalLangBytes) * 100).toFixed(1)) : 0;
  }

  // Recent PUBLIC events (last 7 days, excluding bots)
  let rawEvents = [];
  try {
    const evRes = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=100`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'narayan-nkj-profile-sync',
      },
    });
    if (evRes.ok) rawEvents = await evRes.json();
  } catch (err) {
    if (err?.cause?.code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY') {
      const out = execFileSync(
        'gh',
        ['api', `users/${encodeURIComponent(username)}/events/public?per_page=100`],
        { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
      );
      rawEvents = JSON.parse(out);
    }
  }
  let recentEvents = [];
  if (Array.isArray(rawEvents)) {
    const cutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    for (const ev of rawEvents) {
      if (!ev.public) continue;
      if (ev.actor?.login?.endsWith('[bot]')) continue;
      const ts = Date.parse(ev.created_at || '');
      if (!Number.isFinite(ts) || ts < cutoffMs) continue;
      const sum = summarizeEvent(ev);
      if (sum) {
        recentEvents.push(sum);
        if (recentEvents.length >= 6) break;
      }
    }
  }

  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const min = String(now.getUTCMinutes()).padStart(2, '0');

  const nextCore = {
    lastSyncDate: `${yyyy}-${mm}-${dd}`,
    includesPrivateCount: hasPrivateScope,
    publicRepos,
    totalCommits12Mo,
    publicCommitContributions: Number(user.contributionsCollection?.totalCommitContributions || 0),
    currentStreak,
    longestStreak,
    weeks: weeks.slice(-53),
    languages,
    totalLanguageBytes: totalLangBytes,
    recentEvents,
  };

  const outPath = path.join(ROOT, 'data', 'profile.json');
  const forceSync = process.env.FORCE_SYNC === 'true';
  let prevData = null;
  if (fs.existsSync(outPath)) {
    try {
      prevData = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    } catch {
      prevData = null;
    }
  }

  if (prevData && !forceSync) {
    const { generatedAtUtc: _prevTs, ...prevCore } = prevData;
    if (JSON.stringify(prevCore) === JSON.stringify(nextCore)) {
      console.log('[OK] Telemetry unchanged since last sync; skipping timestamp bump.');
      return;
    }
  }

  const payload = {
    generatedAtUtc: `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`,
    ...nextCore,
  };

  fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`[OK] Updated data/profile.json: ${totalCommits12Mo} commits/12mo, ${publicRepos} repos, ${currentStreak}d/${longestStreak}d streaks, ${recentEvents.length} recent public ops.`);
}

main().catch((err) => {
  console.error(`[ERROR] ${err.message}`);
  process.exit(1);
});
