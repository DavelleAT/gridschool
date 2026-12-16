// The skills whose Spot tab showed during this lesson visit (C16): when Spot practice ends mid-visit, its tab stays,
// ticked, until the lesson closes, so it doesn't vanish from under the player. Lesson provides it; LessonHeader reads it.
import { createContext } from 'react';
import type { Technique } from '../../engine';

export const SpotVisit = createContext<Set<Technique>>(new Set());
