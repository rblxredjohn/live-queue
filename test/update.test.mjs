import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { Updater, newer, readNotes, unzip, FRESH } from '../src/update.mjs';

// Makes a small zip, the way Windows does.
function makeZip(files) {
  const parts = [], list = []; let at = 0;
  for (const [name, text] of files) {
    const n = Buffer.from(name), raw = Buffer.from(text), data = zlib.deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, data); list.push(c, n); at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(list), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, e]);
}
const GOOD = [['Live Queue/Live Queue.exe', 'new exe'], ['Live Queue\\app\\server.mjs', 'new server'], ['Live Queue/app/public/', ''], ['Live Queue/app/public/control.html', '<p>new</p>']];
async function shop({ zip = makeZip(GOOD), tag = 'v3.4.0', digest, cut, ...more } = {}) { // a pretend GitHub
  const s = http.createServer((q, r) => {
    if (q.url === '/zip') { r.writeHead(200, { 'content-length': zip.length }); if (cut) { r.write(zip.subarray(0, 50)); return setTimeout(() => r.destroy(), 20); } return r.end(zip); }
    if (tag === 'down') { r.writeHead(503); return r.end(); }
    r.end(JSON.stringify({ tag_name: tag, body: '# Hi\n\n* **New** [theme](https://x.y)\n* Faster\n\nDownload below', assets: [{ name: 'Live.Queue.app.zip', size: zip.length, digest: digest ?? `sha256:${createHash('sha256').update(zip).digest('hex')}`, browser_download_url: `http://127.0.0.1:${s.address().port}/zip` }], ...more }));
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); return { feed: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() };
}
async function run(o = {}, { folder = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-')), release = '3.3.0' } = {}) {
  const x = await shop(o); let ready = 0; const u = new Updater({ release, folder, feed: x.feed, onReady: () => { ready++; } }); const r = await u.check(); await u.install(); x.close(); return { u, r, folder, ready };
}
const fresh = (x) => path.join(x.folder, FRESH);

test('update: only a higher version counts as new', () => {
  assert.deepEqual([['3.4.0', '3.3.9'], ['v3.10.0', '3.9.0'], ['4', '3.9.9'], ['3.3.0', '3.3.0'], ['3.2.9', '3.3.0'], ['', '3.3.0'], ['nonsense', '3.3.0']].map(([a, b]) => newer(a, b)), [true, true, true, false, false, false, false]);
  assert.deepEqual(readNotes('# Hi\n* **New** [theme](https://x.y)\r\n- Two\nplain'), ['New theme', 'Two']);
});
test('update: found, downloaded, checked, unpacked, and then the app restarts once', async () => {
  const x = await run(); assert.equal(x.u.s.state, 'restarting'); assert.equal(x.ready, 1); assert.deepEqual(x.u.s.notes, ['New theme', 'Faster']); assert.equal(x.u.view().canInstall, true);
  assert.equal(fs.readFileSync(path.join(fresh(x), 'Live Queue.exe'), 'utf8'), 'new exe'); assert.equal(fs.readFileSync(path.join(fresh(x), 'app', 'server.mjs'), 'utf8'), 'new server');
});
test('update: nothing to do when you have the newest version, or it is a draft or a test version', async () => {
  for (const o of [{ tag: 'v3.3.0' }, { tag: 'v3.1' }, { draft: true }, { prerelease: true }]) { const x = await run(o); assert.equal(x.u.s.state, 'none'); assert.equal(x.ready, 0); }
  const x = await run({ tag: 'down' }); assert.equal(x.u.s.state, 'none'); assert.match(x.r.error, /internet/);
});
test('update: a damaged, cut off or wrong download never touches the app', async () => {
  const bad = makeZip([['Live Queue/readme.txt', 'hello']]), sneaky = makeZip([...GOOD, ['Live Queue/../../evil.txt', 'x']]);
  for (const [o, why] of [[{ digest: `sha256:${'0'.repeat(64)}` }, /damaged/], [{ digest: '' }, /not ready/], [{ cut: true }, /did not finish/], [{ zip: bad }, /unpacked/], [{ zip: sneaky }, /unpacked/], [{ zip: Buffer.from('not a zip at all, just words in a file') }, /unpacked/], [{ assets: [] }, /not ready/]]) {
    const x = await run(o); assert.equal(x.u.s.state, 'failed'); assert.match(x.u.s.error, why); assert.equal(x.ready, 0); assert.deepEqual(fs.readdirSync(x.folder), [], 'nothing left behind'); assert.equal(fs.existsSync(path.join(x.folder, '..', 'evil.txt')), false);
  }
});
test('update: can be tried again, and needs a folder it may change', async () => {
  const x = await run({ cut: true }), y = await shop(); x.u.feed = y.feed; await x.u.check(); assert.equal(x.u.s.state, 'ready'); await x.u.install(); assert.equal(x.u.s.state, 'restarting'); y.close();
  const gone = await run({}, { folder: path.join(os.tmpdir(), 'not', 'there') }); assert.match(gone.u.s.error, /not allowed/); const code = await run({}, { folder: null }); assert.match(code.u.s.error, /GitHub/); assert.equal(code.u.view().canInstall, false);
});
test('update: real downloads only come from this project on GitHub', async () => {
  const x = await shop(), u = new Updater({ release: '3.3.0', folder: os.tmpdir(), feed: x.feed }); u.test = false; await u.check(); await u.install(); x.close(); assert.equal(u.s.state, 'failed'); assert.match(u.s.error, /not ready/);
});
