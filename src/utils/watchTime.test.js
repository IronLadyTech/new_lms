import { describe, it, expect } from 'vitest';
import { createWatchCounter, requiredWatchSeconds, formatWatchMinutes } from './watchTime';

describe('how long she must watch', () => {
  it('asks for the lesson minimum when the film is long', () => {
    expect(requiredWatchSeconds(600, 2800)).toBe(600);
    expect(requiredWatchSeconds(600)).toBe(600);
  });
  it('asks for most of a film shorter than the minimum', () => {
    expect(requiredWatchSeconds(600, 226)).toBe(203);
  });
  it('asks for nothing when the lesson sets no minimum', () => {
    expect(requiredWatchSeconds(0, 500)).toBe(0);
  });
});

describe('counting watch time', () => {
  const play = (counter, from, to, step = 0.25, rate = 1, start = 0) => {
    let t = start;
    for (let pos = from; pos <= to; pos += step * rate) {
      counter.tick(pos, t, true);
      t += step * 1000;
    }
    return t;
  };

  it('counts real playback', () => {
    const c = createWatchCounter();
    play(c, 0, 60);
    expect(c.total).toBeGreaterThan(59);
    expect(c.total).toBeLessThanOrEqual(60);
  });

  it('adds nothing for a jump ahead', () => {
    const c = createWatchCounter();
    const t = play(c, 0, 10);
    c.tick(590, t + 250, true);
    c.tick(590.25, t + 500, true);
    expect(c.total).toBeLessThan(11);
  });

  it('counts faster playback at real-time rate', () => {
    const c = createWatchCounter();
    play(c, 0, 120, 0.25, 2);
    expect(c.total).toBeLessThanOrEqual(61);
  });

  it('adds nothing while paused', () => {
    const c = createWatchCounter();
    c.tick(5, 0, false);
    c.tick(5, 60_000, false);
    c.tick(5, 61_000, true);
    c.tick(6, 62_000, true);
    expect(c.total).toBe(1);
  });

  it('carries on from restored progress, never backwards', () => {
    const c = createWatchCounter();
    c.restore(300);
    c.restore(100);
    expect(c.total).toBe(300);
  });

  it('labels progress in whole minutes', () => {
    expect(formatWatchMinutes(190, 600)).toBe('3 of 10 min');
    expect(formatWatchMinutes(900, 600)).toBe('10 of 10 min');
  });
});
