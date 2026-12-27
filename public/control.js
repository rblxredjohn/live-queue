const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const n = (x) => x.toLocaleString('en-GB');
const LEVELS = ['#1b8f41', '#1c6fdb', '#7a41de', '#cf2a80', '#d4530a', '#0b8080', '#96432f', '#4248c4'];
const levelColor = (l) => (l === 'front' ? S.settings.colors.front : l >= 0 ? S.settings.tiers[l]?.color || LEVELS[l % LEVELS.length] : S.settings.colors.wait);
const inkOn = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return 1.05 / (.2126 * r + .7152 * g + .0722 * b + .05) >= 3 ? '#fff' : '#16203a'; };
function ask(text, { yes = 'Yes', value } = {}) { // a question inside the page: true or false, or the typed text
  const d = $('ask'), typed = value !== undefined; $('askText').textContent = text; $('askYes').textContent = yes; $('askInput').hidden = !typed; $('askInput').value = value ?? '';
  d.returnValue = 'no'; d.showModal(); if (typed) $('askInput').select();
  return new Promise((done) => { $('askNo').onclick = () => d.close('no'); d.onclose = () => done(d.returnValue === 'yes' ? (typed ? $('askInput').value.trim() : true) : false); });
}
const spots = (x) => `${n(x)} spot${x === 1 ? '' : 's'}`;
const coins = (x) => `${n(x)} coin${x === 1 ? '' : 's'}`;
const title = (e) => e.roblox || e.nickname;
const W = () => (S.settings.entryType === 'game' ? { name: 'game name', next: 'Next game', start: 'Review now' } : { name: 'Roblox name', next: 'Next player', start: 'Play now' });
let S = null, toastTimer;

function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2600); }
async function act(action, extra = {}, quiet) {
  try {
    const r = await fetch('/do', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...extra }) }).then((x) => x.json());
    if (r.error && !quiet) toast(r.error);
    return r;
  } catch { toast('The queue app is not running.'); return {}; }
}
async function copy(text, what) {
  try { await navigator.clipboard.writeText(text); toast(`Copied ${what ?? text}`); }
  catch { toast('Copying was blocked by the browser. Select the text and press Ctrl and C.'); }
}
const profile = (name) => `https://www.roblox.com/users/profile?username=${encodeURIComponent(name)}`;
const gameSearch = (name) => `https://www.roblox.com/discover/?Keyword=${encodeURIComponent(name)}`;
const link = (e) => S.settings.entryType === 'game' ? { href: gameSearch(title(e)), text: 'Find on Roblox' } : { href: profile(title(e)), text: 'Roblox profile' };
const robloxLink = (e) => el('a', { href: link(e).href, target: '_blank', rel: 'noopener', textContent: link(e).text });

const STATUS = {
  off: () => ['Not connected', ''],
  connecting: (t) => [`Connecting to @${t.username}`, ''],
  live: (t) => [`Connected to @${t.username}. ${t.messages ? `${n(t.messages)} chat messages and gifts read so far.` : 'Waiting for the first chat message.'}`, 'good'],
  offline: (t) => [`@${t.username} is not live yet. Checking again every 30 seconds.`, ''],
  notfound: (t) => [`No live found for @${t.username}. Check the spelling, and that you are live. Still trying.`, 'bad'],
  reconnecting: () => ['Connection dropped. Reconnecting now. Your queue is safe.', 'bad'],
  ended: () => ['Your live has ended. The queue is kept, and this reconnects when you go live again.', ''],
  limited: (t) => [`Too many connection tries for now. Trying again in ${Math.ceil(t.wait / 60)} min. A free connection key raises the limit (Setup tab).`, 'bad'],
  key: () => ['TikTok reading needs a free connection key. Add one in the Setup tab.', 'bad'],
  internet: () => ['No internet connection. Trying again every 10 seconds.', 'bad'],
  error: (t) => [`Could not connect. Trying again. ${t.detail ?? ''}`, 'bad'],
};

const rows = new Map();
function row(e) {
  const li = el('li'), pos = el('span', { className: 'pos' }), name = el('b'), meta = el('p');
  const more = el('button', { type: 'button', textContent: 'More' }), box = el('div', { hidden: true }), menu = el('div', { className: 'menu' }, more, box);
  more.setAttribute('aria-expanded', 'false');
  more.onclick = (ev) => { ev.stopPropagation(); const show = box.hidden; closeMenus(); box.hidden = !show; more.setAttribute('aria-expanded', String(show)); if (show) fill(); };
  const item = (text, fn, cls = '') => el('button', { type: 'button', textContent: text, className: cls, onclick: () => { closeMenus(); fn(); } });
  const fill = () => {
    const x = li.entry;
    box.replaceChildren(
      item('Move to front', () => act('toFront', { id: x.id })),
      item('Change name', async () => { const v = await ask(`The ${W().name} for this viewer`, { yes: 'Save', value: x.roblox }); if (v) act('rename', { id: x.id, name: v }); }),
      ...(x.roblox ? [robloxLink(x)] : []),
      item('Remove', () => act('remove', { id: x.id }), 'danger'),
      item('Block from queue', () => act('block', { id: x.id }), 'danger'));
  };
  li.append(pos, el('div', { className: 'who' }, name, meta), el('div', { className: 'acts' },
    li.start = el('button', { type: 'button', onclick: () => act('playNow', { id: li.entry.id }) }),
    el('button', { type: 'button', textContent: 'Copy name', onclick: () => copy(title(li.entry)) }), menu));
  li.update = (x, i) => {
    li.entry = x;
    pos.textContent = i + 1; pos.style.background = levelColor(x.level); pos.style.color = inkOn(levelColor(x.level));
    li.start.textContent = W().start;
    name.textContent = x.roblox || `No ${W().name} yet`;
    name.className = x.roblox ? '' : 'missing';
    meta.replaceChildren();
    if (x.coins) meta.append(el('span', { className: 'coinsText', textContent: `${coins(x.coins)}${x.vip ? ', skipped the whole queue' : x.skipped ? `, skipped ${spots(x.skipped)}` : ''}.  ` }));
    if (x.tiktok || x.nickname !== x.roblox) meta.append(`${x.nickname}${x.tiktok ? ` (@${x.tiktok})` : ''}`);
    if (x.said && !x.roblox) meta.append(`. They typed: ${x.said}`);
    if (x.pinned && !x.vip) meta.append('. Moved to front by you');
  };
  return li;
}
function closeMenus() { document.querySelectorAll('.menu > div').forEach((d) => { d.hidden = true; d.previousSibling.setAttribute('aria-expanded', 'false'); }); }
document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) closeMenus(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });

const put = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
function draw(s) {
  S = s;
  $('lost').hidden = true;
  const t = s.tiktok, on = t.state !== 'off', [text, tone] = (STATUS[t.state] ?? STATUS.error)(t);
  $('status').textContent = text; $('status').dataset.tone = tone;
  $('connectBtn').textContent = on ? 'Disconnect' : 'Connect';
  $('username').disabled = on; put('username', s.settings.username);

  const c = s.current;
  $('nowName').textContent = c ? title(c) : 'Nobody yet';
  $('nowMeta').textContent = c ? [c.tiktok ? `${c.nickname} (@${c.tiktok})` : '', c.coins ? coins(c.coins) : ''].filter(Boolean).join(', ')
    : s.queue.length ? `Press ${W().next} to bring up the first one.` : '';
  if ($('nowButtons').dataset.for !== JSON.stringify(c)) {
    $('nowButtons').dataset.for = JSON.stringify(c);
    $('nowButtons').replaceChildren(...(c ? [
      el('button', { type: 'button', textContent: 'Copy name', onclick: () => copy(title(c)) }), robloxLink(c),
      el('button', { type: 'button', textContent: 'Put back in queue', onclick: () => act('putBack') }),
      el('button', { type: 'button', textContent: 'Done', onclick: () => act('finish') })] : []));
  }
  $('next').textContent = c && !s.queue.length ? 'Finish' : W().next;
  $('nowLabel').textContent = S.settings.texts.nowLabel; $('stoppedSign').textContent = S.settings.texts.doneTitle;

  $('count').textContent = `(${n(s.queue.length)})`;
  const done = s.status === 'done';
  $('stopped').hidden = !done; $('stop').hidden = $('pause').hidden = done;
  $('pause').textContent = s.status === 'paused' ? 'Allow joining' : 'Pause joining';
  $('reopen').textContent = s.queue.length ? `Open again with these ${n(s.queue.length)}` : 'Open again';
  $('empty').hidden = s.queue.length > 0;
  $('empty').textContent = done ? 'The queue is stopped, and nobody is waiting.' : s.open ? `Nobody is waiting yet. When a viewer types ${s.settings.command} and their ${W().name} in your chat, they show up here.` : 'Joining is paused. Press Allow joining to let viewers in.';
  const ids = new Set(s.queue.map((e) => e.id));
  for (const [id, r] of rows) if (!ids.has(id)) { r.remove(); rows.delete(id); }
  s.queue.forEach((e, i) => {
    let r = rows.get(e.id); if (!r) rows.set(e.id, r = row(e));
    r.update(e, i);
    if ($('list').children[i] !== r) $('list').insertBefore(r, $('list').children[i] ?? null);
  });

  $('playedBox').hidden = !s.history.length; $('playedCount').textContent = `(${s.history.length})`;
  $('played').replaceChildren(...s.history.map((e) => el('li', { textContent: title(e) + (e.coins ? `, ${coins(e.coins)}` : '') })));
  $('giftsBox').hidden = !s.waitingGifts.length;
  $('gifts').replaceChildren(...s.waitingGifts.map((g) => el('li', { textContent: `${g.nickname}: ${[g.coins ? coins(g.coins) : '', g.spots ? `${spots(g.spots)} left over` : ''].filter(Boolean).join(', ')}` })));
  $('blockedBox').hidden = !s.blocked.length;
  $('blocked').replaceChildren(...s.blocked.map((b) => el('li', {}, b.name, el('button', { type: 'button', textContent: 'Unblock', onclick: () => act('unblock', { id: b.id }) }))));
  $('log').replaceChildren(...(s.log.length ? s.log.map((l) => el('li', {}, el('time', { textContent: new Date(l.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) }), l.message)) : [el('li', { textContent: 'Joins and gifts will be listed here.' })]));
  fillSettings(s); drawUpdate(s);
  drawLevels(s); drawLinks(s);
  $('keyState').textContent = s.hasKey ? 'A key is saved. Save an empty box to remove it.' : 'No key saved.';
}

$('connect').onsubmit = (e) => { e.preventDefault(); S?.tiktok.state !== 'off' ? act('disconnect') : act('connect', { username: $('username').value }); };
$('next').onclick = () => act('next');
$('pause').onclick = () => act('status', { status: S.status === 'paused' ? 'open' : 'paused' });
$('stop').onclick = () => act('status', { status: 'done' });
$('reopen').onclick = () => act('status', { status: 'open' });
$('add').onsubmit = (e) => { e.preventDefault(); if ($('addName').value.trim()) act('add', { name: $('addName').value }); $('addName').value = ''; };
const fresh = async () => { if (!S.queue.length || await ask(`Start a new queue? This removes the ${S.queue.length} people waiting. Gift coins from people who never got their turn are kept.`, { yes: 'Start a new queue' })) act('reset'); };
$('reset').onclick = $('fresh').onclick = fresh;
$('practiceJoin').onclick = () => act('practiceJoin');
$('clearGifts').onclick = async () => { if (await ask('Clear all saved gifts? These viewers lose the coins they have saved here.', { yes: 'Clear' })) act('clearGifts'); };
// In the app, outside links open in your normal browser, where you are signed in.
document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="https:"]'); if (a && S?.app) { e.preventDefault(); act('openLink', { url: a.href }); } });
addEventListener('beforeunload', (e) => { if (S?.app && S.tiktok.state === 'live') { e.preventDefault(); e.returnValue = ''; } });
$('keyForm').onsubmit = (e) => { e.preventDefault(); act('key', { value: $('key').value }); $('key').value = ''; toast('Saved'); };
$('refresh').onclick = async () => { const r = await act('refresh'); if (r.ok) toast(r.pages ? `Refreshed ${r.pages} open graphic${r.pages === 1 ? '' : 's'}` : 'No stream graphic is open right now'); };
$('linkKind').onchange = () => { linkSign = ''; drawLinks(S); };

// ---------- coin levels ----------
let levelSign = '', editing = false;
function levelRow(t, i) {
  const box = el('div', { className: 'level' }), c = el('input', { type: 'number', min: 1, value: t.coins }), s = el('input', { type: 'number', min: 1, value: t.spots }), dot = el('input', { type: 'color', value: t.color || LEVELS[i % LEVELS.length] });
  c.setAttribute('aria-label', 'Coins'); s.setAttribute('aria-label', 'Spots'); dot.setAttribute('aria-label', 'Color of this level');
  box.append(dot, c, 'coins skip', s, 'spots', el('button', { type: 'button', textContent: 'Remove', onclick: () => { box.remove(); edited(); } }));
  return box;
}
const readLevels = () => ({ tiers: [...$('levelRows').children].map((r) => { const [color, c, s] = r.querySelectorAll('input'); return { coins: c.value, spots: s.value, color: color.value }; }), frontCoins: $('frontCoins').value, colors: { front: $('frontColor').value } });
function edited() {
  editing = true; $('saveLevels').disabled = false; const { tiers } = readLevels(), t = tiers.map((x) => ({ coins: +x.coins, spots: +x.spots })).filter((x) => x.coins > 0 && x.spots > 0 && x.coins <= 20000);
  note(''); // tell them when a level is a worse deal than smaller gifts
  for (const x of t) {
    const best = new Array(x.coins + 1).fill(0), rest = t.filter((y) => y !== x);
    for (let c = 1; c <= x.coins; c++) { best[c] = best[c - 1]; for (const y of rest) if (y.coins <= c) best[c] = Math.max(best[c], best[c - y.coins] + y.spots); }
    if (best[x.coins] > x.spots) { note(`${coins(x.coins)} sent as smaller gifts already skip ${spots(best[x.coins])}, so viewers will get that instead of ${n(x.spots)}.`); break; }
  }
}
function note(text, bad) { $('levelNote').hidden = !text; $('levelNote').textContent = text; $('levelNote').className = bad ? 'hint bad' : 'hint'; }
function drawLevels(s) {
  const sign = JSON.stringify([s.settings.tiers, s.settings.frontCoins, s.settings.colors.front]);
  if (sign === levelSign || editing) return; levelSign = sign;
  $('levelRows').replaceChildren(...s.settings.tiers.map(levelRow)); $('frontCoins').value = s.settings.frontCoins; $('frontColor').value = s.settings.colors.front;
  $('practiceGifts').replaceChildren(...[...s.settings.tiers.map((t) => t.coins), s.settings.frontCoins].map((c) => el('button', { type: 'button', textContent: n(c), onclick: () => act('practiceGift', { coins: c }) })));
}
$('levels').oninput = edited;
$('addLevel').onclick = () => {
  if ($('levelRows').children.length >= 8) return note('8 levels is the most that fits on stream.', true);
  const last = readLevels().tiers.at(-1); $('levelRows').append(levelRow({ coins: last ? Math.round(+last.coins * 1.5) || 10 : 10, spots: last ? Math.round(+last.spots * 1.5) || 1 : 1 }, $('levelRows').children.length)); edited();
};
$('levels').onsubmit = async (e) => {
  e.preventDefault(); const r = await act('settings', { settings: readLevels() }, true);
  if (r.error) return note(r.error, true);
  editing = false; levelSign = ''; note(''); $('saveLevels').disabled = true; drawLevels(S); toast('Levels saved. Your stream shows them now');
};

// ---------- links ----------
let linkSign = '';
function drawLinks(s) {
  const kind = $('linkKind').value, base = s.links[kind], end = kind === 'backup' ? '#tiktok.studio' : '';
  const size = (k) => Sizes.px[k](s.settings).join(' wide, ') + ' high';
  const list = [['Queue list', '/overlay', size('list')], ['Slim banner', '/banner?slim', size('slim')], ['Banner', '/banner', size('banner')]];
  const sign = JSON.stringify([base, end, list]); if (sign === linkSign) return; linkSign = sign;
  $('links').replaceChildren(...list.map(([name, path, size]) => {
    const input = el('input', { readOnly: true, value: base + path + end }); input.setAttribute('aria-label', `${name} link`);
    return el('div', { className: 'link' }, el('p', {}, `${name} `, el('small', { textContent: size })), el('div', { className: 'field' }, input,
      el('button', { type: 'button', textContent: 'Copy', onclick: () => copy(input.value, `the ${name.toLowerCase()} link`) })));
  }));
}

// ---------- every other setting: a control with data-set="look.size" saves itself ----------
const THEMES = {
  'Toy box': { colors: { title: '#d62a2a', sign: '#f3f6fb', wait: '#47546c', front: '#ffc62b' }, levels: LEVELS },
  Christmas: { colors: { title: '#c01a20', sign: '#f7fbff', wait: '#1e5038', front: '#ffcd45', snow: '#ffffff' }, levels: ['#2c8a4b', '#2a76c0', '#7c3f9e', '#b32d55', '#b9551b', '#127a80', '#8a4b2a', '#4a5aa8'],
    fx: { fall: 'snow', amount: 50, trim: 'both', lights: 'twinkle', burst: 'flakes', big: 'sleigh' } },
  Night: { colors: { title: '#5a2bd6', sign: '#1b2036', wait: '#2b3454', front: '#ffd45c' }, levels: ['#1f7a86', '#2766d6', '#5b49e0', '#9238cc', '#cc3a86', '#d1553a', '#3a7d4c', '#6d5a8f'] },
  Candy: { colors: { title: '#e8458b', sign: '#fff5fa', wait: '#8566b3', front: '#ffdf5e' }, levels: ['#2f9e79', '#3388d6', '#7d5fe0', '#d6508f', '#e0672c', '#1f97a8', '#b0527c', '#5a62d0'] },
  Forest: { colors: { title: '#2b6b3d', sign: '#f3f1e3', wait: '#4b4b3c', front: '#e9b934' }, levels: ['#5f8a34', '#2b7a70', '#3a6b9f', '#824a86', '#b0522b', '#7c6a1f', '#8a3d3d', '#4a5a8a'] },
  Castle: { colors: { title: '#74201f', sign: '#efe4c9', wait: '#494138', front: '#dcae2f' }, levels: ['#4d7040', '#355f86', '#5d4a86', '#8a3a5c', '#a34f22', '#2f6d68', '#6b4a2f', '#505a78'] },
};
const FONTS = { bungee: 'Bungee', rubik: 'Rubik', lilita: 'Lilita One', titan: 'Titan One', pixel: 'Silkscreen (pixels)', russo: 'Russo One', bangers: 'Bangers', cinzel: 'Cinzel', fredoka: 'Fredoka', oswald: 'Oswald' };
const SHOWS = { now: 'The current game', sender: 'Who sent it', coins: 'Coins next to names', more: 'How many more are waiting', signs: 'Signs with messages', levels: 'Coin levels in the messages', title: 'Title on the banner', cells: 'Coin levels on the banner' };
const WORDS = {
  'Banner': { title1: 'Small line on top', title2: 'Big title' },
  'Joining': { joinA: 'How to join', joinB: 'Line under it', remindA: 'Reminder if a name is missing', remindB: 'Line under it', pausedA: 'When joining is paused', pausedB: 'Line under it' },
  'Queue list': { nowLabel: 'Above the current game', noGame: 'Someone with no name yet', more: 'More people waiting' },
  'When you stop': { doneTitle: 'Big sign', doneText: 'Line under it' },
  'Coins in the messages': { levelA: 'Price', levelB: 'What it skips', levelAll: 'Skips everyone', skipped: 'Someone skipped spots', skippedAll: 'Someone skipped everyone', spot: 'Word for one spot', spots: 'Word for more spots' },
  'Coins on the banner': { offerA: 'Offer', offerB: 'Line under it', cell: 'Each level', cellAll: 'Skips everyone', slimCell: 'Each level, slim banner', slimAll: 'Skips everyone, slim banner' },
};
$('titleFont').replaceChildren(...['bungee', 'rubik', 'lilita', 'titan', 'pixel', 'russo', 'bangers', 'cinzel'].map((v) => el('option', { value: v, textContent: FONTS[v] })));
$('listFont').replaceChildren(...['rubik', 'fredoka', 'lilita', 'pixel', 'russo', 'oswald', 'cinzel'].map((v) => el('option', { value: v, textContent: FONTS[v] })));
const setting = (path, extra = {}) => { const i = el('input', extra); i.dataset.set = path; return i; };
$('shows').replaceChildren(...Object.entries(SHOWS).map(([k, t]) => el('label', { className: 'check' }, setting(`show.${k}`, { type: 'checkbox' }), el('span', { textContent: t }))));
$('words').replaceChildren(...Object.entries(WORDS).map(([h, list]) => el('div', { className: 'panel' }, el('h2', { textContent: h }), ...Object.entries(list).map(([k, t]) => el('label', { className: 'set' }, el('span', { textContent: t }), setting(`texts.${k}`, { maxLength: 60 }))))));
// Leaving Christmas takes its effects along, unless you changed them. Then they are yours and stay.
const same = (a, b) => Object.keys(b).every((k) => a[k] === b[k]);
function pickTheme(t) {
  const now = Object.values(THEMES).find((x) => x.fx && same(S.settings.fx, x.fx));
  act('settings', { settings: { ...(now && !t.fx ? { reset: 'fx' } : {}), colors: t.colors, tiers: S.settings.tiers.map((x, i) => ({ ...x, color: t.levels[i] })), ...(t.fx ? { fx: t.fx } : {}) } });
}
$('themes').replaceChildren(...Object.entries(THEMES).map(([name, t]) => el('button', { type: 'button', onclick: () => pickTheme(t) },
  el('i', {}, ...[t.colors.title, t.colors.sign, t.colors.wait, ...t.levels.slice(0, 3), t.colors.front].map((c) => { const b = el('span'); b.style.background = c; return b; })), name)));
document.addEventListener('change', (e) => {
  const path = e.target.dataset?.set; if (!path) return; const [a, b] = path.split('.'), v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  act('settings', { settings: b ? { [a]: { [b]: v } } : { [a]: v } }); if (['color', 'range', 'checkbox'].includes(e.target.type) || e.target.tagName === 'SELECT') e.target.blur();
});
document.addEventListener('input', (e) => { if (e.target.type === 'range') showValue(e.target); });
const showValue = (i) => { const o = i.closest('.set')?.querySelector('output'); if (o) o.textContent = i.value + (i.dataset.unit ?? ''); };
document.querySelectorAll('[data-reset]').forEach((b) => { b.onclick = async () => { if (b.dataset.reset === 'words' && !await ask('Put all words back to how they were? Your own messages are removed too.', { yes: 'Reset words' })) return; editing = false; levelSign = ''; act('settings', { settings: { reset: b.dataset.reset } }); }; });
let colorSign = '', extraSign = '';
function fillSettings(s) {
  const st = s.settings;
  const colorsNow = JSON.stringify([st.colors, st.tiers]);
  if (colorsNow !== colorSign && document.activeElement?.type !== 'color') {
    colorSign = colorsNow; const one = (value, label, save) => { const i = el('input', { type: 'color', value }); i.onchange = () => save(i.value); return el('label', {}, i, label); };
    $('colors').replaceChildren(...[['title', 'Title'], ['sign', 'Signs'], ['wait', 'Waiting list'], ['front', 'Whole queue'], ['snow', 'Snow']].map(([k, t]) => one(st.colors[k], t, (v) => { document.activeElement.blur(); act('settings', { settings: { colors: { [k]: v } } }); })),
      ...st.tiers.map((t, i) => one(t.color || LEVELS[i % LEVELS.length], coins(t.coins), (v) => { document.activeElement.blur(); act('settings', { settings: { tiers: S.settings.tiers.map((x, k) => (k === i ? { ...x, color: v } : x)) } }); })));
  }
  document.querySelectorAll('[data-set]').forEach((i) => { if (document.activeElement === i) return; const v = i.dataset.set.split('.').reduce((o, k) => o?.[k], st); if (i.type === 'checkbox') i.checked = !!v; else i.value = v ?? ''; if (i.type === 'range') showValue(i); });
  const ex = JSON.stringify(st.extra); if (ex !== extraSign && !$('extras').contains(document.activeElement)) { extraSign = ex; $('extras').replaceChildren(...st.extra.map(extraRow)); }
  $('addExtra').disabled = $('extras').children.length >= 8;
  $('logoNow').hidden = $('logoOff').hidden = !st.logo; if (st.logo) { const src = `/logo?v=${st.logo.v}`; if (!$('logoNow').src.endsWith(src)) $('logoNow').src = src; }
  sizeFrame();
}
function extraRow(m) {
  const a = el('input', { value: m.a, placeholder: 'Your message', maxLength: 40 }), b = el('input', { value: m.b, placeholder: 'Second line (optional)', maxLength: 50 }), box = el('div', { className: 'extra' }, a, b, el('button', { type: 'button', textContent: 'Remove', onclick: () => { box.remove(); saveExtras(); } }));
  a.onchange = b.onchange = saveExtras; a.setAttribute('aria-label', 'Message'); b.setAttribute('aria-label', 'Second line'); return box;
}
const saveExtras = () => act('settings', { settings: { extra: [...$('extras').children].map((x) => { const [a, b] = x.querySelectorAll('input'); return { a: a.value, b: b.value }; }) } });
$('addExtra').onclick = () => { const x = extraRow({ a: '', b: '' }); $('extras').append(x); x.querySelector('input').focus(); };
$('logoFile').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const r = await fetch('/logo', { method: 'POST', headers: { 'content-type': f.type }, body: f }).then((x) => x.json()).catch(() => ({ error: 'That picture could not be saved.' })); toast(r.error ?? 'Picture added to the banner');
};
$('logoOff').onclick = () => act('removeLogo');

// ---------- updates ----------
let later = '', restarting = false, asked = false;
function drawUpdate(s) {
  const u = s.update, busy = u.state === 'downloading' || u.state === 'restarting', live = s.tiktok.state === 'live', failed = u.state === 'failed';
  $('update').hidden = !(busy || failed || (u.state === 'ready' && later !== u.latest && (s.settings.updates || asked)));
  $('updateTitle').textContent = u.state === 'restarting' ? `Opening version ${u.latest}` : busy ? `Downloading version ${u.latest}` : failed ? 'The update did not work' : `Version ${u.latest} is ready`;
  $('updateText').textContent = u.state === 'restarting' ? 'This window comes back by itself in a few seconds.' : busy ? 'Your list and settings are kept.' : failed ? u.error : !u.canInstall ? `You have version ${s.release}.` : live ? 'You can update when your live is over.' : `You have version ${s.release}. Updating takes a few seconds, and your list and settings are kept.`;
  $('updateBar').hidden = !busy; $('updateBar').firstChild.style.width = `${u.percent}%`;
  $('updateNow').hidden = busy || !u.canInstall; $('updateNow').disabled = live; $('updateNow').textContent = failed ? 'Try again' : 'Update now';
  $('updateWhat').hidden = busy || failed || !u.notes.length; $('updateLater').hidden = busy; $('updatePage').hidden = busy || (u.canInstall && !failed); $('updatePage').href = s.releasePage;
  if ($('updateNotes').dataset.for !== u.latest) { $('updateNotes').dataset.for = u.latest; $('updateNotes').replaceChildren(...u.notes.map((t) => el('li', { textContent: t }))); }
  if (busy || failed) showNotes(false);
  $('updateState').textContent = `You have version ${s.release}.${u.state === 'ready' ? ` Version ${u.latest} is ready.` : ''}`;
  if (u.state === 'restarting' && !restarting) { restarting = true; comeBack(s.release); }
}
const showNotes = (on) => { $('updateNotes').hidden = !on; $('updateWhat').setAttribute('aria-expanded', String(on)); $('updateWhat').textContent = on ? 'Hide what is new' : 'What is new'; };
async function comeBack(before) { // the queue restarts with the new files, so wait for it and load the new page
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 700));
    const p = await fetch('/ping').then((r) => r.json()).catch(() => null); if (p && (p.release !== before || i > 8)) return location.reload();
  }
  restarting = false; $('update').hidden = true; $('lost').hidden = false;
}
$('updateNow').onclick = () => act('update');
$('updateWhat').onclick = () => showNotes($('updateNotes').hidden);
$('updateLater').onclick = () => { later = S.update.latest; $('update').hidden = true; };
$('updateCheck').onclick = async () => { $('updateCheck').disabled = true; const r = await act('checkUpdate'); $('updateCheck').disabled = false; later = ''; asked = true; if (r.state) { drawUpdate(S); toast(r.error || (r.state === 'ready' ? `Version ${r.latest} is ready` : 'You have the newest version')); } };
function welcome(release) { // say it once after an update
  try { const before = localStorage.getItem('release'); if (before && before !== release) toast(`You now have version ${release}`); localStorage.setItem('release', release); } catch {}
}

// ---------- tabs and the live preview ----------
let tab = 'queue', view = 'list', doneShown = false;
function openTab(name) {
  tab = name; document.querySelectorAll('[data-page]').forEach((p) => { p.hidden = p.dataset.page !== name; });
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  const spot = document.querySelector(`[data-page=${name}] .spot`); $('preview').hidden = !spot;
  if (spot) { spot.append($('preview')); openView(view); } else { $('frame').removeAttribute('src'); } // nothing runs while the preview is closed
}
function openView(v) {
  view = v; doneShown = false; $('showDone').textContent = 'Show the stop sign'; document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  $('frame').src = { list: '/overlay?preview', slim: '/banner?slim&preview', banner: '/banner?preview' }[v]; sizeFrame();
}
function sizeFrame() {
  if (!S || $('preview').hidden) return; const [w, h] = Sizes.px[view](S.settings), k = Math.min($('frameBox').clientWidth / w, 560 / h);
  $('frame').style.width = `${w}px`; $('frame').style.height = `${h}px`; $('frame').style.transform = `translateX(${($('frameBox').clientWidth - w * k) / 2}px) scale(${k})`; $('frameBox').style.height = `${h * k}px`;
}
addEventListener('resize', sizeFrame);
document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => openTab(b.dataset.tab); });
document.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => openView(b.dataset.view); });
const tellFrame = (m) => $('frame').contentWindow.postMessage(m, location.origin);
document.querySelectorAll('[data-send]').forEach((b) => { b.onclick = () => tellFrame(b.dataset.send); });
$('showDone').onclick = () => { doneShown = !doneShown; tellFrame(doneShown ? 'done' : 'open'); $('showDone').textContent = doneShown ? 'Back to the queue' : 'Show the stop sign'; };
$('tabs').onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const all = [...$('tabs').children], b = all[(all.indexOf(document.activeElement) + d + all.length) % all.length]; b.focus(); b.click(); };

// ---------- sounds ----------
let audio;
function play(kind) {
  audio ??= new AudioContext(); audio.resume(); const vol = (S.settings.sounds.volume / 100) ** 1.6 * .5, t = audio.currentTime + .02;
  const note = (f, at, len, type = 'triangle', g = 1) => { const o = audio.createOscillator(), a = audio.createGain(); o.type = type; o.frequency.value = f; a.gain.setValueAtTime(0, t + at); a.gain.linearRampToValueAtTime(vol * g, t + at + .012); a.gain.exponentialRampToValueAtTime(.0001, t + at + len); o.connect(a).connect(audio.destination); o.start(t + at); o.stop(t + at + len + .02); };
  if (S.settings.sounds.voice === 'bells') {
    const bell = (f, at, len = .9, g = .7) => [[1, 1], [2, .35], [2.76, .3], [5.4, .12]].forEach(([k, a]) => note(f * k, at, len / k ** .6, 'sine', g * a)), shake = (at) => [4200, 5300, 6700].forEach((f) => note(f, at, .09, 'sine', .16));
    if (kind === 'join') { bell(1047, 0, .7); bell(1319, .1, .8); }
    if (kind === 'skip') { [784, 988, 1175, 1568].forEach((f, i) => bell(f, i * .09)); [0, .18, .36].forEach(shake); }
    if (kind === 'front') { for (let i = 0; i < 9; i++) shake(i * .15); [784, 1047, 1319, 1568].forEach((f, i) => bell(f, i * .15)); [1047, 1319, 1568, 2093].forEach((f) => bell(f, .66, 1.7, .5)); }
    return;
  }
  if (kind === 'join') { note(520, 0, .12); note(780, .07, .16); }
  if (kind === 'skip') [523, 659, 784, 1047].forEach((f, i) => note(f, i * .07, .26));
  if (kind === 'front') { [392, 523, 659, 784].forEach((f, i) => note(f, i * .11, .3, 'square', .35)); [523, 659, 784, 1047].forEach((f) => note(f, .5, 1.1, 'triangle', .6)); }
}
document.querySelectorAll('[data-play]').forEach((b) => { b.onclick = (e) => { e.preventDefault(); play(b.dataset.play); }; });
let known = null, lastJoin = 0;
function joinSound(s) {
  const ids = new Set(s.queue.map((e) => e.id)); const fresh = known && s.queue.some((e) => !known.has(e.id) && e.id !== playingId); playingId = s.current?.id;
  if (fresh && s.settings.sounds.join && Date.now() - lastJoin > 900) { lastJoin = Date.now(); play('join'); } known = ids;
}
let playingId;

openTab('queue');
const es = new EventSource('/events?page=control');
es.addEventListener('skip', (e) => { const m = JSON.parse(e.data); if (S?.settings.sounds[m.front ? 'front' : 'skip']) play(m.front ? 'front' : 'skip'); });
let version;
es.addEventListener('state', (e) => { const s = JSON.parse(e.data); const made = `${s.version} ${s.release}`; if (version && made !== version) return location.reload(); if (!version) welcome(s.release); version = made; joinSound(s); draw(s); });
es.onerror = () => { if (!restarting) $('lost').hidden = false; };
