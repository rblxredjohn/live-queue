import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as proto from 'tiktok-live-proto/v3';
import { Queue, parseCommand, cleanEntry, cleanUsername, spotTable, DEFAULT_SETTINGS } from '../src/queue.mjs';
import { TikTok, readChat, readGift, explain } from '../src/tiktok.mjs';

let m = 1;
const Q = (a, b, c) => { const q = new Queue(a, b, c); if (!a) q.setSettings({ entryType: 'username' }); return q; };
const u = (id) => ({ id: String(id), uniqueId: `user${id}`, nickname: `User ${id}` });
const say = (q, id, text) => q.chat({ msgId: `m${m++}`, user: u(id), text });
const gift = (q, id, c, o = {}) => q.gift({ msgId: `m${m++}`, user: u(id), giftId: '5655', giftName: 'Rose', coinsEach: c, count: 1, streakable: false, ended: true, groupId: '', ...o });
const order = (q) => q.view().queue.map((e) => e.roblox || e.nickname);

test('reads !join in the ways people really type it', () => {
  for (const t of ['!join Bob_1', '!JOIN Bob_1', ' !Join   Bob_1 ', '! join Bob_1', '!join: Bob_1', '！join Bob_1', '!join @Bob_1', '!join <Bob_1>', '!join "Bob_1"', '!join Bob_1 pls'])
    assert.equal(cleanEntry(parseCommand(t)?.arg, 'username'), 'Bob_1', t);
  assert.equal(parseCommand('!join').arg, '');
  for (const t of ['join Bob', '!joined Bob', 'how do I !join', '!joining']) assert.equal(parseCommand(t), null, t);
  assert.equal(cleanEntry('_bad_', 'username'), ''); assert.equal(cleanEntry('ab', 'username'), '');
  assert.equal(cleanEntry('Grow a Garden', 'game'), 'Grow a Garden');
  assert.equal(cleanUsername('https://www.tiktok.com/@sam.live/live?x=1'), 'sam.live'); assert.equal(cleanUsername(' @sam '), 'sam');
});
test('free viewers are first come first served, nobody twice, name can be fixed', () => {
  const q = Q(); say(q, 1, '!join Aaa'); say(q, 2, '!join Bbb'); say(q, 1, '!join Aaa2'); say(q, 3, '!join Ccc');
  assert.deepEqual(order(q), ['Aaa2', 'Bbb', 'Ccc']);
});
const fill = (q, n, from = 1) => { for (let i = 0; i < n; i++) say(q, from + i, `!join N${String(from + i).padStart(3, '0')}`); };
const at = (q, id) => q.s.entries.findIndex((e) => e.id === String(id)) + 1;
test('coin levels: 10 coins is one spot, bigger gifts skip more, 1,000 skips everyone', () => {
  for (const [c, spots] of [[1, 0], [9, 0], [10, 1], [19, 1], [20, 2], [30, 3], [50, 5], [98, 9], [99, 10], [100, 10], [199, 20], [299, 30], [500, 50], [699, 70]]) {
    const moves = []; const q = Q(null, () => {}, (m) => moves.push(m)); fill(q, 90); gift(q, 90, c);
    assert.equal(at(q, 90), 90 - spots, `${c} coins`); assert.equal(moves.length, spots ? 1 : 0);
    if (spots) assert.deepEqual([moves[0].spots, moves[0].from, moves[0].to, moves[0].front], [spots, 90, 90 - spots, false]);
  }
  const moves = []; const q = Q(null, () => {}, (m) => moves.push(m)); fill(q, 90); gift(q, 90, 1000);
  assert.equal(at(q, 90), 1); assert.equal(moves[0].front, true); assert.equal(moves[0].spots, 89);
});
test('sending more never buys less', () => {
  const t = spotTable(DEFAULT_SETTINGS.tiers, 999); for (let i = 1; i < t.length; i++) assert.ok(t[i] >= t[i - 1]);
});
test('small gifts add up, including one rose at a time', () => {
  const q = Q(); fill(q, 5); for (let i = 1; i <= 9; i++) gift(q, 5, 1); assert.equal(at(q, 5), 5);
  gift(q, 5, 1); assert.equal(at(q, 5), 4); gift(q, 5, 10); assert.equal(at(q, 5), 3);
  for (let i = 0; i < 98; i++) gift(q, 5, 10); assert.equal(at(q, 5), 1); assert.equal(q.view().queue[0].vip, true, '1,000 in total is the whole queue');
});
test('nobody can pass a person who skipped the whole queue, and the next one lines up behind', () => {
  const q = Q(); fill(q, 6); gift(q, 6, 1000); gift(q, 5, 500); assert.deepEqual([at(q, 6), at(q, 5)], [1, 2]);
  gift(q, 4, 1000); assert.deepEqual([at(q, 6), at(q, 4), at(q, 5)], [1, 2, 3]);
});
test('spots that could not be used come back next time', () => {
  const q = Q(); fill(q, 4); gift(q, 3, 50); assert.equal(at(q, 3), 1); q.next();
  assert.equal(q.view().current.id, '3'); q.next(); assert.deepEqual(q.view().waitingGifts.map((g) => [g.id, g.spots, g.coins]), [['3', 3, 0]]);
  fill(q, 5, 10); say(q, 3, '!join'); assert.equal(at(q, 3), 5, 'three spots up from place 8');
});
test('gift before !join is saved and used', () => {
  const q = Q(); fill(q, 3); gift(q, 9, 20); assert.equal(q.view().waitingGifts[0].coins, 20);
  say(q, 9, '!join Zed'); assert.equal(at(q, 9), 2); assert.equal(q.view().waitingGifts.length, 0);
});
test('coins are used up after a turn', () => {
  const q = Q(); fill(q, 2); gift(q, 2, 10); q.next(); assert.equal(q.view().current.id, '2'); q.next(); fill(q, 2, 7); say(q, 2, '!join');
  assert.equal(at(q, 2), 3); assert.equal(q.view().queue[2].coins, 0); assert.equal(q.view().queue[2].roblox, 'N002', 'name remembered');
});
test('your own levels: checked before they are used', () => {
  const q = Q(); fill(q, 9);
  assert.match(q.setSettings({ tiers: [{ coins: 2000, spots: 1 }], frontCoins: 1000 }).error, /more than/);
  assert.match(q.setSettings({ tiers: [{ coins: 5, spots: 1 }, { coins: 5, spots: 2 }] }).error, /same/);
  assert.ok(q.setSettings({ tiers: [] }).error); assert.ok(q.setSettings({ tiers: [{ coins: '', spots: 3 }] }).error);
  assert.equal(q.s.settings.tiers.length, 5, 'bad levels change nothing');
  q.setSettings({ tiers: [{ coins: 30, spots: 4 }], frontCoins: 100 }); gift(q, 9, 10); assert.equal(at(q, 9), 9); gift(q, 9, 20); assert.equal(at(q, 9), 5); gift(q, 9, 70); assert.equal(at(q, 9), 1);
});
test('stop queue: nobody joins, gifts are saved, and it can be opened again with the same list', () => {
  const q = Q(); fill(q, 3); gift(q, 9, 5); q.setStatus('done'); assert.equal(q.view().status, 'done');
  assert.equal(say(q, 8, '!join Late'), 'done'); gift(q, 3, 1000); assert.equal(at(q, 3), 3, 'no skipping after the stop');
  assert.equal(q.view().waitingGifts[0].coins, 1000); q.setStatus('open'); assert.equal(q.view().queue.length, 3); assert.equal(say(q, 8, '!join Late'), 'joined');
});
test('new queue: people who paid but had no turn keep their coins', () => {
  const q = Q(); fill(q, 3); gift(q, 3, 50); q.next(); q.reset(); assert.equal(q.view().queue.length, 0); assert.equal(q.view().status, 'open');
  assert.deepEqual(q.view().waitingGifts, [], 'person 3 was the one being reviewed');
  fill(q, 3); gift(q, 3, 50); gift(q, 2, 5); q.reset(); assert.deepEqual(q.view().waitingGifts.map((g) => [g.id, g.coins]), [['3', 50], ['2', 5]].map(([a, b]) => [a, a === '3' ? 54 - 4 : b]));
  q.clearGifts(); assert.equal(q.view().waitingGifts.length, 0);
});
test('next passes over people with no game name, but not over someone who skipped the whole queue', () => {
  const q = new Queue(); say(q, 1, '!join'); say(q, 2, '!join Blade Ball'); say(q, 3, '!join'); q.next(); assert.equal(q.view().current.id, '2');
  assert.deepEqual(q.view().queue.map((e) => e.id), ['1', '3']); gift(q, 3, 1000); q.next(); assert.equal(q.view().current.id, '3'); q.next(); assert.equal(q.view().current.id, '1');
  q.setSettings({ passNameless: false }); say(q, 4, '!join'); say(q, 5, '!join Arsenal'); q.next(); assert.equal(q.view().current.id, '4');
});
test('the list from the first version comes along in the same order', () => {
  const old = { open: false, seq: 99, seen: [], log: [], names: {}, blocked: {}, streaks: {}, history: [], credits: { 7: { coins: 19, nickname: 'G', tiktok: 'g' } },
    settings: { username: 'someone', minCoins: 1, order: 'most', entryType: 'game', maxQueue: 0, overlayCount: 5 }, current: { id: '5', nickname: 'E', roblox: 'Eee', coins: 0 },
    entries: [{ id: '1', nickname: 'A', roblox: '', coins: 0, seq: 1, skipSeq: 0, front: 0 }, { id: '2', nickname: 'B', roblox: 'Bbb', coins: 0, seq: 2, skipSeq: 0, front: 0 },
      { id: '3', nickname: 'C', roblox: 'Ccc', coins: 40, seq: 3, skipSeq: 8, front: 0 }] };
  const q = new Queue(old); assert.deepEqual(q.view().queue.map((e) => e.id), ['3', '1', '2']); assert.equal(q.view().status, 'paused');
  assert.equal(q.s.settings.username, 'someone'); assert.equal(q.s.settings.tiers.length, 5); assert.equal(q.view().waitingGifts[0].coins, 19);
  gift(q, 2, 10); assert.deepEqual(q.view().queue.map((e) => e.id), ['3', '2', '1']); gift(q, 3, 1); assert.equal(q.view().queue[0].id, '3');
});
test('streaks: every rose counts once, even repeated, late or without an end', () => {
  const q = Q(); say(q, 1, '!join Aaa');
  const r = (n, ended, g = '77') => gift(q, 1, 1, { count: n, streakable: true, ended, groupId: g });
  r(1, false); r(2, false); r(5, false); r(5, true); assert.equal(q.view().queue[0].coins, 5);
  r(5, true); assert.equal(q.view().queue[0].coins, 5); r(3, true, '78'); assert.equal(q.view().queue[0].coins, 8);
  r(2, false, '79'); assert.equal(q.view().queue[0].coins, 10);
  r(1, false, ''); r(2, true, ''); r(1, false, ''); r(1, true, ''); assert.equal(q.view().queue[0].coins, 13);
});
test('the same message sent twice by TikTok counts once', () => {
  const q = Q(); say(q, 1, '!join Aaa');
  const g = { msgId: 'same', user: u(1), giftId: '1', coinsEach: 5, count: 1 }; q.gift(g); q.gift(g);
  assert.equal(q.view().queue[0].coins, 5);
  q.chat({ msgId: 'j', user: u(2), text: '!join Bbb' }); q.next(); q.next(); q.next();
  q.chat({ msgId: 'j', user: u(2), text: '!join Bbb' }); assert.equal(order(q).length, 0);
});
test('paused, full, blocked, leave, remove, front, put back', () => {
  const q = Q(); say(q, 1, '!join Aaa'); q.setStatus('paused'); assert.equal(say(q, 2, '!join Bbb'), 'closed'); q.setStatus('open');
  q.setSettings({ maxQueue: 1 }); assert.equal(say(q, 2, '!join Bbb'), 'full'); gift(q, 2, 10); assert.equal(say(q, 2, '!join Bbb'), 'joined');
  say(q, 2, '!leave'); assert.equal(q.view().waitingGifts[0].coins, 10, 'coins kept when leaving'); q.setSettings({ maxQueue: 0 });
  say(q, 2, '!join Bbb'); say(q, 3, '!join Ccc'); q.toFront('3'); assert.deepEqual(order(q), ['Ccc', 'Bbb', 'Aaa']);
  gift(q, 1, 500); assert.deepEqual(order(q), ['Ccc', 'Aaa', 'Bbb']);
  q.next(); q.putBack(); assert.deepEqual(order(q), ['Ccc', 'Aaa', 'Bbb']);
  q.block('3'); assert.equal(say(q, 3, '!join Ccc'), 'blocked'); assert.equal(gift(q, 3, 9), 0); q.unblock('3'); assert.equal(say(q, 3, '!join Ccc'), 'joined');
});
test('no name given still joins, and the name can follow', () => {
  const q = Q(); say(q, 1, '!join'); assert.equal(q.view().queue[0].roblox, ''); say(q, 1, '!join Aaa'); assert.deepEqual(order(q), ['Aaa']);
});
test('survives a restart', () => {
  const q = Q(); say(q, 1, '!join Aaa'); gift(q, 1, 4); const q2 = Q(JSON.parse(JSON.stringify(q.s)));
  assert.equal(q2.view().queue[0].coins, 4); assert.equal(q2.chat({ msgId: `m${m - 2}`, user: u(9), text: '!join Zzz' }), null);
});

// The real TikTok message format, encoded and decoded with the same schema the library uses.
const { WebcastChatMessage, WebcastGiftMessage } = proto;
const full = (T, o) => ({ ...T.decode(new Uint8Array()), ...o });
const wire = (T, o) => T.decode(T.encode(full(T, { ...o,
  common: full(proto.CommonMessageData, o.common), user: full(proto.User, o.user), ...(o.gift ? { gift: full(proto.Gift, o.gift) } : {}) })).finish());
const tUser = { id: '700', displayId: 'mia.live', nickname: 'Mia 🌸' };
test('real TikTok message format ends up in the queue', async () => {
  const conn = Object.assign(new EventEmitter(), { connect: async () => {}, disconnect: async () => {} });
  const q = Q(); const states = [];
  const t = new TikTok({ onChat: (c) => q.chat(c), onGift: (g) => q.gift(g), onStatus: (s) => states.push(s.state), makeConnection: () => conn });
  t.start('sam', ''); await new Promise((r) => setTimeout(r, 5));
  conn.emit('chat', wire(WebcastChatMessage, { common: { msgId: '1' }, user: { id: '1', displayId: 'first', nickname: 'First' }, content: '!join FirstGuy' }));
  conn.emit('chat', wire(WebcastChatMessage, { common: { msgId: '2' }, user: tUser, content: '!join BuilderMia' }));
  for (const [i, n, end] of [[3, 1, 0], [4, 2, 0], [5, 3, 0], [6, 3, 1]])
    conn.emit('gift', wire(WebcastGiftMessage, { common: { msgId: String(i) }, user: tUser, giftId: '5655', repeatCount: n, repeatEnd: end, groupId: '1766', gift: { id: '5655', name: 'Rose', type: 1, diamondCount: 1 } }));
  conn.emit('gift', wire(WebcastGiftMessage, { common: { msgId: '7' }, user: tUser, giftId: '99', repeatCount: 1, repeatEnd: 0, gift: { id: '99', name: 'Galaxy', type: 2, diamondCount: 1000 } }));
  const v = q.view(); assert.deepEqual(v.queue.map((e) => [e.roblox, e.tiktok, e.coins]), [['BuilderMia', 'mia.live', 1003], ['FirstGuy', 'first', 0]]);
  assert.ok(states.includes('live')); assert.equal(t.status.messages, 7);
  conn.emit('disconnected', {}); assert.equal(t.status.state, 'reconnecting'); t.stop(); assert.equal(t.status.state, 'off');
});
test('connection problems get a clear reason', () => {
  assert.equal(explain(new Error("The requested user isn't online :(")).kind, 'offline');
  assert.equal(explain(Object.assign(new Error('Failed to retrieve Room ID from all sources. this requires an API key'), { config: { routeId: 'fetchRoomIdRoute' } })).kind, 'notfound');
  assert.equal(explain(Object.assign(new Error('[Rate Limited] x'), { reason: 'Rate Limited', retryAfter: 120000 })).wait, 120);
  assert.equal(explain(Object.assign(new Error('x'), { reason: 'Premium Feature' })).kind, 'key');
  assert.equal(explain(new Error('boom')).kind, 'error');
});
test('game reviews are the default, with full game names', () => {
  const q = new Queue(); say(q, 1, '!join Grow a Garden'); say(q, 2, '!join  "Blade Ball" '); assert.deepEqual(order(q), ['Grow a Garden', 'Blade Ball']);
});
test('your own join word, colors and words', () => {
  const q = new Queue(); q.setSettings({ command: 'play' }); assert.equal(q.s.settings.command, '!play'); assert.equal(say(q, 1, '!join Arsenal'), null); assert.equal(say(q, 1, '!PLAY Arsenal'), 'joined');
  assert.equal(say(q, 1, '!playing Arsenal'), null); assert.equal(say(q, 1, '!leave'), 'left'); q.setSettings({ command: '!Únete' }); assert.equal(say(q, 2, '!únete Arsenal'), 'joined');
  for (const bad of ['', '!', '!leave', '  ']) { q.setSettings({ command: bad }); assert.equal(q.s.settings.command, '!join'); }
  q.setSettings({ colors: { title: '#00FF00', wait: 'red; background:url(x)' } }); assert.deepEqual(q.s.settings.colors, { ...DEFAULT_SETTINGS.colors, title: '#00ff00' });
  q.setSettings({ tiers: [{ coins: 50, spots: 5, color: '#123456' }, { coins: 10, spots: 1, color: 'x' }] }); assert.deepEqual(q.s.settings.tiers, [{ coins: 10, spots: 1 }, { coins: 50, spots: 5, color: '#123456' }]);
  q.setSettings({ reset: 'colors' }); assert.deepEqual(q.s.settings.colors, DEFAULT_SETTINGS.colors); assert.equal(q.s.settings.tiers[1].color, undefined);
  assert.equal(new Queue({ v: 2, entries: [], settings: { username: 'k' } }).s.settings.colors.title, '#d62a2a');
});
test('look, words, sounds and own messages are checked, and one bad value never breaks the rest', () => {
  const q = new Queue(), st = q.s.settings; q.setSettings({ look: { shape: 'flat', titleFont: 'nope', size: 999, solid: 5, motion: 'off' }, show: { coins: false, hack: true }, sounds: { skip: 1, volume: -4 } });
  assert.deepEqual([st.look.shape, st.look.titleFont, st.look.size, st.look.solid, st.look.motion], ['flat', 'bungee', 130, 30, 'off']); assert.equal(st.show.coins, false); assert.equal('hack' in st.show, false); assert.deepEqual([st.sounds.skip, st.sounds.volume], [true, 0]);
  q.setSettings({ texts: { title2: 'My games', joinB: '', doneTitle: '  ', nope: 'x', more: 5 } }); assert.deepEqual([st.texts.title2, st.texts.joinB, st.texts.doneTitle, st.texts.more], ['My games', '', 'Queue is done', 'and {count} more waiting']);
  q.setSettings({ extra: [{ a: 'Follow me', b: 'New video Friday' }, { a: '' }, null] }); assert.deepEqual(st.extra, [{ a: 'Follow me', b: 'New video Friday' }]);
  assert.equal(new Queue(JSON.parse(JSON.stringify(q.s))).s.settings.texts.title2, 'My games'); assert.equal(DEFAULT_SETTINGS.texts.title2, 'Roblox games', 'defaults untouched');
  assert.equal(new Queue({ v: 2, entries: [], settings: { title2: 'Old title', doneText: 'Bye' } }).s.settings.texts.title2, 'Old title');
  q.setSettings({ reset: 'words' }); assert.equal(st.texts.title2, 'Roblox games'); q.setSettings({ reset: 'look' }); assert.equal(st.look.shape, 'brick');
});
test('effects: off until you pick them, checked one by one, and old saved settings keep working', () => {
  const q = new Queue(), st = q.s.settings; assert.deepEqual([st.fx.fall, st.fx.trim, st.fx.burst, st.fx.big], ['off', 'off', 'bricks', 'off']);
  q.setSettings({ fx: { fall: 'snow', amount: 500, trim: 'nope', lights: 'chase', burst: 'gifts', big: 'sleigh', hack: 1 }, colors: { snow: '#CCEEFF' }, sounds: { voice: 'bells', volume: 30 } });
  assert.deepEqual(st.fx, { fall: 'snow', amount: 100, trim: 'off', lights: 'chase', burst: 'gifts', big: 'sleigh' }); assert.equal(st.colors.snow, '#cceeff'); assert.deepEqual([st.sounds.voice, st.sounds.volume, st.sounds.skip], ['bells', 30, false]);
  q.setSettings({ sounds: { voice: 'x' }, fx: 'x' }); assert.equal(st.sounds.voice, 'bells'); assert.equal(st.fx.fall, 'snow');
  assert.deepEqual(new Queue(JSON.parse(JSON.stringify(q.s))).s.settings.fx, st.fx, 'kept after a restart'); q.setSettings({ reset: 'fx' }); assert.deepEqual(st.fx, DEFAULT_SETTINGS.fx);
  const old = structuredClone(q.s); delete old.settings.fx; delete old.settings.colors.snow; delete old.settings.sounds.voice; old.settings.colors.title = '#123456';
  const up = new Queue(old).s.settings; assert.deepEqual([up.fx.fall, up.colors.snow, up.colors.title, up.sounds.voice], ['off', '#ffffff', '#123456', 'toy']);
});
test('one turn per live, when switched on', () => {
  const q = new Queue(); q.setSettings({ oncePerLive: true }); say(q, 1, '!join Arsenal'); q.next(); q.next(); assert.equal(say(q, 1, '!join Arsenal'), 'had'); q.reset(); assert.equal(say(q, 1, '!join Arsenal'), 'joined');
});
