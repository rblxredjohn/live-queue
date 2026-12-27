// Builds the Windows app into out/. Needs Node.js 20 or newer, and Go for the .exe.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';

const RELEASE = process.env.QUEUE_RELEASE || JSON.parse(fs.readFileSync('package.json', 'utf8')).version; // the other name is only for testing updates
const OUT = path.join('out', 'Live Queue'), APP = path.join(OUT, 'app');
fs.rmSync('out', { recursive: true, force: true });
fs.mkdirSync(APP, { recursive: true });

const made = await build({
  entryPoints: ['src/server.mjs'], bundle: true, platform: 'node', format: 'esm', target: 'node20', minifyWhitespace: true, legalComments: 'none', logLevel: 'error', metafile: true,
  define: { __RELEASE__: JSON.stringify(RELEASE) }, outfile: path.join(APP, 'server.mjs'), banner: { js: "import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);" },
});
fs.cpSync('public', path.join(APP, 'public'), { recursive: true });
fs.copyFileSync('LICENSE', path.join(OUT, 'LICENSE.txt'));

// The licenses of everything inside server.mjs have to travel with the app.
// A few packages ship no license file. Theirs is in the readme or at the top of their code.
function withoutFile(dir, p) {
  const readme = fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), at = readme.search(/^(#+ *)?licen[sc]e\s*$/im), parts = new Set(at >= 0 ? [readme.slice(at).trim()] : []);
  for (const f of Object.keys(made.metafile.inputs)) if (f.replaceAll('\\', '/').startsWith(`${dir}/`)) {
    const top = /^(?:\/\/.*\r?\n)+/.exec(fs.readFileSync(f, 'utf8'))?.[0]; if (/copyright/i.test(top ?? '')) parts.add(top.replace(/^\/\/ ?/gm, '').trim());
  }
  if (/apache/i.test(p.license)) parts.add(fs.readFileSync(path.join('licenses', 'Apache-2.0.txt'), 'utf8').trim());
  if (!parts.size) throw new Error(`No license text found for ${p.name}`);
  return [...parts].join('\n\n');
}
const used = new Set();
for (const file of Object.keys(made.metafile.inputs)) { const m = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file.replaceAll('\\', '/')); if (m) used.add(m[1]); }
const notices = [...used].sort().map((dir) => {
  const p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')), file = fs.readdirSync(dir).find((f) => /^(licen[sc]e|copying)/i.test(f));
  return `${p.name} ${p.version}\nLicense: ${p.license}\n\n${file ? fs.readFileSync(path.join(dir, file), 'utf8').trim() : withoutFile(dir, p)}`;
});
fs.writeFileSync(path.join(OUT, 'Licenses of included parts.txt'), [fs.readFileSync(path.join('public', 'FONTS.txt'), 'utf8').trim(), ...notices].join(`\n\n${'='.repeat(70)}\n\n`) + '\n');

const source = path.join(OUT, 'source'); fs.mkdirSync(source);
for (const f of ['src', 'public', 'test', 'win', 'docs', 'licenses', 'build.mjs', 'package.json', 'package-lock.json', 'icon.ico', 'README.md', 'LICENSE', '.gitignore']) if (fs.existsSync(f)) fs.cpSync(f, path.join(source, f), { recursive: true });

const bat = `@echo off
title Live Queue
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "process.exit(parseInt(process.versions.node)<20?1:0)"
if errorlevel 1 goto oldnode
node "app\\server.mjs"
echo.
echo The queue has stopped.
pause
exit /b 0
:nonode
echo Node.js was not found on this computer.
echo Install it from https://nodejs.org and then open this file again.
pause
exit /b 1
:oldnode
echo Your Node.js is too old for this app. It needs version 20 or newer.
echo Install the latest one from https://nodejs.org and then open this file again.
pause
exit /b 1
`;
fs.writeFileSync(path.join(OUT, 'Backup start (black window).bat'), bat.replaceAll('\n', '\r\n'));

const exe = path.resolve(OUT, 'Live Queue.exe');
execFileSync('go', ['build', '-trimpath', '-ldflags', `-s -w -H windowsgui -X main.release=${RELEASE}`, '-o', exe, '.'], { cwd: 'win', stdio: 'inherit', env: { ...process.env, GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' } });
execFileSync(process.execPath, [path.join('win', 'brand.mjs'), exe, 'icon.ico', RELEASE], { stdio: 'inherit' });
console.log(`Done. Zip the folder "${OUT}" to share it.`);
