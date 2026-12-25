// Back up and Restore against a real store: the code follows the save (A3), and a code still being read when the page
// changes is never applied (A18).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SaveStore, memoryAdapter, updateLesson } from '../../save';
import { setSaveStoreForTests } from '../../save/hooks';
import { ToastProvider } from '../../ui/Toast';
import { BackupSheet } from './BackupSheet';
import { RestoreSheet } from './RestoreSheet';
import { SettingsMain } from './SettingsMain';

const playSample = vi.hoisted(() => vi.fn());
vi.mock('../../ui/sound', async (orig) => ({ ...(await orig<typeof import('../../ui/sound')>()), playSample }));

const noop = () => undefined;
const flushAsync = async (n = 20) => {
  for (let k = 0; k < n; k++) await act(() => new Promise((r) => setTimeout(r, 0)));
};

let store: SaveStore;
beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  store = new SaveStore({ adapter: memoryAdapter() });
  setSaveStoreForTests(store);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setSaveStoreForTests(null);
});

describe('Back up (A3)', () => {
  it('the code is made again when the save changes, so it never holds older progress', async () => {
    render(
      <ToastProvider>
        <BackupSheet onClose={noop} />
      </ToastProvider>,
    );
    await flushAsync();
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Your backup code' });
    const first = box.value;
    expect(first).toMatch(/^GS[01]\./);
    act(() => {
      store.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
    });
    await flushAsync();
    const second = box.value;
    expect(second).toMatch(/^GS[01]\./);
    expect(second).not.toBe(first);
    expect(second).toBe(await store.makeBackupCode());
  });
});

describe('Back up never offers a code for older progress (Codex R1 #10)', () => {
  it('while the new code is made, and when making it fails, the old code is gone and Copy and Share are off', async () => {
    Object.defineProperty(navigator, 'share', { value: vi.fn(() => Promise.resolve()), configurable: true });
    const real = store.makeBackupCode;
    let second: { resolve: (c: string) => void; reject: (e: Error) => void } | null = null;
    let calls = 0;
    vi.spyOn(store, 'makeBackupCode').mockImplementation(() => {
      calls++;
      if (calls === 1) return real();
      return new Promise<string>((resolve, reject) => {
        second = { resolve, reject };
      });
    });
    render(
      <ToastProvider>
        <BackupSheet onClose={noop} />
      </ToastProvider>,
    );
    await flushAsync();
    const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Your backup code' }).value;
    const copy = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Copy code' });
    const share = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Share' });
    const old = box();
    expect(old).toMatch(/^GS[01]\./);
    expect(copy().disabled).toBe(false);
    act(() => {
      store.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
    });
    await flushAsync();
    // still being made: the old code isn't offered
    expect(second).not.toBeNull();
    expect(box()).not.toBe(old);
    expect(copy().disabled).toBe(true);
    expect(share().disabled).toBe(true);
    // making it fails: said, and still nothing to copy
    act(() => {
      second?.reject(new Error('no'));
    });
    await flushAsync();
    expect(box()).toBe('Couldn’t make a code. Close this and try again.');
    expect(copy().disabled).toBe(true);
    expect(share().disabled).toBe(true);
    Reflect.deleteProperty(navigator, 'share');
  });
});

describe('Restore while a code is being read (A18)', () => {
  it('leaving the page before the code is read: nothing is restored', async () => {
    const other = new SaveStore({ adapter: memoryAdapter() });
    other.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
    const code = await other.makeBackupCode();
    other.dispose(false);
    let release: () => void = () => undefined;
    const check = store.checkRestore;
    store.checkRestore = async (c, w) => {
      await new Promise<void>((r) => (release = r));
      return check(c, w);
    };
    const view = render(
      <ToastProvider>
        <RestoreSheet onClose={noop} />
      </ToastProvider>,
    );
    const field = screen.getByLabelText('Your backup code');
    fireEvent.change(field, { target: { value: code } });
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    // locked while it is read
    expect(field).toHaveProperty('readOnly', true);
    view.unmount();
    release();
    await flushAsync();
    // this phone had nothing, so a restore wouldn't have asked: it would have gone straight in
    expect(store.get().learn.lessons.scan?.mastered).toBe(false);
  });

  it('a code that is read after a newer request started is ignored', async () => {
    const other = new SaveStore({ adapter: memoryAdapter() });
    other.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
    const good = await other.makeBackupCode();
    other.dispose(false);
    const releases: (() => void)[] = [];
    const check = store.checkRestore;
    store.checkRestore = async (c, w) => {
      await new Promise<void>((r) => releases.push(r));
      return check(c, w);
    };
    render(
      <ToastProvider>
        <RestoreSheet onClose={noop} />
      </ToastProvider>,
    );
    const field = screen.getByLabelText('Your backup code');
    fireEvent.change(field, { target: { value: good } });
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    // an edit while it is read (a screen reader or a keyboard can still send one) makes that answer stale
    fireEvent.change(field, { target: { value: 'GS0.abc' } });
    releases[0]?.();
    await flushAsync();
    expect(store.get().learn.lessons.scan?.mastered).toBe(false);
    expect(screen.queryByText('Progress restored.')).toBeNull();
  });
});

describe('Sound', () => {
  it('is off by default; turning it on saves it and plays a little, turning it off plays nothing', async () => {
    render(
      <ToastProvider>
        <SettingsMain />
      </ToastProvider>,
    );
    await flushAsync();
    const sound = screen.getByRole('switch', { name: 'Sound' });
    expect(sound.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sound);
    expect(store.get().settings.sound).toBe(true);
    expect(playSample).toHaveBeenCalledTimes(1);
    fireEvent.click(sound);
    expect(store.get().settings.sound).toBe(false);
    expect(playSample).toHaveBeenCalledTimes(1);
  });
  it.each([
    ['an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X)', 1],
    ['a laptop', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0],
  ])('says it’s off in silent mode only where there is one: %s', (_, agent, lines) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(agent);
    render(
      <ToastProvider>
        <SettingsMain />
      </ToastProvider>,
    );
    expect(screen.queryAllByText('Off in silent mode')).toHaveLength(lines);
  });
});

it('one group for how it looks and sounds, and Start over says device (T14, T15, T17)', () => {
  render(
    <ToastProvider>
      <SettingsMain />
    </ToastProvider>,
  );
  const heads = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  expect(heads).toEqual(['Look and sound', 'Puzzle', 'Your progress', 'Help']);
  fireEvent.click(screen.getByRole('button', { name: /^Erase all progress/ }));
  const sheet = screen.getByRole('dialog').textContent;
  expect(sheet).toContain('every lesson, streak and puzzle on this device.');
  expect(sheet).not.toContain('phone');
});
