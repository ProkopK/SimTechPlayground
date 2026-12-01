/** Site-wide settings. */
import type { Text } from "./i18n";

// TODO: replace the example.org placeholders with the real URLs.

/** Page of the degree program. */
export const PROGRAM_URL: Text = {
  de: "https://example.org/studiengang",
  en: "https://example.org/program",
};

/** Student group (Fachgruppe) of the degree program. */
export const STUDENT_GROUP_URL = "https://example.org/student-group";

/** Legal notice. */
export const IMPRESSUM_URL = "https://example.org/impressum";

export const REPO_URL = "https://github.com/ProkopK/SimTechPlayground";

/** "New issue" URL of the repository; the templates live in .github/ISSUE_TEMPLATE/. */
export const NEW_ISSUE_URL = `${REPO_URL}/issues/new`;
