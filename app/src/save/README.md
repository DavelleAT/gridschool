# src/save: saving progress (step 3)

Empty until step 3. One module that loads and saves everything the player keeps, so accounts can plug in later.
It must read today's saves (`stillgrid-training`, older `stillgrid-training-v1`) and backup codes so progress
carries over at the switch.

Until the switch (plan step 8) the new app shares an origin with the live app (both under
davelleat.github.io/gridschool): it may READ the live app's keys but must NEVER write, move or delete them.
Everything the new app writes uses the `gsnext.` prefix (today only `gsnext.theme`, from src/shell/theme.ts;
move it into the save when this module lands, keeping the same `useTheme()` API).
