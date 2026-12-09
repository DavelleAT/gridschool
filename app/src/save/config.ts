// Switches for the save module.

/**
 * ON since the switch (plan step 8): the new app replaces the live one at /gridschool/ and owns the live app's keys.
 * On first load it runs the switch migration (switch.ts), and every write also keeps 'stillgrid-training' up to date
 * in the live app's format, so a rollback to the old app keeps progress. (Off was the /next/ preview: the storage
 * adapter refused to write, move or delete any key outside gsnext.*.)
 */
export const OWN_LIVE_KEYS = true;

/** How long writes wait for more changes before going to storage (ms). Leaving the page writes at once. */
export const WRITE_DELAY_MS = 400;
