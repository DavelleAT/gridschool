// @vitest-environment node
// The damage sweep of gsnext.save with the spare copy's last write refused (Codex's added case): see __tests__/sweep.ts.
import { sweepSuite } from './__tests__/sweep';

sweepSuite('primary', 'refused');
