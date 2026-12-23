import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCE_GAP_MS } from './announce';
import { Dialog, GUARD_MS } from './Dialog';
import { motionOn, setAppMotion } from './motion';
import { Pip } from './pip/Pip';
import { PIP_POSES } from './pip/pipRig';
import { Segmented, Switch } from './Switch';
import { ToastProvider, TOAST_MS } from './Toast';
import { useToast } from './useToast';
import { Button } from './Button';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  setAppMotion(true);
});

describe('Switch', () => {
  it('is a named switch that flips', () => {
    const onChange = vi.fn();
    render(<Switch checked={false} onChange={onChange} label="Sound" />);
    const sw = screen.getByRole('switch', { name: 'Sound' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('Segmented', () => {
  function Theme() {
    const [v, setV] = useState<'light' | 'dark' | 'auto'>('light');
    return (
      <Segmented
        label="Theme"
        value={v}
        onChange={setV}
        choices={[
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
          { value: 'auto', label: 'Match device' },
        ]}
      />
    );
  }
  it('is a radio group: one Tab stop, arrow keys move the choice and focus, wrapping', () => {
    render(<Theme />);
    const [light, dark, auto] = screen.getAllByRole('radio') as [HTMLElement, HTMLElement, HTMLElement];
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeTruthy();
    expect(light.getAttribute('aria-checked')).toBe('true');
    expect([light, dark, auto].map((b) => b.tabIndex)).toEqual([0, -1, -1]);
    light.focus();
    fireEvent.keyDown(light, { key: 'ArrowRight' });
    expect(dark.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(dark);
    fireEvent.keyDown(dark, { key: 'End' });
    expect(auto.getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(auto, { key: 'ArrowRight' });
    expect(light.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(auto);
    expect(auto.getAttribute('aria-checked')).toBe('true');
  });
});

describe('Dialog', () => {
  function Host({ onClose }: { onClose: () => void }) {
    const [open, setOpen] = useState(false);
    const close = () => {
      setOpen(false);
      onClose();
    };
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setOpen(true);
          }}
        >
          Open
        </button>
        <Dialog
          open={open}
          title="Start a new puzzle?"
          onClose={close}
          actions={[
            { label: 'Keep playing', onClick: close },
            { label: 'Yes, new puzzle', onClick: close },
          ]}
        >
          <p>Your Easy puzzle is about 40% done.</p>
        </Dialog>
      </>
    );
  }
  it('opens with focus inside, keeps Tab inside, closes on Escape and gives focus back', () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);
    const dlg = screen.getByRole('dialog', { name: 'Start a new puzzle?' });
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    const keep = screen.getByRole('button', { name: 'Keep playing' });
    const over = screen.getByRole('button', { name: 'Yes, new puzzle' });
    expect(document.activeElement).toBe(keep);
    over.focus();
    fireEvent.keyDown(over, { key: 'Tab' });
    expect(document.activeElement).toBe(keep);
    fireEvent.keyDown(keep, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(over);
    fireEvent.keyDown(over, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
  it('sits on <body>, over the whole shell, and the page under it is inert until it closes (B1)', () => {
    const { container } = render(<Host onClose={vi.fn()} />);
    const page = container;
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const scrim = document.querySelector('.ui-dialog-scrim') as HTMLElement;
    expect(scrim.parentElement).toBe(document.body);
    expect(page.hasAttribute('inert')).toBe(true);
    expect(scrim.hasAttribute('inert')).toBe(false);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Keep playing' }), { key: 'Escape' });
    expect(page.hasAttribute('inert')).toBe(false);
  });
  it('tapping outside closes it; tapping the sheet doesn’t', () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(document.querySelector('.ui-dialog-scrim') as HTMLElement);
    expect(onClose).toHaveBeenCalled();
  });
  // Codex R7b #1: a double tap on what opened the sheet landed its second tap on "Yes, replace"
  describe('a destructive answer', () => {
    const open = () => {
      vi.useFakeTimers();
      const lose = vi.fn();
      const keep = vi.fn();
      render(
        <Dialog
          open
          title="Replace your progress?"
          onClose={vi.fn()}
          actions={[
            { label: 'Keep it', onClick: keep },
            { label: 'Yes, replace', destructive: true, onClick: lose },
          ]}
        />,
      );
      const yes = screen.getByRole('button', { name: 'Yes, replace' });
      const wait = (ms: number) => {
        act(() => {
          vi.advanceTimersByTime(ms);
        });
      };
      return { lose, keep, yes, wait };
    };
    afterEach(() => {
      vi.useRealTimers();
    });
    it('ignores taps that come right after the sheet opens, however many, and takes one after a pause', () => {
      const { lose, yes, wait } = open();
      for (let k = 0; k < 6; k++) {
        wait(155);
        fireEvent.click(yes, { detail: k + 1 });
      }
      expect(lose).not.toHaveBeenCalled();
      wait(GUARD_MS);
      fireEvent.click(yes, { detail: 1 });
      expect(lose).toHaveBeenCalledTimes(1);
    });
    it('can be focused and heard while it waits, then pressed from the keyboard; the safe answer never waits', () => {
      const { lose, keep, yes, wait } = open();
      fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
      expect(keep).toHaveBeenCalledTimes(1);
      expect(yes.getAttribute('aria-disabled')).toBe('true');
      fireEvent.keyDown(screen.getByRole('button', { name: 'Keep it' }), { key: 'Tab' });
      expect(document.activeElement).toBe(yes);
      wait(GUARD_MS);
      expect(document.activeElement).toBe(yes);
      expect(yes.hasAttribute('aria-disabled')).toBe(false);
      // Enter, Space and a screen reader's press arrive as a click with no detail
      fireEvent.click(yes, { detail: 0 });
      expect(lose).toHaveBeenCalledTimes(1);
    });
  });
  it('has Pip perched on it', () => {
    render(<Dialog open title="t" onClose={vi.fn()} actions={[{ label: 'OK', onClick: vi.fn() }]} pose="oops" />);
    expect(screen.getByRole('dialog').querySelector('svg[data-pose="oops"]')).toBeTruthy();
  });
});

describe('Toast', () => {
  function Shower() {
    const toast = useToast();
    return (
      <Button
        onClick={() => {
          toast('Code copied.');
        }}
      >
        Copy
      </Button>
    );
  }
  it('shows for 2.6s, then slides away and goes; heard through the live region, not as its own status', () => {
    vi.useFakeTimers();
    const { container } = render(
      <ToastProvider>
        <Shower />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    const toast = () => container.querySelector('.ui-toast');
    expect(toast()?.textContent).toContain('Code copied.');
    expect(screen.queryByRole('status')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(ANNOUNCE_GAP_MS);
    });
    expect(document.getElementById('app-live')?.textContent).toBe('Code copied.');
    act(() => {
      vi.advanceTimersByTime(TOAST_MS - ANNOUNCE_GAP_MS);
    });
    expect(toast()?.className).toContain('is-leaving');
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(toast()).toBeNull();
  });
});

describe('Pip', () => {
  it('draws every pose with its named parts', () => {
    for (const pose of PIP_POSES) {
      const { container, unmount } = render(<Pip pose={pose} size={96} />);
      const parts = [...container.querySelectorAll('[data-part]')].map((g) => g.getAttribute('data-part'));
      for (const p of ['shadow', 'feet', 'arm-l', 'arm-r', 'nib', 'body', 'eyes', 'brows', 'mouth', 'cap', 'fx'])
        expect(parts, pose).toContain(p);
      unmount();
    }
  });
  it('under 56px the brows go and the arms shorten', () => {
    const { container: big } = render(<Pip pose="idle" size={56} />);
    const { container: small } = render(<Pip pose="idle" size={44} />);
    expect(big.querySelector('[data-part="brows"]')?.childNodes.length).toBeGreaterThan(0);
    expect(small.querySelector('[data-part="brows"]')?.childNodes.length).toBe(0);
    const armEnd = (c: HTMLElement) => c.querySelector('[data-part="arm-l"] circle')?.getAttribute('cx');
    expect(armEnd(big)).toBe('28');
    expect(Number(armEnd(small))).toBeCloseTo(31.6);
  });
  it('is decorative unless given a name', () => {
    const { container } = render(<Pip />);
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    render(<Pip pose="cheering" label="Pip cheering" />);
    expect(screen.getByRole('img', { name: 'Pip cheering' })).toBeTruthy();
  });
  it('stands on the line by default, sized by its prop', () => {
    const { container } = render(<Pip size={64} />);
    const wrap = container.firstElementChild as HTMLElement;
    expect(wrap.className).toContain('pip-standing');
    expect(wrap.style.getPropertyValue('--pip-size')).toBe('64px');
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('64');
  });
});

describe('motion', () => {
  it('is off with the app’s Motion switch (data-motion="off") or the phone’s reduced motion', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    expect(motionOn()).toBe(true);
    setAppMotion(false);
    expect(document.documentElement.dataset.motion).toBe('off');
    expect(motionOn()).toBe(false);
    setAppMotion(true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    expect(motionOn()).toBe(false);
    vi.unstubAllGlobals();
  });
});
