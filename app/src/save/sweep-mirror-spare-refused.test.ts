// @vitest-environment node
// The damage sweep of the old app’s copy with the spare copy's last write refused (Codex's added case): see __tests__/sweep.ts.
import { sweepSuite } from './__tests__/sweep';

sweepSuite('mirror', 'refused');
