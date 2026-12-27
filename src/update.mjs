// Looks for a newer Live Queue on GitHub and, when you press Update now, downloads and checks it.
// The Windows starter (win/main.go) then swaps the files and opens the app again.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';

export const REPO = 'rblxredjohn/live-queue';
export const PAGE = `https://github.com/${REPO}/releases/latest`;
export const RESTART = 42; // the app starts again with the new files when the queue ends with this number
export const FRESH = 'update-files'; // where the new files wait until they are swapped in
const FEED = `https://api.github.com/repos/${REPO}/releases/latest`, BIGGEST = 200e6;

export const newer = (a, b) => { const [x, y] = [a, b].map((v) => String(v).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0)); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false; };
// The bullets of the release text, as plain words.
export const readNotes = (body) => String(body ?? '').split(/\r?\n/).map((l) => /^\s*[*-]\s+(.+)$/.exec(l)?.[1]).filter(Boolean).map((l) => l.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').trim().slice(0, 240)).slice(0, 12);

// Unpacks a zip into a folder and leaves out the one folder everything sits in.
export function unzip(zip, into) {
  let end = zip.length - 22; while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  const root = path.resolve(into), files = []; let at = zip.readUInt32LE(end + 16);
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error('damaged zip');
    const method = zip.readUInt16LE(at + 10), packed = zip.readUInt32LE(at + 20), size = zip.readUInt32LE(at + 24), name = zip.readUInt16LE(at + 28), start = zip.readUInt32LE(at + 42);
    const full = zip.toString('utf8', at + 46, at + 46 + name).replaceAll('\\', '/'); at += 46 + name + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    const rel = full.split('/').slice(1).join('/'); if (!rel || rel.endsWith('/')) continue;
    const to = path.resolve(root, rel); if (!to.startsWith(root + path.sep)) throw new Error('a file wants to leave the folder');
    const data = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28), raw = zip.subarray(data, data + packed);
    const out = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: BIGGEST }) : null; if (!out || out.length !== size) throw new Error('damaged zip');
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, out, { mode: 0o755 }); files.push(rel);
  }
  return files;
}

const plain = (message) => Object.assign(new Error(message), { plain: true });
export class Updater {
  // folder = where the app is, or null when it cannot replace itself (run from the code). feed is only changed by tests.
  constructor({ release, folder = null, feed, onChange = () => {}, onReady = () => {} }) {
    Object.assign(this, { release, folder, feed: feed || FEED, test: !!feed, onChange, onReady }); this.s = { state: 'none', latest: '', notes: [], percent: 0, error: '' }; this.asset = null;
  }
  view() { return { ...this.s, canInstall: !!this.folder }; }
  set(p) { Object.assign(this.s, p); this.onChange(); }
  get busy() { return ['downloading', 'restarting'].includes(this.s.state); }

  async check() {
    if (this.busy) return this.s;
    try {
      const r = await fetch(this.feed, { headers: { accept: 'application/vnd.github+json', 'user-agent': `live-queue/${this.release}` }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`answer ${r.status}`);
      const d = await r.json(), latest = String(d.tag_name ?? '').replace(/^v/, '');
      if (this.busy) return this.s;
      if (d.draft || d.prerelease || !newer(latest, this.release)) { this.asset = null; this.set({ state: 'none', latest: '', notes: [], error: '' }); return this.s; }
      this.asset = (d.assets ?? []).find((a) => /app\.zip$/i.test(a.name)) ?? null;
      this.set({ state: 'ready', latest, notes: readNotes(d.body), error: '' });
    } catch (e) { return { ...this.s, error: 'Could not look for updates. Check your internet and try again.' }; }
    return this.s;
  }

  async install() {
    if (this.busy || !['ready', 'failed'].includes(this.s.state)) return;
    try {
      if (!this.folder) throw plain('This copy cannot update itself. Get the new version from GitHub.');
      const a = this.asset, want = /^sha256:([0-9a-f]{64})$/i.exec(a?.digest ?? '')?.[1].toLowerCase();
      if (!a || !want || (!this.test && !String(a.browser_download_url).startsWith(`https://github.com/${REPO}/releases/download/`))) throw plain('The new version is not ready to install yet. Try again later, or get it from GitHub.');
      this.set({ state: 'downloading', percent: 0, error: '' });
      const fresh = path.join(this.folder, FRESH);
      try { fs.rmSync(fresh, { recursive: true, force: true }); fs.mkdirSync(fresh); }
      catch { throw plain('Live Queue is not allowed to change its own folder. Move the folder to your Desktop or Documents and try again.'); }
      let zip; try { zip = await this.download(a); } catch { throw plain('The download did not finish. Check your internet and try again.'); }
      if (createHash('sha256').update(zip).digest('hex') !== want) throw plain('The download arrived damaged, so nothing was changed. Try again.');
      try { const files = unzip(zip, fresh); for (const must of ['Live Queue.exe', 'app/server.mjs', 'app/public/control.html']) if (!files.includes(must)) throw new Error(`${must} is missing`); }
      catch (e) { throw plain(e.code === 'ENOSPC' ? 'There is not enough free space on this drive.' : 'The new version could not be unpacked, so nothing was changed. Try again.'); }
      this.set({ state: 'restarting', percent: 100 }); this.onReady();
    } catch (e) {
      if (this.folder) try { fs.rmSync(path.join(this.folder, FRESH), { recursive: true, force: true }); } catch {}
      this.set({ state: 'failed', error: e.plain ? e.message : 'The update did not work, and nothing was changed. Try again.' });
    }
  }
  async download(a) {
    const r = await fetch(a.browser_download_url, { headers: { 'user-agent': `live-queue/${this.release}` }, signal: AbortSignal.timeout(15 * 60e3) }); if (!r.ok) throw new Error(`answer ${r.status}`);
    const parts = []; let got = 0; const total = a.size || Number(r.headers.get('content-length')) || 1;
    for await (const p of r.body) { got += p.length; if (got > BIGGEST) throw new Error('too big'); parts.push(p); const percent = Math.min(99, Math.floor(got / total * 100)); if (percent >= this.s.percent + 4) this.set({ percent }); }
    return Buffer.concat(parts);
  }
}
