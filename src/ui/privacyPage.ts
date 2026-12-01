import de from "../content/privacy.de.md?raw";
import en from "../content/privacy.en.md?raw";
import { IMPRESSUM_URL } from "../config";
import { onLangChange, t, text } from "../i18n";
import { el } from "./dom";
import { createFooter } from "./footer";
import { renderMarkdown } from "./info";
import { createTopbar } from "./topbar";

/** Renders the privacy notice into `root`. Returns a cleanup function. */
export function mountPrivacyPage(root: HTMLElement): () => void {
  let disposed = false;
  const render = async () => {
    const html = await renderMarkdown(text({ de, en }), (href) => (href === "impressum" ? IMPRESSUM_URL : href));
    if (disposed) return;
    const article = el("main", { class: "text-page" });
    article.innerHTML = html;
    document.title = `${t("footer.privacy")} · ${t("site.title")}`;
    root.replaceChildren(createTopbar(), article, createFooter());
  };
  render();
  const offLang = onLangChange(render);
  return () => {
    disposed = true;
    offLang();
    document.title = t("site.title");
  };
}
