import { IMPRESSUM_URL, NEW_ISSUE_URL, PROGRAM_URL, REPO_URL, STUDENT_GROUP_URL } from "../config";
import { t, text } from "../i18n";
import { PRIVACY_HREF } from "../router";
import { el } from "./dom";

/** Footer of all pages. On a simulation page, `simId` pre-fills the title of a bug report. */
export function createFooter(simId?: string): HTMLElement {
  // Markdown issue templates can only be pre-filled through `title`, `body` and `labels`.
  const bug = new URLSearchParams({ template: "bug_report.md" });
  if (simId) bug.set("title", `[BUG] ${simId}: __SHORT_DESCRIPTION__`);
  return el(
    "footer",
    { class: "footer" },
    el(
      "div",
      { class: "footer__groups" },
      group(
        t("footer.feedback"),
        external(`${NEW_ISSUE_URL}?${bug}`, t("footer.reportBug")),
        external(`${NEW_ISSUE_URL}?template=simulation_request.md`, t("footer.requestSim")),
      ),
      group(
        t("footer.project"),
        external(`${REPO_URL}/blob/main/CONTRIBUTING.md`, t("footer.contribute")),
        external(REPO_URL, t("footer.source")),
        external(`${REPO_URL}/blob/main/LICENSE`, t("footer.license")),
        boothButton(),
      ),
      group(
        t("footer.studies"),
        external(text(PROGRAM_URL), t("footer.program")),
        external(STUDENT_GROUP_URL, t("footer.studentGroup")),
      ),
      group(
        t("footer.legal"),
        external(IMPRESSUM_URL, t("footer.impressum")),
        el("a", { href: PRIVACY_HREF }, t("footer.privacy")),
      ),
    ),
  );
}

/** Placeholder for booth mode (see plans/todos.md): remove `disabled` and `title`, add a click listener. */
function boothButton(): HTMLButtonElement {
  return el("button", { class: "btn", type: "button", disabled: "", title: t("footer.comingSoon") }, t("footer.booth"));
}

function external(href: string, label: string): HTMLAnchorElement {
  return el("a", { href, target: "_blank", rel: "noopener" }, label);
}

function group(title: string, ...items: HTMLElement[]): HTMLElement {
  return el("section", {}, el("h2", {}, title), el("ul", {}, ...items.map((item) => el("li", {}, item))));
}
