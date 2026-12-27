// Listens to your TikTok LIVE chat and gifts, and keeps reconnecting while you want it to.
import { TikTokLiveConnection, SignConfig } from 'tiktok-live-connector';

export const readUser = (u) => u && {
  id: String(u.id ?? u.userId ?? ''),
  uniqueId: u.displayId || u.uniqueId || '',
  nickname: u.nickname || u.displayId || u.uniqueId || '',
};
export const readChat = (d) => ({
  msgId: String(d.common?.msgId ?? ''), user: readUser(d.user), text: d.content ?? d.comment ?? '',
});
export const readGift = (d) => {
  const g = d.gift ?? d.giftDetails ?? {};
  return {
    msgId: String(d.common?.msgId ?? ''), user: readUser(d.user),
    giftId: String(d.giftId ?? g.id ?? ''), giftName: g.name || g.giftName || '',
    coinsEach: Number(g.diamondCount ?? 0), count: Number(d.repeatCount || 1),
    streakable: Number(g.type ?? g.giftType) === 1, ended: Number(d.repeatEnd) === 1,
    groupId: String(d.groupId ?? ''),
  };
};

export function explain(err) {
  const m = String(err?.message ?? err), reason = err?.reason ?? '';
  if (/isn't online/i.test(m)) return { kind: 'offline', wait: 30 };
  if (/ENOTFOUND|EAI_AGAIN|ENETUNREACH|ECONNREFUSED/i.test(m + (err?.code ?? ''))) return { kind: 'internet', wait: 10 };
  if (err?.config?.routeId === 'fetchRoomIdRoute' || /Room ID from all sources/i.test(m)) return { kind: 'notfound', wait: 30 };
  if (reason === 'Rate Limited' || /rate limit|too many connections/i.test(m))
    return { kind: 'limited', wait: Math.max(60, Math.min(900, Math.round((err.retryAfter || 0) / 1000))) };
  if (reason === 'Premium Feature' || (reason && /api key|unauthori[sz]ed|forbidden|status 40[123]/i.test(m))) return { kind: 'key', wait: 60 };
  return { kind: 'error', wait: 20 };
}

export class TikTok {
  constructor({ onChat, onGift, onStatus, makeConnection }) {
    Object.assign(this, { onChat, onGift, onStatus });
    this.make = makeConnection ?? ((name, key) => {
      SignConfig.apiKey = key || undefined;
      return new TikTokLiveConnection(name, { ...(key ? { apiKey: key } : {}), processInitialData: true });
    });
    this.run = 0; this.conn = null; this.timer = null;
    this.status = { state: 'off', username: '', messages: 0, lastAt: 0 };
  }
  set(p) { Object.assign(this.status, p); this.onStatus(this.status); }

  start(username, key) {
    this.stop(true);
    const run = ++this.run;
    this.set({ state: 'connecting', username, messages: 0, lastAt: 0, detail: '' });
    this.attempt(run, username, key);
  }
  stop(quiet) {
    this.run++; clearTimeout(this.timer);
    const c = this.conn; this.conn = null;
    if (c) Promise.resolve().then(() => c.disconnect()).catch(() => {});
    if (!quiet) this.set({ state: 'off', detail: '' });
  }
  retry(run, seconds, username, key) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (run === this.run) this.attempt(run, username, key); }, seconds * 1000);
  }

  async attempt(run, username, key) {
    let conn;
    const mine = () => run === this.run && this.conn === conn;
    try {
      conn = this.make(username, key);
      this.conn = conn;
      const tick = () => { this.status.messages++; this.status.lastAt = Date.now(); this.onStatus(this.status); };
      conn.on('chat', (d) => { if (mine()) { this.onChat(readChat(d)); tick(); } });
      conn.on('gift', (d) => { if (mine()) { this.onGift(readGift(d)); tick(); } });
      conn.on('error', (e) => console.error('TikTok message problem:', e?.message ?? e?.info ?? e));
      conn.on('streamEnd', () => { if (mine()) this.ended = true; });
      conn.on('disconnected', () => {
        if (!mine()) return;
        this.conn = null;
        const ended = this.ended; this.ended = false;
        this.set({ state: ended ? 'ended' : 'reconnecting', detail: '' });
        this.retry(run, ended ? 60 : 5, username, key);
      });
      await conn.connect();
      if (mine()) this.set({ state: 'live', detail: '' });
    } catch (err) {
      if (!mine()) return;
      this.conn = null;
      const { kind, wait } = explain(err);
      if (kind !== 'offline') console.error('Could not connect:', err?.message ?? err);
      this.set({ state: kind, detail: kind === 'error' ? String(err?.message ?? err).split('\n')[0].slice(0, 200) : '', wait });
      this.retry(run, wait, username, key);
    }
  }
}
