// The step 5 additions: the intro flag (kept through a reload and a restore, never in a code) and Start over.
import { describe, expect, it } from 'vitest';
import { markIntro, markPractice, markWelcomed, startOver } from './actions';
import { makeBackupCode, readBackupCode, restoredSave } from './backup';
import { freshSave, parseSave } from './model';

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
  it('survives a reload, and a bad value is dropped', () => {
    const s = markIntro('done')(freshSave());
    const back = parseSave(JSON.stringify(s));
    expect(back.kind === 'ok' && back.save.app.intro).toBe('done');
    const bad = parseSave(JSON.stringify({ ...s, app: { ...s.app, intro: 'maybe' } }));
    expect(bad.kind === 'ok' && bad.save.app.intro).toBeUndefined();
  });
  it('is not in a backup code, and a restore keeps this device’s', async () => {
    const s = markIntro('done')(freshSave());
    const code = await makeBackupCode(s);
    const d = await readBackupCode(code);
    expect(JSON.stringify(d.progress)).not.toContain('intro');
    expect(restoredSave(s, d).app.intro).toBe('done');
    expect(restoredSave(freshSave(), d).app.intro).toBeUndefined();
  });
});

describe('startOver', () => {
  it('drops progress, keeps settings, rev and meta, and opens on Welcome', () => {
    let s = markIntro('done')(freshSave());
    s = markPractice('play')(s);
    s = { ...s, rev: 12, settings: { ...s.settings, sound: true, numbersLeft: false } };
    const next = startOver(s);
    expect(next.today.streak.days).toEqual([]);
    expect(next.app.welcomed).toBe(false);
    expect(next.app.intro).toBeUndefined();
    expect(next.settings).toEqual(s.settings);
    expect(next.rev).toBe(12);
    expect(next.meta).toBe(s.meta);
  });
});
