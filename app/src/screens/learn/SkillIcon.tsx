// A skill's icon. The skills drawn in the offset-print style (the Basics, X-Wing, Simple Coloring) use it; Corner and
// Center marks keep D-blend's lines; the rest the live app's set (same grid and stroke rules).
import { IDS, type Technique } from '../../engine';
import { SKILL_PRINT, printInner } from '../../ui/printIcons';
import '../../ui/icons.css';
import { D_ICON_PATHS, SKILL_ICON_PATHS } from './skillIconPaths';

export function SkillIcon({ t }: { t: Technique }) {
  const id = IDS[t] ?? '';
  const p = SKILL_PRINT[id];
  if (p)
    return (
      <svg
        className="ic"
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        dangerouslySetInnerHTML={{ __html: printInner(p) }}
      />
    );
  const d = D_ICON_PATHS[id];
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={d ? 2.2 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: d ?? SKILL_ICON_PATHS[t] ?? '' }}
    />
  );
}
