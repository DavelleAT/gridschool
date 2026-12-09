// iPhone and iPad have no install prompt: Settings > About says how (hunt B8, as live). Shown in the browser only,
// never inside the installed app.
export interface InstallEnv {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  /** Safari's own flag inside a Home Screen app. */
  standalone?: boolean;
  /** matchMedia('(display-mode: standalone)').matches */
  displayStandalone: boolean;
}

/** iOS Safari or Chrome outside the installed app (iPadOS reports a Mac with touch, as live checks). */
export function needsIosInstallHelp(env: InstallEnv): boolean {
  const ios = /iP(hone|ad|od)/.test(env.userAgent) || (env.platform === 'MacIntel' && env.maxTouchPoints > 1);
  return ios && !env.displayStandalone && env.standalone !== true;
}

export function installEnv(): InstallEnv {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent,
    platform: nav.platform,
    maxTouchPoints: nav.maxTouchPoints,
    ...(nav.standalone === undefined ? {} : { standalone: nav.standalone }),
    displayStandalone: typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches,
  };
}
