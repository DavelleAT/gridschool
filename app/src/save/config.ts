// Switches for the save module.

/**
 * OFF until the switch (plan step 8), when the new app replaces the live one at /gridschool/.
 * On, the new app owns the live app's keys: on first load it runs the switch migration (switch.ts), and every write
 * also keeps 'stillgrid-training' up to date in the live app's format, so going back to the old app keeps progress.
 * Off, the storage adapter refuses to write, move or delete any key outside gsnext.*.
 */
export const OWN_LIVE_KEYS = false;

/** How long writes wait for more changes before going to storage (ms). Leaving the page writes at once. */
export const WRITE_DELAY_MS = 400;
