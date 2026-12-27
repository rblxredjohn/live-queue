// How big each stream graphic is, in its own units. The pages and the app both use this, so the sizes shown in the app are right.
const Sizes = {
  lights: (s) => (['lights', 'both'].includes(s.fx?.trim) ? 1.45 : 0), // room above the bricks for the string of lights
  gaps: (s) => (s.look.shape === 'brick' ? { step: .45, top: .95 + Sizes.lights(s) } : { step: .24, top: (['snow', 'both'].includes(s.fx?.trim) ? .5 : .25) + Sizes.lights(s) }),
  row: (s) => 1.95 * s.look.size / 100,
  list(s) {
    const { step, top } = Sizes.gaps(s), now = s.show.now ? 5.1 + step : 0;
    const open = now + s.overlayCount * (Sizes.row(s) + step) + (s.show.more ? 1.35 + step : 0) + (s.show.signs ? 3.3 : 0);
    return top + Math.max(open, now + 9.9) + .45;
  },
  cells(s, slim) { const all = s.tiers.length + 1, cols = slim ? all : all <= 4 ? all : all <= 6 ? 3 : all <= 8 ? 4 : 3; return { cols, rows: Math.ceil(all / cols), h: slim ? 2.7 : 3.05 }; },
  banner(s, slim, still) {
    const { step, top } = Sizes.gaps(s), c = Sizes.cells(s, slim); let h = top;
    if (!slim && (s.texts.title1 || s.logo)) h += 2.3 + step;
    if (s.show.title) h += (slim ? 2.9 : 3.9) + step;
    if (!slim && s.show.signs) h += 3.9 + step; if (slim && still) h += 2.1 + step;
    if (s.show.cells) h += c.rows * (c.h + step);
    return Math.max(h, top + (slim ? 5.6 + step : 6)) + .15;
  },
  px: { list: (s) => [560, Math.ceil(Sizes.list(s) * 560 / 17 / 10) * 10], banner: (s) => [1080, Math.ceil(Sizes.banner(s) * 4) * 10], slim: (s) => [1080, Math.ceil(Sizes.banner(s, true) * 4) * 10] },
};
