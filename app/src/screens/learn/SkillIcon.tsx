// A skill's line icon. The Basics use D-blend's seven; the rest the live app's set (same grid and stroke rules).
import { IDS, type Technique } from '../../engine';
import { D_ICON_PATHS, SKILL_ICON_PATHS } from './skillIconPaths';

export function SkillIcon({ t }: { t: Technique }) {
  const id = IDS[t] ?? '';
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
