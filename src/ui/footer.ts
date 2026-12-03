import { NEW_ISSUE_URL } from "../config";
import { t } from "../i18n";
import { boothSims, startBooth } from "./booth";
import { el } from "./dom";

/**
 * Footer with feedback links to the GitHub issue templates. On a simulation page, `simId`
 * pre-fills the title of a bug report.
 */
export function createFooter(simId?: string): HTMLElement {
  // Markdown issue templates can only be pre-filled through `title`, `body` and `labels`.
  const bug = new URLSearchParams({ template: "bug_report.md" });
  if (simId) bug.set("title", `[BUG] ${simId}: __SHORT_DESCRIPTION__`);
  const link = (href: string, label: string) => el("a", { href, target: "_blank", rel: "noopener" }, label);
  const footer = el(
    "footer",
    { class: "footer" },
    link(`${NEW_ISSUE_URL}?${bug}`, t("footer.reportBug")),
    link(`${NEW_ISSUE_URL}?template=simulation_request.md`, t("footer.requestSim")),
  );
  if (boothSims.length > 0) {
    const booth = el("button", { class: "btn", type: "button", title: t("footer.boothHint") }, t("footer.booth"));
    booth.addEventListener("click", startBooth);
    footer.append(booth);
  }
  return footer;
}
