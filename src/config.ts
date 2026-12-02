/** Site-wide settings. */

// TODO: replace with the real URL of the Simulation Technology program website.
export const PROGRAM_URL = "https://example.org/simtech";

/** "New issue" URL of the repository; the templates live in .github/ISSUE_TEMPLATE/. */
export const NEW_ISSUE_URL = "https://github.com/ProkopK/SimTechPlayground/issues/new";

/** Public URL of the site; booth-mode QR codes point here even when the booth runs a local copy. */
export const SITE_URL = "https://prokopk.github.io/SimTechPlayground/";

/** Booth mode: how long each simulation is shown, and how long after the last interaction cycling resumes. */
export const BOOTH_DWELL_MS = 30_000;
export const BOOTH_IDLE_MS = 60_000;
