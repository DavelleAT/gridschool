import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DownloadError } from './DownloadError';

const reload = vi.fn();
const store = { flush: () => false, getStatus: () => ({ temporary: false }) };
vi.mock('../../save', () => ({ getSaveStore: () => store }));

beforeEach(() => {
  vi.stubGlobal('location', { reload });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  reload.mockClear();
});

it('offers an explicit reload after a failed save without discarding progress on Try again', () => {
  render(<DownloadError what="this screen" />);
  fireEvent.click(screen.getByText('Try again'));
  expect(reload).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Reload anyway'));
  expect(reload).toHaveBeenCalledOnce();
});

it('lets a temporary session retry a screen with no in-place retry', () => {
  vi.spyOn(store, 'getStatus').mockReturnValue({ temporary: true });
  render(<DownloadError what="this screen" />);
  fireEvent.click(screen.getByText('Try again'));
  expect(reload).toHaveBeenCalledOnce();
});

it('prefers an in-place retry when a download can recover without losing unsaved moves', () => {
  const retry = vi.fn();
  render(<DownloadError what="your puzzle" retry={retry} />);
  fireEvent.click(screen.getByText('Try again'));
  expect(retry).toHaveBeenCalledOnce();
  expect(reload).not.toHaveBeenCalled();
});
