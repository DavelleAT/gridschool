// The skill whose Spot tab showed during this lesson visit (C16): when Spot practice ends mid-visit, its tab stays,
// ticked, until the lesson closes, so it doesn't vanish from under the player. Lesson keeps it in its own state and
// provides it; LessonHeader reads it. Outside a lesson, none (Codex R5 #6: a shared Set was changed during render).
import { createContext } from 'react';
import type { Technique } from '../../engine';

export const SpotVisit = createContext<Technique | null>(null);
