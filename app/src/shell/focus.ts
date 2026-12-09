// After moving to another screen, focus goes to the new screen's title so screen readers announce it.
// The shell asks for it (requestTitleFocus); the title takes it when it mounts (ScreenHeader), which also works
// for screens that are still loading when the route changes.
let pending = false;

export function requestTitleFocus(): void {
  pending = true;
  // the title may already be there (same chunk loaded before)
  queueMicrotask(takeTitleFocus);
}

export function takeTitleFocus(): void {
  if (!pending) return;
  const el = document.getElementById('screen-title');
  if (!el) return;
  el.focus({ preventScroll: true });
  // a title that can't take focus (still hidden) leaves the request open for the next one to mount
  if (document.activeElement === el) pending = false;
}
