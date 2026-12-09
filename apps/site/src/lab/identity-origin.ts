/** Pages that may use the identity bridge: https on adamwhite.work and its subdomains, and the games site's second host (exact origin). */
export const identityParentAllowed = (origin: string): boolean =>
  /^https:\/\/([a-z0-9-]+\.)*adamwhite\.work$/.test(origin) || origin === 'https://pocketpicnic.party';
