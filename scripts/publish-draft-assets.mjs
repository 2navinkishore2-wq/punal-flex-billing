/**
 * Replace the assets of the existing DRAFT GitHub release for this version.
 *
 * Why a script: the draft must keep its identity (so the notes/commit stay),
 * but the previously uploaded binaries are stale — they were built before the
 * Save Invoice fix and the UI migration. GitHub cannot overwrite an asset, so
 * each old asset is deleted and the rebuilt file uploaded in its place.
 *
 * Auth: a token is read from GITHUB_TOKEN (never committed or logged).
 * Usage: GITHUB_TOKEN=… node scripts/publish-draft-assets.mjs
 */
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

const OWNER = '2navinkishore2-wq';
const REPO = 'punal-flex-billing';
const TAG = 'v1.4.0';
const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.error('GITHUB_TOKEN is required.');
  process.exit(2);
}

const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'punal-flex-billing-release'
};

const ASSETS = [
  'release/Punal-Flex-Billing-v1.4.0-Setup.exe',
  'release/Punal-Flex-Billing-v1.4.0-Setup.exe.blockmap',
  'release/latest.yml',
  'release/Punal-Flex-Billing-v1.4.0-test.apk',
  'release/SHA256SUMS.txt'
];

const MIME = {
  '.exe': 'application/octet-stream',
  '.blockmap': 'application/octet-stream',
  '.apk': 'application/vnd.android.package-archive',
  '.yml': 'text/yaml',
  '.txt': 'text/plain'
};

function mimeFor(file) {
  const ext = file.slice(file.lastIndexOf('.'));
  return MIME[ext] || 'application/octet-stream';
}

async function api(path, init = {}) {
  const res = await fetch(`${API}${path}`, { ...init, headers: { ...headers, ...(init.headers || {}) } });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { res, json, text };
}

async function main() {
  // The release is a draft, so it is not reachable by tag — list releases.
  const list = await api('/releases?per_page=50');
  if (!list.res.ok) throw new Error(`list releases failed: ${list.res.status} ${list.text.slice(0, 200)}`);
  // Force-moving the git tag makes GitHub orphan a draft's tag name
  // ("untagged-…"), so fall back to the draft whose name carries the version.
  const release =
    (list.json || []).find((r) => r.tag_name === TAG && r.draft) ||
    (list.json || []).find((r) => r.draft && r.name && r.name.includes(TAG));
  if (!release) throw new Error(`no DRAFT release found for ${TAG}`);
  console.log(`draft release ${release.id} (${release.tag_name}) — ${release.assets.length} existing asset(s)`);

  for (const asset of release.assets) {
    const del = await api(`/releases/assets/${asset.id}`, { method: 'DELETE' });
    if (!del.res.ok && del.res.status !== 404) {
      throw new Error(`delete ${asset.name} failed: ${del.res.status}`);
    }
    console.log(`  removed old asset ${asset.name}`);
  }

  for (const file of ASSETS) {
    const bytes = await readFile(join(process.cwd(), file));
    const name = file.split('/').pop();
    const res = await fetch(
      `https://uploads.github.com/repos/${OWNER}/${REPO}/releases/${release.id}/assets?name=${encodeURIComponent(name)}`,
      {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': mimeFor(file),
          'Content-Length': String(bytes.length)
        },
        body: bytes
      }
    );
    const text = await res.text();
    if (res.status !== 201) throw new Error(`upload ${name} failed: ${res.status} ${text.slice(0, 300)}`);
    const meta = JSON.parse(text);
    console.log(`  uploaded ${meta.name} (${meta.size} B)`);
  }

  const notes = await readFile(join(process.cwd(), 'RELEASE_NOTES.md'), 'utf8');
  const patch = await api(`/releases/${release.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ body: notes, name: 'Punal Flex Billing v1.4.0', tag_name: TAG })
  });
  if (!patch.res.ok) throw new Error(`update notes failed: ${patch.res.status} ${patch.text.slice(0, 200)}`);
  console.log('release notes updated');

  const verify = await api(`/releases/${release.id}`);
  console.log(
    `final assets: ${(verify.json?.assets || []).map((a) => `${a.name} (${a.size} B)`).join(', ')}`
  );
  console.log(`draft: ${verify.json?.draft}  published_at: ${verify.json?.published_at}`);
  for (const file of ASSETS) console.log(`  ${file}: ${(await stat(file)).size} B`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
