import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { markPractice } from './actions';
import { getSaveStore, setSaveStoreForTests, useSave, useSaveActions, useSaveStatus, useSettings } from './hooks';
import type { Writer, WriterHooks } from './writer';
import { NEXT_KEYS } from './ids';
import { memoryAdapter } from './storage';
import { SaveStore } from './store';
import { getThemeState, resetThemeForTests, setThemePref, useTheme } from '../shell/theme';

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  localStorage.clear();
  resetThemeForTests();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setSaveStoreForTests(null);
  localStorage.clear();
});

function Switches() {
  const [settings, set] = useSettings();
  return (
    <button
      type="button"
      onClick={() => {
        set({ numbersLeft: !settings.numbersLeft });
      }}
    >
      {settings.numbersLeft ? 'counts on' : 'counts off'}
    </button>
  );
}

describe('hooks', () => {
  it('useSettings reads and changes a setting, and re-renders', () => {
    render(<Switches />);
    const b = screen.getByRole('button');
    expect(b.textContent).toBe('counts on');
    act(() => {
      b.click();
    });
    expect(b.textContent).toBe('counts off');
    expect(getSaveStore().get().settings.numbersLeft).toBe(false);
  });

  it('useSave re-renders for its part only', () => {
    const renders = vi.fn();
    function Days() {
      const days = useSave((s) => s.today.days);
      renders();
      return <p>{days.length}</p>;
    }
    render(<Days />);
    expect(renders).toHaveBeenCalledTimes(1);
    act(() => {
      getSaveStore().setSettings({ sound: true });
    });
    expect(renders).toHaveBeenCalledTimes(1);
    act(() => {
      getSaveStore().update(markPractice('lesson'));
    });
    expect(renders).toHaveBeenCalledTimes(2);
    expect(screen.getByText('1')).toBeTruthy();
  });

  it('useSaveActions gives the store tools', () => {
    const seen = vi.fn();
    function T() {
      seen(useSaveActions());
      return null;
    }
    render(<T />);
    expect(seen).toHaveBeenCalledWith(getSaveStore());
  });

  it('a test can swap in its own store', () => {
    const adapter = memoryAdapter();
    setSaveStoreForTests(new SaveStore({ adapter }));
    render(<Switches />);
    act(() => {
      screen.getByRole('button').click();
    });
    getSaveStore().flush();
    expect(adapter.data.get(NEXT_KEYS.save)).toContain('"numbersLeft":false');
    expect(localStorage.getItem(NEXT_KEYS.save)).toBeNull();
  });
});

describe('useSaveStatus', () => {
  it('shows whether this tab saves, and takeOver asks for the claim', () => {
    let hooks: WriterHooks | null = null;
    let state: Writer['state'] = 'starting';
    const takeOver = vi.fn();
    const writer: Writer = {
      get state() {
        return state;
      },
      start: (h) => {
        hooks = h;
      },
      takeOver,
      holds: () => state === 'active',
      release: () => undefined,
      stop: () => undefined,
    };
    setSaveStoreForTests(new SaveStore({ adapter: memoryAdapter(), writer }));
    function Cover() {
      const s = useSaveStatus();
      return (
        <button type="button" onClick={s.takeOver}>
          {s.canSave ? 'saving here' : s.writer === 'elsewhere' ? 'open in another tab' : 'starting'}
        </button>
      );
    }
    render(<Cover />);
    const b = screen.getByRole('button');
    expect(b.textContent).toBe('starting');
    act(() => {
      state = 'active';
      hooks?.onChange('active');
    });
    expect(b.textContent).toBe('saving here');
    act(() => {
      state = 'elsewhere';
      hooks?.onChange('elsewhere');
    });
    expect(b.textContent).toBe('open in another tab');
    act(() => {
      b.click();
    });
    expect(takeOver).toHaveBeenCalledTimes(1);
  });
});

describe('the theme lives in the save, useTheme() as before', () => {
  it('setThemePref saves into settings.theme and the mirror key', () => {
    setThemePref('dark');
    expect(getSaveStore().get().settings.theme).toBe('dark');
    expect(localStorage.getItem(NEXT_KEYS.theme)).toBe('dark');
    getSaveStore().flush();
    expect(JSON.parse(localStorage.getItem(NEXT_KEYS.save) ?? '{}')).toMatchObject({ settings: { theme: 'dark' } });
  });

  it('a change through the save (a restore, another tab) reaches the theme', () => {
    function Shown() {
      const { theme } = useTheme();
      return <p>{theme}</p>;
    }
    render(<Shown />);
    expect(screen.getByText('light')).toBeTruthy();
    act(() => {
      getSaveStore().setSettings({ theme: 'dark' });
    });
    expect(screen.getByText('dark')).toBeTruthy();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(getThemeState()).toEqual({ pref: 'dark', theme: 'dark' });
  });
});
