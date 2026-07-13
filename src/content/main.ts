export {};

declare const __DEBUG_TOOLS__: boolean;

const runtimeGlobal = globalThis as typeof globalThis & {
  __figmaExportSaverInitialized__?: boolean;
};

type Language = "en" | "es" | "de" | "fr" | "pt_BR" | "ru" | "pl" | "ja" | "ko" | "it" | "sl";

type PngScale = 1 | 2 | 3 | 4;

type FilenamePattern = "prefix-timestamp" | "prefix-format-timestamp" | "timestamp";

type ExportSettings = {
  filenamePrefix: string;
  filenamePattern: FilenamePattern;
  pngScale: PngScale;
  debugPanelVisible: boolean;
  language: Language;
};

const MENU_ITEM_COPY_SVG = "Copy as SVG";
const MENU_ITEM_COPY_PNG = "Copy as PNG";
const MENU_TEXT_MARKERS = [
  MENU_ITEM_COPY_SVG,
  MENU_ITEM_COPY_PNG,
  "Copy layer name",
  "Copy link to selection",
  "Expand all children"
];
const NON_FIGMA_LAYER_MENU_MARKERS = [
  "Implement this design from Figma",
  "Copy example prompt"
];
const INJECTED_ITEM_ATTR = "data-figma-export-saver-item";
const INJECTED_LABEL_ATTR = "data-figma-export-saver-label";
const INJECTED_FORMAT_ATTR = "data-figma-export-saver-format";
const DEBUG_ROOT_ID = "figma-export-saver-debug";
const INJECTED_STYLE_ID = "figma-export-saver-menu-style";
const SUPPRESSED_NATIVE_ROW_CLASS = "figma-export-saver-suppress-native-hover";
const MAX_DEBUG_LINES = 14;
const SETTINGS_KEY = "figmaExportSaverSettings";
const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  filenamePrefix: "figma-export",
  filenamePattern: "prefix-format-timestamp",
  pngScale: 1,
  debugPanelVisible: true,
  language: detectInitialLanguage()
};

let debugRoot: HTMLDivElement | null = null;
let debugBody: HTMLDivElement | null = null;
let debugLines: string[] = [];
let injectTimer = 0;
let injectCount = 0;
let lastMenuSnapshot = "";
let lastContextPoint = { x: 0, y: 0 };
let hoverSuppressionFrame = 0;
let hoverSuppressionTargets: HTMLElement[] = [];
let currentLanguage: Language = DEFAULT_EXPORT_SETTINGS.language;

const menuTranslations: Record<Language, { menuSaveSvg: string; menuSavePng: string }> = {
  en: { menuSaveSvg: "Save as SVG", menuSavePng: "Save as PNG" },
  es: { menuSaveSvg: "Guardar como SVG", menuSavePng: "Guardar como PNG" },
  de: { menuSaveSvg: "Als SVG speichern", menuSavePng: "Als PNG speichern" },
  fr: { menuSaveSvg: "Enregistrer en SVG", menuSavePng: "Enregistrer en PNG" },
  pt_BR: { menuSaveSvg: "Salvar como SVG", menuSavePng: "Salvar como PNG" },
  ru: { menuSaveSvg: "Сохранить как SVG", menuSavePng: "Сохранить как PNG" },
  pl: { menuSaveSvg: "Zapisz jako SVG", menuSavePng: "Zapisz jako PNG" },
  ja: { menuSaveSvg: "SVG として保存", menuSavePng: "PNG として保存" },
  ko: { menuSaveSvg: "SVG로 저장", menuSavePng: "PNG로 저장" },
  it: { menuSaveSvg: "Salva come SVG", menuSavePng: "Salva come PNG" },
  sl: { menuSaveSvg: "Shrani kot SVG", menuSavePng: "Shrani kot PNG" }
};

if (!runtimeGlobal.__figmaExportSaverInitialized__) {
  runtimeGlobal.__figmaExportSaverInitialized__ = true;
  initialize();
}

function initialize() {
  logDebug("init", "Content script loaded.");
  installInjectedMenuStyles();

  const observer = new MutationObserver((mutations) => {
    const menuMutation = mutations.some((mutation) => {
      if (mutation.target instanceof HTMLElement && mutation.target.closest(`#${DEBUG_ROOT_ID}`)) {
        return false;
      }

      return Array.from(mutation.addedNodes).some((node) => {
        return (
          node instanceof HTMLElement &&
          !node.hasAttribute(INJECTED_ITEM_ATTR) &&
          (node.getAttribute("role") === "menu" || node.getAttribute("role") === "menuitem" || node.textContent?.includes("Copy as"))
        );
      });
    });

    if (menuMutation) {
      scheduleInject("mutation");
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  window.addEventListener("contextmenu", (event) => {
    if (isInsideInjectedMenuItem(event.target)) {
      event.preventDefault();
      event.stopPropagation();
      logDebug("event", "contextmenu blocked on injected item");
      return;
    }

    logDebug("event", "contextmenu");
    scheduleInject("contextmenu-40", 40);
    scheduleInject("contextmenu-160", 160);
  }, true);

  window.addEventListener("contextmenu", (event) => {
    lastContextPoint = { x: event.clientX, y: event.clientY };
  }, true);

  window.addEventListener("pointerdown", () => {
    scheduleInject("pointerdown", 60);
  });

  window.addEventListener("keydown", (event) => {
    if (__DEBUG_TOOLS__ && event.altKey && event.shiftKey && event.key.toLowerCase() === "d") {
      toggleDebugPanel();
    }
  });

  scheduleInject("init", 120);
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message.type !== "string") {
      return false;
    }

    if (message.type === "getContentStatus") {
      sendResponse({
        ok: true,
        payload: {
          href: location.href,
          title: document.title,
          debugVisible: debugRoot?.style.display !== "none",
          logLines: debugLines.length
        }
      });
      return false;
    }

    if (message.type === "copyDebugLog") {
      if (!__DEBUG_TOOLS__) {
        sendResponse({ ok: false, error: "Debug tools are not included in this build." });
        return false;
      }

      void navigator.clipboard.writeText(debugLines.join("\n")).then(
        () => sendResponse({ ok: true }),
        (error: unknown) => sendResponse({ ok: false, error: error instanceof Error ? error.message : "Could not copy debug log." })
      );
      return true;
    }

    if (message.type === "setDebugPanelVisible") {
      if (!__DEBUG_TOOLS__) {
        sendResponse({ ok: false, error: "Debug tools are not included in this build." });
        return false;
      }

      const visible = Boolean(message.payload?.visible);
      void saveExportSettings({ debugPanelVisible: visible }).then(() => {
        setDebugPanelVisible(visible);
        sendResponse({ ok: true });
      });
      return true;
    }

    return false;
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[SETTINGS_KEY]) {
      return;
    }

    const nextSettings = normalizeSettings(changes[SETTINGS_KEY].newValue);
    currentLanguage = nextSettings.language;
  });

  if (__DEBUG_TOOLS__) {
    void getExportSettings().then((settings) => {
      currentLanguage = settings.language;
      setDebugPanelVisible(settings.debugPanelVisible);
    });
  } else {
    void getExportSettings().then((settings) => {
      currentLanguage = settings.language;
    });
  }
}

function scheduleInject(reason: string, delay = 80) {
  if (injectTimer) {
    window.clearTimeout(injectTimer);
  }

  injectTimer = window.setTimeout(() => {
    injectTimer = 0;
    injectMenuItems(reason);
  }, delay);
}

function injectMenuItems(reason: string) {
  injectCount += 1;

  const menuItems = getVisibleMenuItems();
  const snapshot = menuItems.map((item) => normalizeWhitespace(item.textContent)).filter(Boolean).slice(0, 10).join(" | ");

  if (snapshot && snapshot !== lastMenuSnapshot) {
    lastMenuSnapshot = snapshot;
    logDebug("menu", snapshot);
  }

  const svgRow = findMenuRowByLabel(menuItems, MENU_ITEM_COPY_SVG);
  const pngRow = findMenuRowByLabel(menuItems, MENU_ITEM_COPY_PNG);

  logDebug(
    "inject",
    `#${injectCount} via ${reason} | menuItems=${menuItems.length} | svg=${svgRow ? "yes" : "no"} | png=${pngRow ? "yes" : "no"}`
  );

  if (svgRow) {
    ensureInjectedItem(svgRow, getMenuLabel("svg"), "svg");
  }

  if (pngRow) {
    ensureInjectedItem(pngRow, getMenuLabel("png"), "png");
  }
}

function getVisibleMenuItems() {
  const activeMenu = findActiveMenuContainer();
  if (!activeMenu) {
    return [];
  }

  return extractMenuRows(activeMenu);
}

function extractMenuRows(activeMenu: HTMLElement) {
  const menuRect = activeMenu.getBoundingClientRect();
  const candidates = Array.from(activeMenu.querySelectorAll<HTMLElement>('div, [role="menuitem"], [role="option"], button'))
    .filter((element) => isVisible(element))
    .filter((element) => !element.closest(`#${DEBUG_ROOT_ID}`))
    .filter((element) => !element.hasAttribute(INJECTED_ITEM_ATTR))
    .filter((element) => {
      const text = normalizeWhitespace(element.textContent);
      const rect = element.getBoundingClientRect();
      if (text.length === 0 || text.length > 140) {
        return false;
      }

      if (rect.height < 14 || rect.height > 52 || rect.width < 80) {
        return false;
      }

      if (rect.height > menuRect.height * 0.45 || rect.width > menuRect.width + 6) {
        return false;
      }

      if (looksLikeCombinedMenuText(text)) {
        return false;
      }

      return true;
    });

  return dedupeMenuRows(candidates, menuRect);
}

function findActiveMenuContainer() {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>('div, section, aside, [role="menu"]'))
    .filter((element) => isVisible(element))
    .filter((element) => !element.closest(`#${DEBUG_ROOT_ID}`))
    .filter((element) => {
      const rect = element.getBoundingClientRect();
      if (rect.width < 120 || rect.width > 460 || rect.height < 70 || rect.height > 760) {
        return false;
      }

      const text = normalizeWhitespace(element.textContent);
      if (NON_FIGMA_LAYER_MENU_MARKERS.some((marker) => text.includes(marker))) {
        return false;
      }

      const hasLayerMenuMarker = MENU_TEXT_MARKERS.some((marker) => text.includes(marker));
      const hasGenericCopy = /\bCopy\b/.test(text);
      return text.length > 8 && text.length < 520 && (hasLayerMenuMarker || hasGenericCopy);
    })
    .sort((left, right) => scoreMenuCandidate(left) - scoreMenuCandidate(right));

  const menu = candidates[0] ?? null;
  if (menu) {
    const rect = menu.getBoundingClientRect();
    logDebug("menu-box", `x=${Math.round(rect.left)} y=${Math.round(rect.top)} w=${Math.round(rect.width)} h=${Math.round(rect.height)}`);
  }

  return menu;
}

function scoreMenuCandidate(element: HTMLElement) {
  const text = normalizeWhitespace(element.textContent);
  let score = distanceToContext(element);

  if (text.includes(MENU_ITEM_COPY_SVG) || text.includes(MENU_ITEM_COPY_PNG)) {
    score -= 360;
  }

  if (text.includes("Copy layer name") || text.includes("Copy link to selection")) {
    score -= 160;
  }

  if (element.getAttribute("role") === "menu") {
    score -= 60;
  }

  const rect = element.getBoundingClientRect();
  score += (rect.width * rect.height) / 30_000;
  return score;
}

function distanceToContext(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  return Math.hypot(centerX - lastContextPoint.x, centerY - lastContextPoint.y);
}

function findMenuRowByLabel(candidates: HTMLElement[], label: string) {
  const directMatch = candidates
    .map((element) => resolveMenuRow(element, label))
    .find((element): element is HTMLElement => Boolean(element));

  if (directMatch) {
    logDebug("match", `${label} -> ${describeElement(directMatch)}`);
    return directMatch;
  }

  return null;
}

function resolveMenuRow(element: HTMLElement, label: string) {
  const text = normalizeWhitespace(element.textContent);
  const isMatch = text === label || text.startsWith(`${label} `) || text.startsWith(label + "⌘") || text.startsWith(label + "⇧") || text.startsWith(label + "Ctrl");
  if (!isMatch) {
    return null;
  }

  let row: HTMLElement = element;
  let cursor = element.parentElement;
  while (cursor && !cursor.closest(`#${DEBUG_ROOT_ID}`)) {
    const parentText = normalizeWhitespace(cursor.textContent);
    const rect = cursor.getBoundingClientRect();
    if (
      parentText.includes(label) &&
      !containsOtherMenuLabels(parentText, label) &&
      rect.height >= 16 &&
      rect.height <= 54 &&
      rect.width >= row.getBoundingClientRect().width
    ) {
      row = cursor;
      cursor = cursor.parentElement;
      continue;
    }

    break;
  }

  return row;
}

function dedupeMenuRows(rows: HTMLElement[], menuRect: DOMRect) {
  const bySlot = new Map<string, HTMLElement>();

  for (const row of rows) {
    const rect = row.getBoundingClientRect();
    const text = normalizeWhitespace(row.textContent);
    const slot = `${Math.round(rect.top / 4)}:${text}`;
    const existing = bySlot.get(slot);

    if (!existing) {
      bySlot.set(slot, row);
      continue;
    }

    const existingRect = existing.getBoundingClientRect();
    const rowScore = rowCandidateScore(rect, menuRect);
    const existingScore = rowCandidateScore(existingRect, menuRect);
    if (rowScore > existingScore) {
      bySlot.set(slot, row);
    }
  }

  return Array.from(bySlot.values()).sort((left, right) => left.getBoundingClientRect().top - right.getBoundingClientRect().top);
}

function rowCandidateScore(rect: DOMRect, menuRect: DOMRect) {
  const widthFit = 1 - Math.min(Math.abs(rect.width - menuRect.width) / Math.max(menuRect.width, 1), 1);
  const rowHeightFit = rect.height >= 22 && rect.height <= 38 ? 1 : 0;
  return widthFit * 10 + rowHeightFit;
}

function containsOtherMenuLabels(text: string, currentLabel: string) {
  return [MENU_ITEM_COPY_SVG, MENU_ITEM_COPY_PNG, "Copy layer name", "Copy link to selection", "Expand all children"]
    .filter((label) => label !== currentLabel)
    .some((label) => text.includes(label));
}

function looksLikeCombinedMenuText(text: string) {
  const markerCount = [MENU_ITEM_COPY_SVG, MENU_ITEM_COPY_PNG, "Copy layer name", "Copy link to selection", "Expand all children"].filter((label) =>
    text.includes(label)
  ).length;
  return markerCount > 1 || text.includes("Expand all childrenCopy") || text.includes("Copy as SVGCopy as PNG");
}

function describeElement(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  const text = normalizeWhitespace(element.textContent);
  return `${text.slice(0, 70)} @ x=${Math.round(rect.left)} y=${Math.round(rect.top)} w=${Math.round(rect.width)} h=${Math.round(rect.height)}`;
}

function ensureInjectedItem(sourceRow: HTMLElement, label: string, format: "svg" | "png") {
  const parent = sourceRow.parentElement;
  if (!parent) {
    logDebug("warn", `No parent for ${label}.`);
    return;
  }

  const activeMenu = findActiveMenuContainer();
  const duplicateScope = activeMenu ?? parent;
  cleanupInjectedDuplicates(duplicateScope);
  const alreadyInjected = Array.from(duplicateScope.querySelectorAll<HTMLElement>(`[${INJECTED_ITEM_ATTR}]`)).some(
    (element) => getInjectedItemLabel(element) === format
  );
  if (alreadyInjected) {
    return;
  }

  const clone = sourceRow.cloneNode(true);
  if (!(clone instanceof HTMLElement)) {
    logDebug("warn", `Could not clone source row for ${label}.`);
    return;
  }

  clone.setAttribute(INJECTED_ITEM_ATTR, "true");
  clone.setAttribute(INJECTED_LABEL_ATTR, label);
  clone.setAttribute(INJECTED_FORMAT_ATTR, format);
  clone.setAttribute("role", clone.getAttribute("role") || "menuitem");
  clone.tabIndex = 0;
  setRowLabel(clone, label);
  clearShortcutLabel(clone);
  addDownloadIcon(clone, label);
  clone.addEventListener(
    "contextmenu",
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      logDebug("event", `${label} contextmenu blocked.`);
    },
    true
  );
  clone.addEventListener(
    "click",
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      logDebug("click", `${label} pressed.`);
      void handleSaveAction(sourceRow, format);
    },
    true
  );
  clone.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    logDebug("key", `${label} pressed via keyboard.`);
    void handleSaveAction(sourceRow, format);
  });

  parent.insertBefore(clone, sourceRow.nextSibling);
  makeInjectedRowInteractive(clone, sourceRow);
  logDebug("inject", `${label} inserted.`);
}

function isInsideInjectedMenuItem(target: EventTarget | null) {
  return target instanceof HTMLElement && Boolean(target.closest(`[${INJECTED_ITEM_ATTR}]`));
}

function cleanupInjectedDuplicates(scope: HTMLElement) {
  const seen = new Set<string>();
  for (const item of Array.from(scope.querySelectorAll<HTMLElement>(`[${INJECTED_ITEM_ATTR}]`))) {
    const label = getInjectedItemLabel(item);
    if (!label) {
      continue;
    }

    if (seen.has(label)) {
      item.remove();
      logDebug("inject", `Removed duplicate ${label}.`);
      continue;
    }

    seen.add(label);
  }
}

function getInjectedItemLabel(item: HTMLElement) {
  const format = item.getAttribute(INJECTED_FORMAT_ATTR);
  if (format === "svg" || format === "png") {
    return format;
  }

  const text = normalizeWhitespace(item.textContent);
  if (text.includes(getMenuLabel("svg"))) {
    return "svg";
  }

  if (text.includes(getMenuLabel("png"))) {
    return "png";
  }

  return "";
}

function makeInjectedRowInteractive(row: HTMLElement, sourceRow: HTMLElement) {
  const idleBackground = row.style.backgroundColor || "";
  const idleCursor = row.style.cursor || "";
  const idleColor = row.style.color || "";
  const hoverBackground = "rgb(24, 184, 96)";
  const activeBackground = "rgb(20, 160, 82)";
  const sourceRect = sourceRow.getBoundingClientRect();
  const parentRect = sourceRow.parentElement?.getBoundingClientRect();
  const horizontalInset = parentRect ? Math.max(0, sourceRect.left - parentRect.left) : 0;
  const availableWidth = parentRect ? parentRect.width - horizontalInset * 2 : sourceRect.width;

  row.style.cursor = "pointer";
  row.style.userSelect = "none";
  row.style.boxSizing = "border-box";
  row.style.width = `${Math.round(Math.max(sourceRect.width, availableWidth))}px`;
  row.style.minHeight = `${Math.round(sourceRect.height)}px`;
  row.style.maxWidth = "none";
  row.style.marginRight = "0";
  row.style.paddingRight = sourceRow.style.paddingRight || row.style.paddingRight;
  row.style.borderRadius = row.style.borderRadius || "4px";
  row.style.outline = "none";
  row.style.boxShadow = "none";
  row.style.backgroundColor = idleBackground;
  row.style.transition = "background-color 80ms ease, color 80ms ease";

  row.addEventListener("mouseenter", () => {
    clearNativeMenuRowHover(sourceRow, row);
    startNativeHoverSuppression(sourceRow, row);
    row.style.backgroundColor = hoverBackground;
    row.style.color = "#ffffff";
  });

  row.addEventListener("mouseleave", () => {
    stopNativeHoverSuppression();
    row.style.backgroundColor = idleBackground;
    row.style.color = idleColor;
    row.style.cursor = idleCursor || "pointer";
  });

  row.addEventListener("pointerdown", () => {
    clearNativeMenuRowHover(sourceRow, row);
    startNativeHoverSuppression(sourceRow, row);
    row.style.backgroundColor = activeBackground;
  });

  row.addEventListener("pointerup", () => {
    row.style.backgroundColor = hoverBackground;
    row.style.color = "#ffffff";
  });

  row.addEventListener("focus", () => {
    clearNativeMenuRowHover(sourceRow, row);
    startNativeHoverSuppression(sourceRow, row);
    row.style.backgroundColor = hoverBackground;
    row.style.color = "#ffffff";
  });

  row.addEventListener("blur", () => {
    stopNativeHoverSuppression();
    row.style.backgroundColor = idleBackground;
    row.style.color = idleColor;
  });
}

function installInjectedMenuStyles() {
  if (document.getElementById(INJECTED_STYLE_ID)) {
    return;
  }

  const style = document.createElement("style");
  style.id = INJECTED_STYLE_ID;
  style.textContent = `
    .${SUPPRESSED_NATIVE_ROW_CLASS},
    .${SUPPRESSED_NATIVE_ROW_CLASS} * {
      background: transparent !important;
      background-color: transparent !important;
      box-shadow: none !important;
    }
  `;
  document.documentElement.appendChild(style);
}

function startNativeHoverSuppression(sourceRow: HTMLElement, relatedTarget: HTMLElement) {
  stopNativeHoverSuppression();
  hoverSuppressionTargets = collectNativeHoverTargets(sourceRow);

  const suppress = () => {
    for (const target of hoverSuppressionTargets) {
      target.classList.add(SUPPRESSED_NATIVE_ROW_CLASS);
      target.removeAttribute("aria-selected");
      target.removeAttribute("data-hovered");
      target.removeAttribute("data-highlighted");
      target.style.backgroundColor = "";
      target.style.boxShadow = "";
    }

    clearNativeMenuRowHover(sourceRow, relatedTarget);
    hoverSuppressionFrame = window.requestAnimationFrame(suppress);
  };

  suppress();
}

function stopNativeHoverSuppression() {
  if (hoverSuppressionFrame) {
    window.cancelAnimationFrame(hoverSuppressionFrame);
    hoverSuppressionFrame = 0;
  }

  for (const target of hoverSuppressionTargets) {
    target.classList.remove(SUPPRESSED_NATIVE_ROW_CLASS);
  }
  hoverSuppressionTargets = [];
}

function collectNativeHoverTargets(sourceRow: HTMLElement) {
  const targets = new Set<HTMLElement>([sourceRow]);
  const sourceRect = sourceRow.getBoundingClientRect();
  const sourceParent = sourceRow.parentElement;

  if (sourceParent) {
    for (const element of Array.from(sourceParent.querySelectorAll<HTMLElement>("*"))) {
      if (element.hasAttribute(INJECTED_ITEM_ATTR) || element.closest(`[${INJECTED_ITEM_ATTR}]`)) {
        continue;
      }

      const rect = element.getBoundingClientRect();
      const text = normalizeWhitespace(element.textContent);
      const looksLikeMenuRow =
        text.length > 0 &&
        text.length < 140 &&
        rect.height >= 14 &&
        rect.height <= 54 &&
        rect.width >= sourceRect.width * 0.65;

      if (looksLikeMenuRow) {
        targets.add(element);
      }
    }
  }

  let cursor = sourceRow.parentElement;

  while (cursor && !cursor.closest(`#${DEBUG_ROOT_ID}`)) {
    const rect = cursor.getBoundingClientRect();
    const text = normalizeWhitespace(cursor.textContent);
    const sameVisualRow =
      Math.abs(rect.top - sourceRect.top) <= 2 &&
      Math.abs(rect.height - sourceRect.height) <= 6 &&
      rect.width >= sourceRect.width;

    if (sameVisualRow && text.includes(normalizeWhitespace(sourceRow.textContent))) {
      targets.add(cursor);
      cursor = cursor.parentElement;
      continue;
    }

    break;
  }

  return Array.from(targets);
}

function clearNativeMenuRowHover(sourceRow: HTMLElement, relatedTarget: HTMLElement) {
  const elements = [sourceRow, ...Array.from(sourceRow.querySelectorAll<HTMLElement>("*"))];
  for (const element of elements) {
    element.removeAttribute("aria-selected");
    element.removeAttribute("data-hovered");
    element.removeAttribute("data-highlighted");
    element.style.backgroundColor = "";
    element.style.color = "";
  }

  const rect = sourceRow.getBoundingClientRect();
  const eventPoint = {
    clientX: relatedTarget.getBoundingClientRect().left + 4,
    clientY: relatedTarget.getBoundingClientRect().top + 4
  };

  sourceRow.dispatchEvent(new PointerEvent("pointerout", {
    bubbles: true,
    cancelable: true,
    composed: true,
    pointerId: 1,
    pointerType: "mouse",
    relatedTarget,
    ...eventPoint
  }));
  sourceRow.dispatchEvent(new MouseEvent("mouseout", {
    bubbles: true,
    cancelable: true,
    composed: true,
    relatedTarget,
    ...eventPoint
  }));
  sourceRow.dispatchEvent(new PointerEvent("pointerleave", {
    bubbles: false,
    cancelable: true,
    composed: true,
    pointerId: 1,
    pointerType: "mouse",
    relatedTarget,
    clientX: rect.left - 2,
    clientY: rect.top - 2
  }));
  sourceRow.dispatchEvent(new MouseEvent("mouseleave", {
    bubbles: false,
    cancelable: true,
    composed: true,
    relatedTarget,
    clientX: rect.left - 2,
    clientY: rect.top - 2
  }));
}

function addDownloadIcon(row: HTMLElement, label: string) {
  const labelElement = findLabelElement(row, label);
  if (!labelElement || labelElement.querySelector("[data-figma-export-saver-icon]")) {
    return;
  }

  labelElement.style.alignItems = "center";
  labelElement.style.gap = "7px";
  if (labelElement === row) {
    labelElement.style.display = "flex";
    labelElement.style.width = "100%";
  } else {
    labelElement.style.display = "inline-flex";
  }

  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("data-figma-export-saver-icon", "true");
  icon.setAttribute("viewBox", "0 0 16 16");
  icon.setAttribute("width", "14");
  icon.setAttribute("height", "14");
  icon.setAttribute("aria-hidden", "true");
  icon.style.flex = "0 0 auto";
  icon.style.color = "currentColor";

  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  path.setAttribute("stroke-width", "1.7");
  path.setAttribute("d", "M8 2.5v7m0 0 3-3m-3 3-3-3M3.5 12.5h9");

  icon.appendChild(path);
  labelElement.prepend(icon);
}

function findLabelElement(row: HTMLElement, label: string) {
  if (normalizeWhitespace(row.textContent) === label) {
    return row;
  }

  return Array.from(row.querySelectorAll<HTMLElement>("*")).find((element) => normalizeWhitespace(element.textContent) === label) ?? null;
}

async function handleSaveAction(sourceRow: HTMLElement, format: "svg" | "png") {
  try {
    logDebug("save", `Triggering native copy for ${format}.`);
    triggerNativeMenuRow(sourceRow);

    if (format === "svg") {
      const svg = await waitForClipboardValue(() => readSvgFromClipboard(), 1800);
      if (!svg) {
        throw new Error("SVG data was not found in the clipboard.");
      }

      const settings = await safeGetExportSettings();
      logDebug("clipboard", `SVG captured (${svg.length} chars).`);
      await downloadText(buildFilename("svg", settings), svg, "image/svg+xml;charset=utf-8");
      logDebug("save", "SVG download requested.");
      return;
    }

    const pngBlob = await waitForClipboardValue(() => readPngFromClipboard(), 2400);
    if (!pngBlob) {
      throw new Error("PNG data was not found in the clipboard.");
    }

    const settings = await safeGetExportSettings();
    const scaledBlob = await scalePngBlob(pngBlob, settings.pngScale);
    logDebug("clipboard", `PNG captured (${pngBlob.size} bytes, ${settings.pngScale}x).`);
    await downloadBlob(buildFilename("png", settings), scaledBlob);
    logDebug("save", "PNG download requested.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown save error.";
    logDebug("error", message);
    console.error("[Figma Export Saver]", error);
  }
}

function triggerNativeMenuRow(row: HTMLElement) {
  const rect = row.getBoundingClientRect();
  const eventInit = {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    button: 0,
    buttons: 1,
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2
  };

  row.dispatchEvent(new PointerEvent("pointerdown", { ...eventInit, pointerId: 1, pointerType: "mouse", isPrimary: true }));
  row.dispatchEvent(new MouseEvent("mousedown", eventInit));
  row.dispatchEvent(new PointerEvent("pointerup", { ...eventInit, buttons: 0, pointerId: 1, pointerType: "mouse", isPrimary: true }));
  row.dispatchEvent(new MouseEvent("mouseup", { ...eventInit, buttons: 0 }));
  row.dispatchEvent(new MouseEvent("click", { ...eventInit, buttons: 0 }));
  row.click();
}

async function waitForClipboardValue<T>(reader: () => Promise<T | null | "">, timeoutMs: number) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    const value = await reader();
    if (value) {
      return value;
    }

    await wait(120);
  }

  return null;
}

function setRowLabel(row: HTMLElement, label: string) {
  const descendants = Array.from(row.querySelectorAll<HTMLElement>("*")).filter((element) => normalizeWhitespace(element.textContent) !== "");
  const target = descendants.find((element) => {
    const text = normalizeWhitespace(element.textContent);
    return text.startsWith(MENU_ITEM_COPY_SVG) || text.startsWith(MENU_ITEM_COPY_PNG);
  });

  if (target) {
    target.textContent = label;
    return;
  }

  row.textContent = label;
}

function clearShortcutLabel(row: HTMLElement) {
  const descendants = Array.from(row.querySelectorAll<HTMLElement>("*"));
  for (const element of descendants) {
    const text = normalizeWhitespace(element.textContent);
    if (!text) {
      continue;
    }

    if (text.includes("⌘") || text.includes("⇧") || text.includes("Ctrl") || text.includes("Alt")) {
      element.textContent = "";
    }
  }
}

async function readSvgFromClipboard() {
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const svgType = item.types.find((type) => type === "image/svg+xml" || type === "text/plain");
      if (!svgType) {
        continue;
      }

      const blob = await item.getType(svgType);
      const text = await blob.text();
      return isSvgText(text) ? text : "";
    }
  } catch (error) {
    logDebug("clipboard", `navigator.clipboard.read() failed for SVG: ${error instanceof Error ? error.message : "unknown"}`);
  }

  try {
    const text = await navigator.clipboard.readText();
    return isSvgText(text) ? text : "";
  } catch (error) {
    logDebug("clipboard", `navigator.clipboard.readText() failed: ${error instanceof Error ? error.message : "unknown"}`);
    return "";
  }
}

function isSvgText(text: string) {
  const normalized = text.trim();
  return normalized.startsWith("<svg") || normalized.startsWith("<?xml") && normalized.includes("<svg");
}

async function readPngFromClipboard() {
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const pngType = item.types.find((type) => type === "image/png");
      if (!pngType) {
        continue;
      }

      return item.getType(pngType);
    }
  } catch (error) {
    logDebug("clipboard", `navigator.clipboard.read() failed for PNG: ${error instanceof Error ? error.message : "unknown"}`);
  }

  return null;
}

async function downloadText(filename: string, text: string, mimeType: string) {
  const blob = new Blob([text], { type: mimeType });
  await downloadBlob(filename, blob);
}

async function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);

  try {
    try {
      const response = await chrome.runtime.sendMessage({
        type: "downloadFile",
        payload: { filename, url }
      });

      if (response?.ok) {
        return;
      }

      throw new Error(response?.error || "Download failed.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Download failed.";
      logDebug("download", `Runtime download failed, using page fallback: ${message}`);
      downloadBlobFromPage(url, filename);
    }
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

function downloadBlobFromPage(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.documentElement.appendChild(link);
  link.click();
  link.remove();
}

async function scalePngBlob(blob: Blob, scale: number) {
  if (scale === 1) {
    return blob;
  }

  const image = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));

  const context = canvas.getContext("2d");
  if (!context) {
    image.close();
    return blob;
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();

  return new Promise<Blob>((resolve) => {
    canvas.toBlob((scaledBlob) => {
      resolve(scaledBlob ?? blob);
    }, "image/png");
  });
}

function buildFilename(extension: "svg" | "png", settings?: Awaited<ReturnType<typeof getExportSettings>>) {
  const timestamp = new Date().toISOString().replaceAll(":", "-");
  const safePrefix = settings?.filenamePrefix || "figma-export";
  const pattern = settings?.filenamePattern || "prefix-format-timestamp";

  if (pattern === "timestamp") {
    return `${timestamp}.${extension}`;
  }

  if (pattern === "prefix-timestamp") {
    return `${safePrefix}-${timestamp}.${extension}`;
  }

  return `${safePrefix}-${extension}-${timestamp}.${extension}`;
}

async function getExportSettings() {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  return normalizeSettings(result[SETTINGS_KEY]);
}

async function safeGetExportSettings() {
  try {
    return await getExportSettings();
  } catch (error) {
    logDebug("settings", `Using default settings: ${error instanceof Error ? error.message : "storage unavailable"}`);
    return DEFAULT_EXPORT_SETTINGS;
  }
}

async function saveExportSettings(settings: Partial<ExportSettings>) {
  const current = await getExportSettings();
  const next = normalizeSettings({ ...current, ...settings });
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

function normalizeSettings(value: unknown): ExportSettings {
  const settings = typeof value === "object" && value !== null ? (value as Partial<ExportSettings>) : {};
  const filenamePrefix = sanitizeFilenamePart(settings.filenamePrefix || DEFAULT_EXPORT_SETTINGS.filenamePrefix) || DEFAULT_EXPORT_SETTINGS.filenamePrefix;
  const filenamePattern: FilenamePattern = isFilenamePattern(settings.filenamePattern)
    ? settings.filenamePattern
    : DEFAULT_EXPORT_SETTINGS.filenamePattern;
  const pngScale: PngScale = isPngScale(settings.pngScale) ? settings.pngScale : DEFAULT_EXPORT_SETTINGS.pngScale;
  const debugPanelVisible = typeof settings.debugPanelVisible === "boolean" ? settings.debugPanelVisible : DEFAULT_EXPORT_SETTINGS.debugPanelVisible;
  const language = isLanguage(settings.language) ? settings.language : DEFAULT_EXPORT_SETTINGS.language;

  return {
    filenamePrefix,
    filenamePattern,
    pngScale,
    debugPanelVisible,
    language
  };
}

function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "es" || value === "de" || value === "fr" || value === "pt_BR" || value === "ru" || value === "pl" || value === "ja" || value === "ko" || value === "it" || value === "sl";
}

function getMenuLabel(format: "svg" | "png") {
  const dictionary = menuTranslations[currentLanguage] ?? menuTranslations.en;
  return format === "svg" ? dictionary.menuSaveSvg : dictionary.menuSavePng;
}

function detectInitialLanguage(): Language {
  const locale = `${navigator.language || "en"}`.toLowerCase();
  if (locale.startsWith("es")) return "es";
  if (locale.startsWith("de")) return "de";
  if (locale.startsWith("fr")) return "fr";
  if (locale.startsWith("pt-br") || locale.startsWith("pt")) return "pt_BR";
  if (locale.startsWith("ru")) return "ru";
  if (locale.startsWith("pl")) return "pl";
  if (locale.startsWith("ja")) return "ja";
  if (locale.startsWith("ko")) return "ko";
  if (locale.startsWith("it")) return "it";
  if (locale.startsWith("sl")) return "sl";
  return "en";
}

function sanitizeFilenamePart(value: string) {
  return value
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function isFilenamePattern(value: unknown): value is FilenamePattern {
  return value === "prefix-timestamp" || value === "prefix-format-timestamp" || value === "timestamp";
}

function isPngScale(value: unknown): value is PngScale {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

function normalizeWhitespace(value: string | null | undefined) {
  return (value || "").replace(/\s+/g, " ").trim();
}

function isVisible(element: HTMLElement) {
  const style = window.getComputedStyle(element);
  return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity || "1") > 0;
}

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function logDebug(scope: string, message: string) {
  const line = `[${scope}] ${message}`;
  console.log("[Figma Export Saver]", line);
  debugLines.push(line);
  if (debugLines.length > 200) {
    debugLines = debugLines.slice(-200);
  }

  if (!__DEBUG_TOOLS__) {
    return;
  }

  ensureDebugRoot();
  const entry = document.createElement("div");
  entry.textContent = line;
  debugBody?.appendChild(entry);

  while ((debugBody?.childElementCount ?? 0) > MAX_DEBUG_LINES) {
    debugBody?.firstElementChild?.remove();
  }
}

function ensureDebugRoot() {
  if (debugRoot && document.body.contains(debugRoot)) {
    return debugRoot;
  }

  debugRoot = document.createElement("div");
  debugRoot.id = DEBUG_ROOT_ID;
  debugRoot.style.position = "fixed";
  debugRoot.style.right = "12px";
  debugRoot.style.bottom = "12px";
  debugRoot.style.zIndex = "2147483647";
  debugRoot.style.width = "360px";
  debugRoot.style.maxHeight = "240px";
  debugRoot.style.overflow = "auto";
  debugRoot.style.padding = "10px";
  debugRoot.style.borderRadius = "12px";
  debugRoot.style.background = "rgba(15, 23, 42, 0.92)";
  debugRoot.style.color = "#e5eefc";
  debugRoot.style.font = "12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace";
  debugRoot.style.boxShadow = "0 18px 40px rgba(0,0,0,0.28)";
  debugRoot.style.pointerEvents = "auto";
  debugRoot.style.display = "flex";
  debugRoot.style.flexDirection = "column";
  debugRoot.style.gap = "8px";

  const header = document.createElement("div");
  header.style.display = "flex";
  header.style.alignItems = "center";
  header.style.justifyContent = "space-between";
  header.style.gap = "8px";

  const title = document.createElement("strong");
  title.textContent = "Figma Export Saver Debug";
  title.style.fontWeight = "700";
  title.style.fontSize = "12px";

  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.textContent = "Copy log";
  copyButton.style.border = "1px solid rgba(255,255,255,0.14)";
  copyButton.style.borderRadius = "8px";
  copyButton.style.background = "rgba(255,255,255,0.08)";
  copyButton.style.color = "#ffffff";
  copyButton.style.padding = "4px 8px";
  copyButton.style.font = "12px/1.2 ui-sans-serif, system-ui, sans-serif";
  copyButton.style.cursor = "pointer";
  copyButton.addEventListener("click", async () => {
    const text = debugLines.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      logDebug("debug", "Log copied to clipboard.");
    } catch (error) {
      logDebug("error", `Copy log failed: ${error instanceof Error ? error.message : "unknown"}`);
    }
  });

  header.appendChild(title);
  header.appendChild(copyButton);

  debugBody = document.createElement("div");
  debugBody.style.display = "flex";
  debugBody.style.flexDirection = "column";
  debugBody.style.gap = "2px";
  debugBody.style.overflow = "auto";
  debugBody.style.whiteSpace = "pre-wrap";

  debugRoot.appendChild(header);
  debugRoot.appendChild(debugBody);
  document.body.appendChild(debugRoot);
  return debugRoot;
}

function toggleDebugPanel() {
  const root = ensureDebugRoot();
  setDebugPanelVisible(root.style.display === "none");
}

function setDebugPanelVisible(visible: boolean) {
  const root = ensureDebugRoot();
  root.style.display = visible ? "flex" : "none";
}
