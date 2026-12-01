/**
 * Hash routing (`#/`, `#/sim/<id>`, `#/privacy`) works on GitHub Pages without server configuration.
 */
export type Route = { page: "home" } | { page: "privacy" } | { page: "sim"; id: string };

export const PRIVACY_HREF = "#/privacy";

export function parseRoute(hash: string): Route {
  if (hash === PRIVACY_HREF) return { page: "privacy" };
  const match = hash.match(/^#\/sim\/([\w-]+)/);
  return match ? { page: "sim", id: match[1] } : { page: "home" };
}

export function simHref(id: string): string {
  return `#/sim/${id}`;
}
