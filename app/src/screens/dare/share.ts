// Handing something to the phone: its own share sheet with the picture, the words and the link; the link alone where it
// can't take a picture; and where there's no share sheet, the link is copied.
// Safari opens the sheet only right after a tap, so nothing here waits before it asks.
export interface Parcel {
  url: string;
  text?: string | undefined;
  picture?: File | null | undefined;
}
/** closed: they changed their mind. */
export type Shared = 'shared' | 'copied' | 'closed' | 'failed';

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // no clipboard on a plain http address, or it was refused: the old way
    const box = document.createElement('textarea');
    box.value = text;
    box.className = 'sr-only';
    document.body.append(box);
    box.select();
    try {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- The only way left there.
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      box.remove();
    }
  }
}
export async function shareIt({ url, text, picture }: Parcel): Promise<Shared> {
  if (typeof navigator.share === 'function') {
    // the link is in the words: beside a picture, some apps drop a link of its own, and a picture never goes without it
    const all = picture ? { files: [picture], text: [text, url].filter(Boolean).join(' ') } : null;
    const tries = [...(all && (navigator as Partial<Navigator>).canShare?.(all) ? [all] : []), { url }];
    for (const data of tries) {
      try {
        await navigator.share(data);
        return 'shared';
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return 'closed';
      }
    }
  }
  return (await copyText(url)) ? 'copied' : 'failed';
}
