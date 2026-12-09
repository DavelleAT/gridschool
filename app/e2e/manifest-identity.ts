// An installed app's identity, as the W3C manifest spec computes it (https://www.w3.org/TR/appmanifest/#id-member,
// and Chrome: https://developer.chrome.com/docs/capabilities/pwa-manifest-id):
//  - start URL: start_url resolved against the manifest's URL;
//  - id: with no "id" member, the start URL. With one, "id" resolved against the start URL's ORIGIN (not the start
//    URL itself: "./" gives https://host/, not https://host/gridschool/). The fragment is dropped.
// An installed app whose computed id changes counts as a different app in Chrome.
export interface ManifestLike {
  id?: string;
  start_url: string;
  scope: string;
  short_name: string;
}

export interface Identity {
  id: string;
  start: string;
  scope: string;
  short: string;
  /** the manifest has an "id" member at all (the live one doesn't) */
  explicitId: boolean;
}

export function manifestIdentity(m: ManifestLike, manifestUrl: string): Identity {
  const start = new URL(m.start_url, manifestUrl).href;
  const id = new URL(m.id === undefined ? start : m.id, new URL(start).origin);
  id.hash = '';
  return {
    id: id.href,
    start,
    scope: new URL(m.scope, manifestUrl).href,
    short: m.short_name,
    explicitId: m.id !== undefined,
  };
}
