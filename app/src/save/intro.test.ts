// The step 5 additions: the intro flag (kept through a reload and a restore; a code says only that it was finished) and
// Start over.
import { describe, expect, it } from 'vitest';
import { loadOldApp } from './__tests__/oldApp';
import { finishIntro, markIntro, markPractice, markWelcomed, startOver, updateLesson } from './actions';
import { backupPayload, makeBackupCode, readBackupCode, restoredSave } from './backup';
import { sanitizeLegacyOrThrow } from './legacy';
import { freshSave, mended, parseSave } from './model';

describe('intro and welcome', () => {
  it('markWelcomed sets welcomed once', () => {
    const s = freshSave();
    const a = markWelcomed(s);
    expect(a.app.welcomed).toBe(true);
    expect(markWelcomed(a)).toBe(a);
  });
  it('markIntro records done or skipped, welcomes, and never turns done into skipped', () => {
    const s = freshSave();
    const skipped = markIntro('skipped')(s);
    expect(skipped.app).toMatchObject({ welcomed: true, intro: 'skipped' });
    const done = markIntro('done')(skipped);
    expect(done.app.intro).toBe('done');
    expect(markIntro('skipped')(done)).toBe(done);
  });
  it('a friend’s puzzle solved before Welcome counts its day, and isn’t a welcome after a reload either', () => {
    const load = (s: unknown) => {
      const p = parseSave(JSON.stringify(s));
      if (p.kind !== 'ok') throw new Error('did not read back');
      return p.save;
    };
    const s = markPractice('play')(freshSave());
    expect(load(s).today.days).toHaveLength(1);
    expect(load(s).app.welcomed).toBe(false);
    expect(load(markWelcomed(s)).app.welcomed).toBe(true);
    // one that doesn't say, or that has had a lesson, still goes by its history
    expect(load({ ...s, app: {} }).app.welcomed).toBe(true);
    const seen = updateLesson('scan', (L) => ({ ...L, seen: true }))(freshSave());
    expect(load(seen).app.welcomed).toBe(true);
    // and it can still be mended from its copy, which can't tell
    const copy = { ...s, app: { ...s.app, welcomed: true } };
    expect(mended(JSON.stringify({ ...s, play: 5 }), copy)?.today.days).toHaveLength(1);
  });
  it('survives a reload, and a bad value is dropped', () => {
    const s = markIntro('done')(freshSave());
    const back = parseSave(JSON.stringify(s));
    expect(back.kind === 'ok' && back.save.app.intro).toBe('done');
    const bad = parseSave(JSON.stringify({ ...s, app: { ...s.app, intro: 'maybe' } }));
    expect(bad.kind === 'ok' && bad.save.app.intro).toBeUndefined();
  });
  it('finished, a code, and finished again on the new device: still one day’s work (F1)', async () => {
    const s = finishIntro(new Date(2026, 11, 9))(freshSave());
    const r = restoredSave(freshSave(), await readBackupCode(await makeBackupCode(s)));
    expect(r.app.intro).toBe('done');
    expect(finishIntro(new Date(2026, 11, 10))(r).today.streak.days).toEqual(['2026-12-09']);
  });
  it('a restore is done if either side finished; only finished goes in a code', async () => {
    const [none, skipped, done] = [freshSave(), markIntro('skipped')(freshSave()), markIntro('done')(freshSave())];
    const after = async (here: typeof none, from: typeof none) =>
      restoredSave(here, await readBackupCode(await makeBackupCode(from))).app.intro;
    expect(await after(none, done)).toBe('done');
    expect(await after(skipped, done)).toBe('done');
    expect(await after(done, skipped)).toBe('done');
    // a code without it, as every older one is: this device's own
    expect(await after(done, none)).toBe('done');
    expect(await after(skipped, none)).toBe('skipped');
    expect(await after(none, skipped)).toBeUndefined();
    expect(backupPayload(skipped)).not.toHaveProperty('introDone');
    const odd = Buffer.from(JSON.stringify({ ...backupPayload(none), introDone: 'yes' })).toString('base64url');
    expect(restoredSave(none, await readBackupCode('GS0.' + odd)).app.intro).toBeUndefined();
  });
  it('a code that says so is the same progress to an older copy of the app, and to the old app', async () => {
    const s = finishIntro(new Date(2026, 11, 9))(freshSave());
    const { introDone, ...older } = backupPayload(s);
    expect(introDone).toBe(true);
    expect(sanitizeLegacyOrThrow(backupPayload(s))).toEqual(sanitizeLegacyOrThrow(older));
    await expect(loadOldApp().readBackupCode(await makeBackupCode(s, { compress: false }))).resolves.toBeTruthy();
  });
});

describe('startOver', () => {
  it('drops progress, keeps settings, rev and meta, and opens on Welcome', () => {
    let s = markIntro('done')(freshSave());
    s = markPractice('play')(s);
    s = { ...s, rev: 12, settings: { ...s.settings, sound: true, showTimer: false } };
    const next = startOver(s);
    expect(next.today.streak.days).toEqual([]);
    expect(next.app.welcomed).toBe(false);
    expect(next.app.intro).toBeUndefined();
    expect(next.settings).toEqual(s.settings);
    expect(next.rev).toBe(12);
    expect(next.meta).toBe(s.meta);
  });
});
