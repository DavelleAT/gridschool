// Send: the phone's own share sheet, with a link that holds the puzzle's first numbers and nothing else: no name, time,
// progress or notes. Where there's no share sheet, the link is copied.
import { puzzleCode } from '../../engine';
import { feedback } from '../../ui/feedback';
import { useToast } from '../../ui/useToast';
import { fromHref } from '../links';

const linkTo = (given: readonly number[]): string =>
  window.location.origin + window.location.pathname + fromHref(puzzleCode(given.join('')));

async function copy(text: string): Promise<boolean> {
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

export function SendButton({ given }: { given: readonly number[] }) {
  const toast = useToast();
  const send = async () => {
    const url = linkTo(given);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ url });
        return;
      } catch (e) {
        // they closed the sheet
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    toast((await copy(url)) ? 'Link copied.' : 'Couldn’t copy the link.');
  };
  return (
    <button
      type="button"
      className="ui-word-btn"
      onClick={() => {
        feedback('tap');
        void send();
      }}
    >
      Send puzzle
    </button>
  );
}
