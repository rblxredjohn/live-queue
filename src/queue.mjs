// The queue rules. No network code in here, so every rule can be tested on its own.

export const DEFAULT_SETTINGS = {
  username: '',        // your TikTok username
  // Coin levels. Coins add up, and a viewer always gets the best deal for what they sent.
  tiers: [{ coins: 10, spots: 1 }, { coins: 50, spots: 5 }, { coins: 99, spots: 10 }, { coins: 199, spots: 20 }, { coins: 500, spots: 50 }],
  frontCoins: 1000,    // skips the whole queue
  entryType: 'game',   // 'game' = name of a Roblox game, 'username' = Roblox username
  oncePerLive: false,  // true = each viewer gets one turn until you start a new queue
  updates: true,       // look for new versions when the app opens
  passNameless: true,  // "Next" goes to the first person who gave a name. The others keep their spot
  maxQueue: 0,         // 0 = no limit. Gifters can still join a full queue
  overlayCount: 5,     // how many waiting people the stream shows
  command: '!join',    // the word viewers type
  colors: { title: '#d62a2a', sign: '#f3f6fb', wait: '#47546c', front: '#ffc62b', snow: '#ffffff' },
  look: { shape: 'brick', titleFont: 'bungee', listFont: 'rubik', size: 100, solid: 100, motion: 'full', seconds: 6 },
  show: { now: true, sender: true, coins: true, more: true, signs: true, levels: true, cells: true, title: true, confetti: true },
  // Effects. fall = what falls down, trim = what hangs on the bricks, burst = what flies when someone skips,
  // big = what happens when someone skips the whole queue.
  fx: { fall: 'off', amount: 50, trim: 'off', lights: 'twinkle', burst: 'bricks', big: 'off' },
  sounds: { join: false, skip: false, front: false, volume: 60, voice: 'toy' },
  // Every word on stream. {join} {game} {viewer} {spots} {count} {place} {coins} are filled in for you.
  texts: {
    title1: "I'm reviewing", title2: 'Roblox games', nowLabel: 'Now reviewing', noGame: '{viewer}, no game yet', more: 'and {count} more waiting',
    joinA: 'Type {join} + {game}', joinB: 'Reviews are free', remindA: 'Only typed {join}?', remindB: 'Type it again with your {game}',
    levelA: '{coins} coins', levelB: 'skips {spots}', levelAll: 'skips the whole queue', skipped: 'skipped {spots}, now number {place}', skippedAll: 'skips the whole queue!',
    offerA: 'Want to skip? Send coins', offerB: 'Gifts are optional, and coins add up', cell: 'skip {spots}', cellAll: 'skip everyone', slimCell: 'skip {count}', slimAll: 'skip all',
    pausedA: 'Joining is paused', pausedB: 'Reviews continue down the list', doneTitle: 'Queue is done', doneText: 'Thanks for joining! See you next live', spot: 'spot', spots: 'spots',
  },
  extra: [],           // your own messages, shown in turn with the others: { a: 'Follow for more', b: '' }
  logo: null,          // { type, v } once you add a picture
};
export const CHOICES = {
  shape: ['brick', 'flat', 'block'], motion: ['full', 'calm', 'off'],
  titleFont: ['bungee', 'rubik', 'lilita', 'titan', 'pixel', 'russo', 'bangers', 'cinzel'], listFont: ['rubik', 'fredoka', 'lilita', 'pixel', 'russo', 'oswald', 'cinzel'],
  fall: ['off', 'snow', 'flakes', 'stars', 'candy'], trim: ['off', 'snow', 'lights', 'both'], lights: ['twinkle', 'chase', 'blink', 'steady'],
  burst: ['bricks', 'flakes', 'gifts', 'stars', 'candy'], big: ['off', 'sleigh', 'gifts', 'storm'], voice: ['toy', 'bells'],
};
const RANGES = { size: [80, 130], solid: [30, 100], seconds: [3, 20], volume: [0, 100], amount: [10, 100] };
const MUST = new Set(['title2', 'doneTitle', 'joinA', 'spot', 'spots', 'noGame', 'nowLabel', 'cell', 'cellAll', 'slimCell', 'slimAll', 'levelA']); // a blank here would leave an empty brick
export const MAX_TIERS = 8;
const COLOR = /^#[0-9a-f]{6}$/i;

const NAME_OK = /^(?!_)(?!.*_$)(?!.*_.*_)[A-Za-z0-9_]{3,20}$/;
const SEEN_LIMIT = 3000;
const NAMES_LIMIT = 5000;

export function cleanCommand(v) {
  const w = String(v ?? '').trim().replace(/^[!！]+/, '').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 15);
  return w && w.toLowerCase() !== 'leave' ? `!${w}` : '';
}
export function parseCommand(text, command = '!join') {
  const t = String(text ?? '').replace(/[\u200B-\u200F\u2060\uFEFF]/g, '').trim();
  const m = /^[!！]\s*([\p{L}\p{N}_]+)[\s:,]*(.*)$/su.exec(t), word = m?.[1].toLowerCase();
  const cmd = word === command.slice(1).toLowerCase() ? 'join' : word === 'leave' ? 'leave' : null;
  return cmd ? { cmd, arg: m[2].trim() } : null;
}

export function cleanEntry(arg, type) {
  const raw = String(arg ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  if (type === 'game') return raw.replace(/^[<"'“‘]+|[>"'”’]+$/g, '').trim().slice(0, 60);
  for (const word of raw.split(' ')) {
    const w = word.replace(/^[@<"'“‘(\[]+|[>"'”’)\].,!?]+$/g, '');
    if (NAME_OK.test(w)) return w;
  }
  return '';
}

export function freshState(settings = {}) {
  return {
    v: 2, status: 'open', entries: [], current: null, history: [], credits: {}, blocked: {},
    names: {}, streaks: {}, seen: [], log: [], seq: 1, savedAt: 0,
    settings: pick(settings),
  };
}
const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);
function pick(o = {}) {
  const out = {};
  for (const [k, d] of Object.entries(DEFAULT_SETTINGS)) out[k] = plain(d) ? { ...d, ...(plain(o[k]) ? Object.fromEntries(Object.entries(o[k]).filter(([x]) => x in d)) : {}) } : o[k] ?? structuredClone(d);
  for (const k of ['title1', 'title2', 'doneText']) if (typeof o[k] === 'string') out.texts[k] = o[k]; // where the last version kept them
  return out;
}

// The first version sorted by total coins. Turn its list into the new kind without losing anyone or their place.
export function upgrade(old) {
  if (!old || old.v === 2) return old;
  const min = old.settings?.minCoins ?? 1, tier = (e) => (e.front ? 0 : e.coins >= min ? 1 : 2);
  const entries = [...(old.entries ?? [])].sort((a, b) => tier(a) - tier(b)
    || (tier(a) === 0 ? b.front - a.front : tier(a) === 1 ? b.coins - a.coins || a.skipSeq - b.skipSeq : a.seq - b.seq));
  // Coins sent under the old rules already did their job, so they do not move anyone a second time.
  const fix = (e) => e && { ...e, spent: e.coins >= min ? e.coins : 0, bonus: 0, used: 0, skipped: 0, pinned: !!e.front, vip: false };
  return { ...freshState(old.settings), ...old, v: 2, status: old.open === false ? 'paused' : 'open',
    entries: entries.map(fix), current: fix(old.current), history: (old.history ?? []).map(fix), settings: freshState(old.settings).settings };
}

// Most spots a number of coins can buy, mixing levels freely (20 coins = 10 + 10 = 2 spots).
export function spotTable(tiers, upTo) {
  const best = new Array(upTo + 1).fill(0);
  for (let c = 1; c <= upTo; c++) {
    best[c] = best[c - 1];
    for (const t of tiers) if (t.coins <= c) best[c] = Math.max(best[c], best[c - t.coins] + t.spots);
  }
  return best;
}

export class Queue {
  constructor(state, onChange = () => {}, onSkip = () => {}) {
    this.load(state);
    this.onChange = onChange;
    this.onSkip = onSkip;
  }

  load(state) {
    const base = freshState(state?.settings);
    this.s = { ...base, ...(upgrade(state) ?? {}), settings: base.settings };
    this.seenSet = new Set(this.s.seen);
    this.table = null;
  }

  // ---------- reading ----------
  spotsFor(coins) {
    const { tiers, frontCoins } = this.s.settings;
    this.table ??= spotTable(tiers, frontCoins - 1);
    return this.table[Math.max(0, Math.min(coins, frontCoins - 1))];
  }
  // 'front', the number of the highest level reached, or -1
  levelOf(coins) {
    const { tiers, frontCoins } = this.s.settings;
    return coins >= frontCoins ? 'front' : tiers.reduce((at, t, i) => (coins >= t.coins ? i : at), -1);
  }
  get minCoins() { return Math.min(this.s.settings.frontCoins, ...this.s.settings.tiers.map((t) => t.coins)); }

  view() {
    const pub = (e) => e && {
      id: e.id, tiktok: e.tiktok, nickname: e.nickname, roblox: e.roblox, said: e.said, coins: e.coins,
      level: this.levelOf(e.coins), skipped: e.skipped, vip: !!e.vip, pinned: !!e.pinned, joinedAt: e.joinedAt, practice: !!e.practice,
    };
    return {
      status: this.s.status, open: this.s.status === 'open', current: pub(this.s.current), queue: this.s.entries.map(pub),
      history: this.s.history.map(pub),
      waitingGifts: Object.entries(this.s.credits).filter(([, c]) => c.coins > 0 || c.spots > 0)
        .map(([id, c]) => ({ id, tiktok: c.tiktok, nickname: c.nickname, coins: c.coins, spots: c.spots || 0 }))
        .sort((a, b) => b.coins - a.coins),
      blocked: Object.entries(this.s.blocked).map(([id, name]) => ({ id, name })),
      log: this.s.log, settings: { ...this.s.settings, minCoins: this.minCoins },
    };
  }

  // ---------- from TikTok ----------
  // TikTok can resend messages after a reconnect. Each one must only count once.
  firstTime(msgId) {
    if (!msgId || msgId === '0') return true;
    if (this.seenSet.has(msgId)) return false;
    this.seenSet.add(msgId); this.s.seen.push(msgId);
    if (this.s.seen.length > SEEN_LIMIT) this.seenSet.delete(this.s.seen.shift());
    return true;
  }

  chat({ msgId, user, text, practice }) {
    const c = parseCommand(text, this.s.settings.command);
    if (!c || !user?.id || !this.firstTime(msgId)) return null;
    return c.cmd === 'join' ? this.join(user, c.arg, practice) : this.leave(user);
  }

  join(user, arg, practice = false) {
    const st = this.s.settings, who = label(user);
    if (this.s.blocked[user.id]) return this.done('blocked');
    const given = cleanEntry(arg, st.entryType);
    const key = `${st.entryType}:${user.id}`;
    if (given && !practice) this.rememberName(key, given);

    const there = this.s.entries.find((e) => e.id === user.id);
    if (there) {
      if (given && given !== there.roblox) {
        there.roblox = given; there.said = '';
        return this.done('updated', `${who} changed their name to ${given}`);
      }
      return this.done('already');
    }
    if (this.s.current?.id === user.id) {
      if (given) this.s.current.roblox = given;
      return this.done('playing');
    }
    if (st.oncePerLive && this.s.history.some((h) => h.id === user.id)) return this.done('had', `${who} already had a turn`);
    if (this.s.status === 'done') return this.done('done', `${who} tried to join after you stopped the queue`);
    if (this.s.status === 'paused') return this.done('closed', `${who} tried to join, but joining is paused`);

    const credit = this.s.credits[user.id] ?? { coins: 0, spots: 0 };
    const full = st.maxQueue > 0 && this.s.entries.length >= st.maxQueue;
    if (full && credit.coins < this.minCoins && !credit.spots) return this.done('full', `${who} tried to join, but the queue is full`);

    const entry = {
      id: user.id, tiktok: user.uniqueId || '', nickname: user.nickname || user.uniqueId || 'Viewer',
      roblox: given || this.s.names[key] || '', said: '', coins: credit.coins, bonus: credit.spots || 0,
      spent: 0, used: 0, skipped: 0, pinned: false, vip: false, seq: this.s.seq++, joinedAt: Date.now(), practice,
    };
    if (!entry.roblox && arg) entry.said = String(arg).slice(0, 60);
    delete this.s.credits[user.id];
    this.s.entries.push(entry);
    const move = this.applyCoins(entry);
    this.done('joined', `${who} joined${entry.roblox ? ` as ${entry.roblox}` : ' without a name'}${move ? ` and ${moveText(move)}` : ''}`);
    if (move) this.onSkip(move);
    return 'joined';
  }

  leave(user) {
    const i = this.s.entries.findIndex((e) => e.id === user.id);
    if (i < 0) return this.done('absent');
    const [e] = this.s.entries.splice(i, 1);
    this.bankUnreviewed(e);
    return this.done('left', `${label(user)} left the queue`);
  }

  // Gifts can arrive as a streak (Rose x1, x2, x3 ...) where each message repeats the running total.
  // Only the part that has not been counted yet is added, so a streak is right even if its end is missed.
  gift({ msgId, user, giftId, giftName, coinsEach, count, streakable, ended, groupId, practice }) {
    if (!user?.id || !this.firstTime(msgId)) return 0;
    const total = Math.max(1, Number(count) || 1);
    let fresh = total;
    if (streakable) {
      const key = `${user.id}:${giftId}:${groupId || ''}`;
      const hasGroup = groupId && groupId !== '0';
      let before = this.s.streaks[key]?.n ?? 0;
      if (!hasGroup && total < before) before = 0; // the count went down, so this is a new streak
      fresh = Math.max(0, total - before);
      if (ended && !hasGroup) delete this.s.streaks[key];
      else this.s.streaks[key] = { n: Math.max(before, total), at: Date.now() };
      this.trimStreaks();
    }
    const add = fresh * Math.max(0, Number(coinsEach) || 0);
    if (!add || this.s.blocked[user.id]) return 0;

    const e = this.s.entries.find((x) => x.id === user.id);
    const what = `${giftName || 'a gift'}${fresh > 1 ? ` x${fresh}` : ''} (${coins(add)})`;
    if (!e || this.s.status === 'done') {
      this.bank({ id: user.id, tiktok: user.uniqueId, nickname: user.nickname, practice }, add);
      this.done('banked', this.s.status === 'done' ? `${label(user)} sent ${what} after you stopped the queue. Saved for next time`
        : `${label(user)} sent ${what} and is not in the queue. Saved for when they type ${this.s.settings.command}`);
      return add;
    }
    e.coins += add;
    const move = this.applyCoins(e);
    this.done('gift', `${label(user)} sent ${what}${move ? ` and ${moveText(move)}` : ''}`);
    if (move) this.onSkip(move);
    return add;
  }

  // Moves someone up for the coins they have not used yet. Nobody can pass a person who skipped the whole queue
  // or who you moved to the front yourself.
  applyCoins(e) {
    const list = this.s.entries, from = list.indexOf(e), coinsNow = e.coins - (e.spent || 0);
    let wall = 0;
    list.forEach((x, i) => { if (x.pinned && x !== e) wall = Math.max(wall, i + 1); });
    let to = from;
    if (coinsNow >= this.s.settings.frontCoins) {
      if (e.vip) return null;
      if (!e.pinned) to = Math.min(from, wall);
      e.vip = true; e.pinned = true;
    } else {
      if (e.pinned) return null;
      const left = (e.bonus || 0) + this.spotsFor(coinsNow) - (e.used || 0);
      to = Math.max(Math.min(wall, from), from - Math.max(0, left));
      e.used = (e.used || 0) + (from - to);
    }
    if (to === from && !e.vip) return null;
    list.splice(from, 1); list.splice(to, 0, e);
    e.skipped = (e.skipped || 0) + (from - to);
    return { id: e.id, name: e.nickname, entry: e.roblox || '', spots: from - to, from: from + 1, to: to + 1, front: e.vip, coins: e.coins, level: this.levelOf(e.coins) };
  }

  // ---------- your buttons ----------
  next() {
    this.finishCurrent();
    const e = (this.s.settings.passNameless && this.s.entries.find((x) => x.roblox || x.pinned)) || this.s.entries[0];
    if (e) this.start(e);
    return this.done('next', e ? `Now up: ${e.roblox || e.nickname}` : 'The queue is empty');
  }
  playNow(id) {
    const e = this.s.entries.find((x) => x.id === id);
    if (!e) return this.done('absent');
    this.finishCurrent(); this.start(e);
    return this.done('next', `Now up: ${e.roblox || e.nickname}`);
  }
  finish() { this.finishCurrent(); return this.done('finished'); }
  putBack() {
    const e = this.s.current;
    if (!e) return this.done('absent');
    this.s.current = null; e.pinned = true;
    this.s.entries.unshift(e);
    return this.done('back', `${e.roblox || e.nickname} went back to the front of the queue`);
  }
  toFront(id) {
    const e = this.s.entries.find((x) => x.id === id);
    if (e) { e.pinned = true; this.s.entries = [e, ...this.s.entries.filter((x) => x !== e)]; }
    return this.done('front', e && `You moved ${e.roblox || e.nickname} to the front`);
  }
  remove(id) {
    const i = this.s.entries.findIndex((e) => e.id === id);
    if (i < 0) return this.done('absent');
    const [e] = this.s.entries.splice(i, 1);
    this.bankUnreviewed(e);
    return this.done('removed', `You removed ${e.roblox || e.nickname}`);
  }
  block(id) {
    const e = this.s.entries.find((x) => x.id === id) ?? (this.s.current?.id === id ? this.s.current : null);
    if (!e) return this.done('absent');
    this.s.blocked[id] = e.nickname || e.tiktok;
    this.s.entries = this.s.entries.filter((x) => x.id !== id);
    if (this.s.current?.id === id) this.s.current = null;
    delete this.s.credits[id];
    return this.done('blocked', `You blocked ${e.nickname} from the queue`);
  }
  unblock(id) { delete this.s.blocked[id]; return this.done('unblocked'); }
  rename(id, name) {
    const e = this.s.entries.find((x) => x.id === id) ?? (this.s.current?.id === id ? this.s.current : null);
    const v = String(name ?? '').trim().slice(0, 60);
    if (e && v) {
      e.roblox = v; e.said = '';
      if (!e.practice && !e.id.startsWith('manual')) this.rememberName(`${this.s.settings.entryType}:${id}`, v);
    }
    return this.done('renamed');
  }
  addByHand(name) {
    const v = String(name ?? '').trim().slice(0, 60);
    if (!v) return this.done('empty');
    this.s.entries.push({ id: `manual:${this.s.seq}`, tiktok: '', nickname: v, roblox: v, said: '', coins: 0,
      bonus: 0, spent: 0, used: 0, skipped: 0, pinned: false, vip: false, seq: this.s.seq++, joinedAt: Date.now(), practice: false });
    return this.done('joined', `You added ${v}`);
  }
  setStatus(status) {
    if (!['open', 'paused', 'done'].includes(status)) return this.done('unknown');
    this.s.status = status;
    return this.done('status', { open: 'You opened the queue', paused: 'You paused joining', done: 'You stopped the queue. Viewers see that it is done' }[status]);
  }
  // Empties the list. Gift coins from people who never got their turn are kept for next time.
  reset() {
    for (const e of this.s.entries) if (!e.practice) this.bankUnreviewed(e);
    for (const id of Object.keys(this.s.credits)) if (id.startsWith('practice')) delete this.s.credits[id];
    Object.assign(this.s, { entries: [], current: null, history: [], log: [], status: 'open' });
    return this.done('reset', 'You started a new queue');
  }
  clearGifts() { this.s.credits = {}; return this.done('cleared', 'You cleared the saved gifts'); }
  setSettings(p = {}) {
    const st = this.s.settings, int = (v, lo, hi, d) => {
      const n = Math.round(Number(v)); return v !== '' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
    };
    if ('tiers' in p || 'frontCoins' in p) {
      const front = int(p.frontCoins, 2, 100000, st.frontCoins);
      const tiers = (Array.isArray(p.tiers) ? p.tiers : st.tiers).map((t) => ({ coins: int(t?.coins, 1, 100000, 0), spots: int(t?.spots, 1, 1000, 0), ...(COLOR.test(t?.color) ? { color: t.color.toLowerCase() } : {}) }))
        .sort((a, b) => a.coins - b.coins);
      if (!tiers.length || tiers.length > MAX_TIERS) return { error: `Use between 1 and ${MAX_TIERS} coin levels.` };
      if (tiers.some((t) => !t.coins || !t.spots)) return { error: 'Each level needs a number of coins and a number of spots.' };
      if (new Set(tiers.map((t) => t.coins)).size < tiers.length) return { error: 'Two levels cost the same. Give each one its own price.' };
      if (tiers.at(-1).coins >= front) return { error: `Skipping the whole queue must cost more than your other levels (${coins(tiers.at(-1).coins)}).` };
      st.tiers = tiers; st.frontCoins = front; this.table = null;
    }
    if ('username' in p) st.username = cleanUsername(p.username);
    if ('maxQueue' in p) st.maxQueue = int(p.maxQueue, 0, 1000, st.maxQueue);
    if ('overlayCount' in p) st.overlayCount = int(p.overlayCount, 1, 12, st.overlayCount);
    if ('updates' in p) st.updates = !!p.updates;
    if ('passNameless' in p) st.passNameless = !!p.passNameless;
    if (['username', 'game'].includes(p.entryType)) st.entryType = p.entryType;
    if ('oncePerLive' in p) st.oncePerLive = !!p.oncePerLive;
    if ('command' in p) st.command = cleanCommand(p.command) || DEFAULT_SETTINGS.command;
    const D = DEFAULT_SETTINGS, each = (k, fn) => { if (plain(p[k])) for (const [x, v] of Object.entries(p[k])) if (Object.hasOwn(D[k], x)) fn(x, v); };
    if (p.reset === 'colors') { st.colors = { ...D.colors }; st.tiers = st.tiers.map(({ coins, spots }) => ({ coins, spots })); }
    if (p.reset === 'words') { st.texts = { ...D.texts }; st.extra = []; }
    if (p.reset === 'look') { st.look = { ...D.look }; st.show = { ...D.show }; }
    if (p.reset === 'fx') st.fx = { ...D.fx };
    each('colors', (k, v) => { if (COLOR.test(v)) st.colors[k] = v.toLowerCase(); });
    each('texts', (k, v) => { if (typeof v === 'string') st.texts[k] = v.trim().slice(0, 60) || (MUST.has(k) ? D.texts[k] : ''); });
    each('show', (k, v) => { st.show[k] = !!v; });
    const choose = (part) => each(part, (k, v) => { if (CHOICES[k]) { if (CHOICES[k].includes(v)) st[part][k] = v; } else if (RANGES[k]) st[part][k] = int(v, ...RANGES[k], st[part][k]); else st[part][k] = !!v; });
    choose('look'); choose('fx'); choose('sounds');
    if (Array.isArray(p.extra)) st.extra = p.extra.slice(0, 8).map((m) => ({ a: String(m?.a ?? '').trim().slice(0, 40), b: String(m?.b ?? '').trim().slice(0, 50) })).filter((m) => m.a);
    return this.done('settings');
  }

  // ---------- helpers ----------
  start(e) {
    this.s.entries = this.s.entries.filter((x) => x !== e);
    e.startedAt = Date.now(); this.s.current = e;
  }
  finishCurrent() {
    if (!this.s.current) return;
    const e = this.s.current;
    // Coins are used up by the turn, except spots there was no room to use and coins too few to buy one.
    const free = e.coins - (e.spent || 0);
    const left = e.vip ? 0 : (e.bonus || 0) + this.spotsFor(free) - (e.used || 0);
    if (!e.practice) {
      if (left > 0) this.bank(e, 0, left);
      if (free > 0 && free < this.minCoins) this.bank(e, free);
    }
    this.s.history.unshift(e);
    this.s.history.length = Math.min(this.s.history.length, 300);
    this.s.current = null;
  }
  bank(who, amount, spots = 0) {
    if (!(amount > 0 || spots > 0) || String(who.id).startsWith('manual')) return;
    const c = (this.s.credits[who.id] ??= { coins: 0, spots: 0 });
    c.coins += amount; c.spots = (c.spots || 0) + spots;
    c.tiktok = who.tiktok || ''; c.nickname = who.nickname || who.tiktok || 'Viewer';
  }
  bankUnreviewed(e) { this.bank(e, e.coins - (e.spent || 0), e.bonus || 0); }
  rememberName(key, name) {
    delete this.s.names[key]; this.s.names[key] = name;
    const keys = Object.keys(this.s.names);
    if (keys.length > NAMES_LIMIT) delete this.s.names[keys[0]];
  }
  trimStreaks() {
    const keys = Object.keys(this.s.streaks);
    if (keys.length > 500) for (const k of keys.slice(0, 250)) delete this.s.streaks[k];
  }
  done(result, message) {
    if (message) { this.s.log.unshift({ at: Date.now(), message }); this.s.log.length = Math.min(this.s.log.length, 60); }
    this.onChange();
    return result;
  }
}

export function cleanUsername(v) {
  return String(v ?? '').trim().replace(/^https?:\/\/(www\.)?tiktok\.com\//i, '').replace(/^@/, '')
    .split(/[/?#\s]/)[0].slice(0, 40);
}
const label = (u) => u.nickname || u.uniqueId || 'A viewer';
const moveText = (m) => (m.front ? 'skipped the whole queue' : `skipped ${m.spots} spot${m.spots === 1 ? '' : 's'} to number ${m.to}`);
const coins = (n) => `${n.toLocaleString('en-GB')} coin${n === 1 ? '' : 's'}`;
