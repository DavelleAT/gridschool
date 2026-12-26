import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shareIt } from './share';

const picture = new File(['x'], 'sudoku.png', { type: 'image/png' });
const parcel = { url: 'https://x.test/#/from/abc/dxy', text: 'Beat my 4:12', picture };
const share = vi.fn<(data: ShareData) => Promise<void>>(),
  canShare = vi.fn<(data: ShareData) => boolean>(),
  writeText = vi.fn<(text: string) => Promise<void>>();
const put = (name: 'share' | 'canShare' | 'clipboard', value: unknown) => {
  Object.defineProperty(navigator, name, { configurable: true, value });
};
beforeEach(() => {
  for (const f of [share, canShare, writeText]) f.mockReset();
  share.mockResolvedValue();
  canShare.mockReturnValue(true);
  writeText.mockResolvedValue();
  put('share', share);
  put('canShare', canShare);
  put('clipboard', { writeText });
});
afterEach(() => {
  for (const name of ['share', 'canShare', 'clipboard'] as const) put(name, undefined);
});
const no = (name: string) => new DOMException('', name);

describe('sending', () => {
  it('the picture, the words and the link go together, the link inside the words', async () => {
    expect(await shareIt(parcel)).toBe('shared');
    expect(share.mock.calls).toEqual([[{ files: [picture], text: `Beat my 4:12 ${parcel.url}` }]]);
  });
  it('asks in the tap itself, with nothing awaited first', () => {
    void shareIt(parcel);
    expect(share).toHaveBeenCalledOnce();
  });
  it('a phone that can’t take a picture gets the link alone', async () => {
    canShare.mockReturnValue(false);
    expect(await shareIt(parcel)).toBe('shared');
    expect(share.mock.calls).toEqual([[{ url: parcel.url }]]);
  });
  it('one that says it can and then doesn’t gets the link alone', async () => {
    share.mockRejectedValueOnce(no('NotAllowedError'));
    expect(await shareIt(parcel)).toBe('shared');
    expect(share).toHaveBeenLastCalledWith({ url: parcel.url });
  });
  it('no picture: only the link', async () => {
    await shareIt({ url: parcel.url });
    expect(share.mock.calls).toEqual([[{ url: parcel.url }]]);
  });
  it('closing the sheet asks nothing more, and copies nothing', async () => {
    share.mockRejectedValue(no('AbortError'));
    expect(await shareIt(parcel)).toBe('closed');
    expect(share).toHaveBeenCalledOnce();
    expect(writeText).not.toHaveBeenCalled();
  });
  it('no share sheet, or one that fails: the link is copied', async () => {
    share.mockRejectedValue(no('NotAllowedError'));
    expect(await shareIt(parcel)).toBe('copied');
    put('share', undefined);
    expect(await shareIt(parcel)).toBe('copied');
    expect(writeText.mock.calls).toEqual([[parcel.url], [parcel.url]]);
  });
  it('says so when nothing worked', async () => {
    put('share', undefined);
    writeText.mockRejectedValue(new Error('no'));
    expect(await shareIt(parcel)).toBe('failed');
  });
});
