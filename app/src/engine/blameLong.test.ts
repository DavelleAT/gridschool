// The same as blame.test.ts, for the patterns with the most squares, in a file of their own so the two run side by side.
import { blamesTrue } from './blameCases';
import { S } from './index';

blamesTrue(S.SWORDFISH, { whole: 0.95, any: 0.75 });
blamesTrue(S.ER, { whole: 0.7, any: 0.4 });
blamesTrue(S.COLORING, { whole: 0.95, any: 0.95 });
