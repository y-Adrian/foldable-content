import { setIcon } from "obsidian";
import { defaultTitle, foldActionLabel, t } from "./i18n";

/**
 * Add the same explicit Collapse affordance used by top-level folds. The
 * summary itself remains the native pointer/keyboard toggle, so one control
 * never replaces the other.
 */
export function addFoldCollapseControl(
  details: HTMLDetailsElement,
  title: string,
): void {
  const summary = details.querySelector<HTMLElement>(":scope > summary");
  if (!summary || summary.querySelector(":scope > .fd-fold-collapse")) return;

  const collapse = createEl("button", {
    cls: "fd-fold-collapse clickable-icon",
    attr: {
      type: "button",
      "aria-label": foldActionLabel(true, title),
      "data-tooltip-position": "top",
    },
  });
  setIcon(collapse, "chevron-up");
  collapse.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    details.open = false;
  });
  collapse.addEventListener("keydown", (event) => {
    event.stopPropagation();
  });
  summary.appendChild(collapse);
}

/**
 * Bring nested/native `<details>` elements in a rendered Markdown subtree up
 * to the same baseline as plugin-owned folds: an explicit Collapse button,
 * modal summary styling, and a padded content wrapper. A native details
 * element may already contain its body as loose child nodes, so move those
 * into `.fd-prose-content` without reparsing their HTML.
 *
 * IDs are stable because the operation is a no-op once `.fd-prose` is set.
 */
export function enhanceNestedProseFolds(root: HTMLElement): void {
  const candidates = Array.from(
    root.querySelectorAll<HTMLDetailsElement>(
      "details:not(.fd-prose):not(.fd-code-fold)",
    ),
  );

  for (const details of candidates) {
    const summary = details.querySelector<HTMLElement>(":scope > summary");
    if (!summary) continue;

    details.classList.add("fd-prose", "fd-reading-prose", "fd-native-prose");
    summary.classList.add("fd-prose-summary");
    if (!details.dataset.fdExplicit) {
      details.dataset.fdExplicit = details.hasAttribute("open") ? "true" : "";
    }

    let content = details.querySelector<HTMLElement>(
      ":scope > .fd-prose-content",
    );
    if (!content) {
      content = createDiv({ cls: "fd-prose-content markdown-rendered" });
      for (const child of Array.from(details.childNodes)) {
        if (child !== summary) content.appendChild(child);
      }
      details.appendChild(content);
    }

    addFoldCollapseControl(
      details,
      summary.textContent?.trim() || defaultTitle("fold"),
    );
  }
}

/** Add an in-place Edit control to a rendered fold summary. */
export function addFoldEditControl(
  details: HTMLDetailsElement,
  title: string,
  onEdit: () => void,
): void {
  const summary = details.querySelector<HTMLElement>(":scope > summary");
  if (!summary || summary.querySelector(":scope > .fd-fold-edit")) return;

  const edit = createEl("button", {
    cls: "fd-fold-edit clickable-icon",
    attr: {
      type: "button",
      "aria-label": t(`编辑：${title}`, `Edit ${title}`),
      "data-tooltip-position": "top",
    },
  });
  setIcon(edit, "pencil");
  edit.createSpan({
    cls: "fd-fold-edit-label",
    text: t("编辑", "Edit"),
  });
  edit.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    onEdit();
  });
  edit.addEventListener("keydown", (event) => {
    event.stopPropagation();
  });
  summary.appendChild(edit);
}
