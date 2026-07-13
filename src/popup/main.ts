export {};

declare const __DEBUG_TOOLS__: boolean;

import { detectInitialLanguage, languageLabels, supportedLanguages, translate, type TranslationKey } from "../i18n";
import type { Language } from "../types";

type PngScale = 1 | 2 | 3 | 4;

type FilenamePattern = "prefix-timestamp" | "prefix-format-timestamp" | "timestamp";

type ExportSettings = {
  filenamePrefix: string;
  filenamePattern: FilenamePattern;
  pngScale: PngScale;
  debugPanelVisible: boolean;
  theme: "light" | "dark";
  language: Language;
};

type ContentStatus = {
  href: string;
  title: string;
  debugVisible: boolean;
  logLines: number;
};

type PopupStatusState = "ready" | "not_figma" | "needs_reload";

type PopupStatus = {
  state: PopupStatusState;
  content: ContentStatus | null;
  error?: string;
};

const SETTINGS_KEY = "figmaExportSaverSettings";
const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  filenamePrefix: "figma-export",
  filenamePattern: "prefix-format-timestamp",
  pngScale: 1,
  debugPanelVisible: true,
  theme: "light",
  language: detectInitialLanguage()
};

const appRoot = document.querySelector<HTMLDivElement>("#app");

if (!appRoot) {
  throw new Error("Popup root was not found.");
}

const root = appRoot;

let settings: ExportSettings = DEFAULT_EXPORT_SETTINGS;
let popupStatus: PopupStatus = { state: "not_figma", content: null };
let statusMessage = "";
let isLanguageMenuOpen = false;

installStyles();
document.addEventListener("pointerdown", handleDocumentPointerDown);
document.addEventListener("keydown", handleDocumentKeydown);
void initializePopup();

async function initializePopup() {
  settings = await getExportSettings();
  popupStatus = await getCurrentTabStatus();
  statusMessage = getPrimaryStatusMessage();
  render();
}

function t(key: TranslationKey, values: Record<string, string | number> = {}) {
  return translate(settings.language, key, values);
}

function render() {
  document.documentElement.dataset.xuiAccent = "figma";
  document.documentElement.dataset.xuiTheme = settings.theme;
  const currentLanguageCode = getLanguageCode(settings.language);
  const currentLanguageFlag = getLanguageFlag(settings.language);
  const isReady = popupStatus.state === "ready";
  const statusSecondary = getSecondaryStatusMessage();
  const statusBadge = isReady ? t("statusActive") : popupStatus.state === "needs_reload" ? t("statusNeedsReload") : t("statusIdle");
  root.innerHTML = `
    <main class="xui-root xui-popup" data-xui-accent="figma" data-xui-theme="${settings.theme}">
      <div class="xui-topbar xui-topbar--app">
        <div class="xui-brand">
          <span class="xui-app-icon"><img src="icons/icon-32.png" alt="" /></span>
          <span class="xui-brand__name">${escapeHtml(t("appName"))}</span>
        </div>
        <div class="xui-header-actions">
          <div class="xui-language">
            <button id="languageTrigger" class="xui-language__trigger" type="button" aria-label="${escapeAttribute(t("languageLabel"))}" aria-expanded="${isLanguageMenuOpen ? "true" : "false"}">
              <span class="xui-language__main"><span class="xui-language__flag">${currentLanguageFlag}</span><span class="xui-language__code">${currentLanguageCode}</span></span>
              <span class="xui-language__caret">▾</span>
            </button>
            ${isLanguageMenuOpen ? renderLanguagePopover() : ""}
          </div>
          <button id="themeToggle" class="xui-icon-button xui-theme-toggle" type="button" aria-label="${escapeAttribute(t("themeToggleLabel"))}">
            <span>${settings.theme === "dark" ? "☀" : "☾"}</span>
          </button>
        </div>
      </div>

      <div class="xui-popup__body">
        <section class="xui-status">
          <span class="xui-status__dot ${isReady ? "" : "xui-status__dot--idle"}" aria-hidden="true"></span>
          <div>
            <strong>${escapeHtml(statusMessage)}</strong>
            <span>${escapeHtml(statusSecondary)}</span>
          </div>
          <span class="xui-badge ${isReady ? "xui-badge--accent" : ""}">${escapeHtml(statusBadge)}</span>
        </section>

        <section class="xui-section">
          <div class="xui-section__head">
            <h2 class="xui-section__title">${escapeHtml(t("sectionExportDefaults"))}</h2>
            <span class="xui-meta">${escapeHtml(t("savedLocally"))}</span>
          </div>
          <div class="xui-section__body">
            <label class="xui-field">
              <span>${escapeHtml(t("fieldFilePrefix"))}</span>
              <input id="filenamePrefix" class="xui-input" type="text" value="${escapeAttribute(settings.filenamePrefix)}" spellcheck="false" />
            </label>

            <label class="xui-field">
              <span>${escapeHtml(t("fieldNaming"))}</span>
              <select id="filenamePattern" class="xui-select">
                ${filenamePatternOption("prefix-format-timestamp", t("patternPrefixFormatTimestamp"))}
                ${filenamePatternOption("prefix-timestamp", t("patternPrefixTimestamp"))}
                ${filenamePatternOption("timestamp", t("patternTimestamp"))}
              </select>
            </label>

            <div class="xui-field">
              <span>${escapeHtml(t("fieldPngScale"))}</span>
              <div class="xui-segmented" role="radiogroup" aria-label="${escapeAttribute(t("fieldPngScale"))}">
                ${scaleButton(1)}
                ${scaleButton(2)}
                ${scaleButton(3)}
                ${scaleButton(4)}
              </div>
            </div>
          </div>
        </section>

        ${__DEBUG_TOOLS__ ? renderDebugTools() : ""}

        <div class="xui-callout">
          <strong>${escapeHtml(t("calloutTitle"))}</strong>
          <p>${escapeHtml(t("calloutBody"))}</p>
        </div>
      </div>
    </main>
  `;

  bindEvents();
}

function bindEvents() {
  const filenamePrefix = document.querySelector<HTMLInputElement>("#filenamePrefix");
  const filenamePattern = document.querySelector<HTMLSelectElement>("#filenamePattern");
  const toggleDebug = document.querySelector<HTMLButtonElement>("#toggleDebug");
  const copyLog = document.querySelector<HTMLButtonElement>("#copyLog");
  const themeToggle = document.querySelector<HTMLButtonElement>("#themeToggle");
  const languageTrigger = document.querySelector<HTMLButtonElement>("#languageTrigger");

  filenamePrefix?.addEventListener("change", () => {
    void updateSettings({ filenamePrefix: filenamePrefix.value });
  });

  filenamePattern?.addEventListener("change", () => {
    void updateSettings({ filenamePattern: filenamePattern.value as FilenamePattern });
  });

  for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>("[data-scale]"))) {
    button.addEventListener("click", () => {
      void updateSettings({ pngScale: Number(button.dataset.scale) as PngScale });
    });
  }

  themeToggle?.addEventListener("click", () => {
    void updateSettings({ theme: settings.theme === "dark" ? "light" : "dark" });
  });

  languageTrigger?.addEventListener("click", (event) => {
    event.stopPropagation();
    isLanguageMenuOpen = !isLanguageMenuOpen;
    render();
  });

  for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>("[data-language]"))) {
    button.addEventListener("click", () => {
      const language = button.dataset.language as Language;
      isLanguageMenuOpen = false;
      void updateSettings({ language });
    });
  }

  toggleDebug?.addEventListener("click", async () => {
    const nextVisible = !settings.debugPanelVisible;
    settings = await saveExportSettings({ debugPanelVisible: nextVisible });
    await sendMessageToCurrentTab("setDebugPanelVisible", { visible: nextVisible });
    popupStatus = await getCurrentTabStatus();
    statusMessage = getPrimaryStatusMessage();
    render();
  });

  copyLog?.addEventListener("click", async () => {
    const response = await sendMessageToCurrentTab("copyDebugLog");
    statusMessage = response?.ok ? t("messageDebugCopied") : response?.error || t("messageDebugCopyFailed");
    render();
  });
}

async function updateSettings(next: Partial<ExportSettings>) {
  settings = await saveExportSettings(next);
  if (next.language) {
    statusMessage = getPrimaryStatusMessage();
  }
  render();
}

function handleDocumentPointerDown(event: PointerEvent) {
  if (!isLanguageMenuOpen) {
    return;
  }

  const target = event.target;
  if (target instanceof HTMLElement && target.closest(".xui-language")) {
    return;
  }

  isLanguageMenuOpen = false;
  render();
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && isLanguageMenuOpen) {
    isLanguageMenuOpen = false;
    render();
  }
}

async function getCurrentTabStatus(): Promise<PopupStatus> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.startsWith("https://www.figma.com/")) {
    return { state: "not_figma", content: null };
  }

  const response = await sendMessageToCurrentTab("getContentStatus");
  if (response?.ok) {
    return {
      state: "ready",
      content: response.payload as ContentStatus
    };
  }

  return {
    state: "needs_reload",
    content: null,
    error: response?.error
  };
}

async function sendMessageToCurrentTab(type: string, payload?: unknown): Promise<{ ok: boolean; payload?: unknown; error?: string } | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.startsWith("https://www.figma.com/")) {
    return null;
  }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type, payload });
    return response ?? null;
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Content script is not ready."
    };
  }
}

function filenamePatternOption(value: FilenamePattern, label: string) {
  return `<option value="${value}" ${settings.filenamePattern === value ? "selected" : ""}>${escapeHtml(label)}</option>`;
}

function scaleButton(scale: PngScale) {
  return `<button class="xui-segment" type="button" data-scale="${scale}" aria-pressed="${
    settings.pngScale === scale
  }">${scale}x</button>`;
}

function renderDebugTools() {
  const status = popupStatus.content;
  return `
    <section class="xui-section">
      <div class="xui-section__head">
        <h2 class="xui-section__title">${escapeHtml(t("sectionDebugTools"))}</h2>
        <span class="xui-badge">${escapeHtml(t("badgeDebugBuild"))}</span>
      </div>
      <div class="xui-section__body">
        <div class="xui-settings-list">
          <button id="toggleDebug" class="xui-setting-row xui-setting-row--button" type="button">
            <span class="xui-setting-row__main"><strong>${settings.debugPanelVisible ? escapeHtml(t("debugHideOverlay")) : escapeHtml(t("debugShowOverlay"))}</strong><span>${
              status ? escapeHtml(t("debugLogLines", { count: status.logLines })) : escapeHtml(t("debugFigmaRequired"))
            }</span></span>
            <span class="xui-badge">${settings.debugPanelVisible ? escapeHtml(t("badgeOn")) : escapeHtml(t("badgeOff"))}</span>
          </button>
          <button id="copyLog" class="xui-setting-row xui-setting-row--button" type="button" ${status ? "" : "disabled"}>
            <span class="xui-setting-row__main"><strong>${escapeHtml(t("debugCopyLog"))}</strong><span>${escapeHtml(t("debugCopyHelp"))}</span></span>
            <span class="xui-badge">${escapeHtml(t("badgeCopy"))}</span>
          </button>
        </div>
      </div>
    </section>
  `;
}

function trimTitle(title: string) {
  return title.trim() ? title.trim().slice(0, 72) : t("statusFileDetected");
}

function getPrimaryStatusMessage() {
  if (popupStatus.state === "ready") {
    return t("statusReady");
  }

  if (popupStatus.state === "needs_reload") {
    return t("statusReloadFigma");
  }

  return t("statusOpenFigma");
}

function getSecondaryStatusMessage() {
  if (popupStatus.state === "ready" && popupStatus.content) {
    return trimTitle(popupStatus.content.title);
  }

  if (popupStatus.state === "needs_reload") {
    return t("statusDisconnectedHint");
  }

  return t("statusMenuHint");
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function escapeAttribute(value: string) {
  return escapeHtml(value).replaceAll("'", "&#39;");
}

async function getExportSettings() {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  return normalizeSettings(result[SETTINGS_KEY]);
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
  const theme = settings.theme === "dark" || settings.theme === "light" ? settings.theme : DEFAULT_EXPORT_SETTINGS.theme;
  const language = isLanguage(settings.language) ? settings.language : DEFAULT_EXPORT_SETTINGS.language;

  return {
    filenamePrefix,
    filenamePattern,
    pngScale,
    debugPanelVisible,
    theme,
    language
  };
}

function renderLanguagePopover() {
  return `
    <div class="xui-language__popover" role="listbox" aria-label="${escapeAttribute(t("languageLabel"))}">
      ${supportedLanguages
        .map((language) => {
          const selected = language === settings.language;
          return `
            <button class="xui-language__option" type="button" data-language="${language}" aria-selected="${selected ? "true" : "false"}">
              <span>${getLanguageFlag(language)}</span>
              <span class="xui-language__label">${escapeHtml(languageLabels[language])}</span>
              <span>${selected ? "✓" : ""}</span>
            </button>
          `;
        })
        .join("")}
    </div>
  `;
}

function getLanguageCode(language: Language) {
  return language === "pt_BR" ? "PT-BR" : language.toUpperCase();
}

function getLanguageFlag(language: Language) {
  const flags: Record<Language, string> = {
    en: "🇺🇸",
    es: "🇪🇸",
    de: "🇩🇪",
    fr: "🇫🇷",
    pt_BR: "🇧🇷",
    ru: "🇷🇺",
    pl: "🇵🇱",
    ja: "🇯🇵",
    ko: "🇰🇷",
    it: "🇮🇹",
    sl: "🇸🇮"
  };

  return flags[language];
}

function isLanguage(value: unknown): value is Language {
  return supportedLanguages.includes(value as Language);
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

function installStyles() {
  const style = document.createElement("style");
  style.textContent = `
    @font-face {
      font-family: "Noto Sans";
      font-style: normal;
      font-weight: 400 700;
      font-display: swap;
      src: url("fonts/noto-sans/noto-sans-latin.woff2") format("woff2");
      unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
    }

    @font-face {
      font-family: "Noto Sans";
      font-style: normal;
      font-weight: 400 700;
      font-display: swap;
      src: url("fonts/noto-sans/noto-sans-latin-ext.woff2") format("woff2");
      unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
    }

    @font-face {
      font-family: "Noto Sans";
      font-style: normal;
      font-weight: 400 700;
      font-display: swap;
      src: url("fonts/noto-sans/noto-sans-cyrillic.woff2") format("woff2");
      unicode-range: U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116;
    }

    @font-face {
      font-family: "Noto Sans";
      font-style: normal;
      font-weight: 400 700;
      font-display: swap;
      src: url("fonts/noto-sans/noto-sans-cyrillic-ext.woff2") format("woff2");
      unicode-range: U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F;
    }

    :root {
      color-scheme: light;
      --xui-font: "Noto Sans", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --xui-bg: oklch(0.975 0.004 250);
      --xui-bg-quiet: oklch(0.955 0.006 250);
      --xui-surface: oklch(1 0 0);
      --xui-surface-raised: oklch(0.992 0.003 250);
      --xui-ink: oklch(0.225 0.018 255);
      --xui-ink-soft: oklch(0.43 0.026 255);
      --xui-muted: oklch(0.55 0.028 255);
      --xui-line: oklch(0.9 0.012 250);
      --xui-line-strong: oklch(0.82 0.018 250);
      --xui-accent: oklch(0.5 0.16 252);
      --xui-accent-ink: oklch(0.23 0.12 252);
      --xui-accent-soft: oklch(0.95 0.04 252);
      --xui-accent-line: oklch(0.78 0.09 252);
      --xui-good: oklch(0.62 0.16 153);
      --xui-radius-2: 9px;
      --xui-radius-3: 12px;
      --xui-radius-4: 16px;
      --xui-space-2: 8px;
      --xui-space-3: 12px;
      --xui-shadow-popover: 0 10px 28px oklch(0.23 0.025 255 / 0.12);
      --xui-speed-fast: 90ms;
      --xui-speed-base: 150ms;
      --xui-ease: cubic-bezier(0.22, 1, 0.36, 1);
    }

    [data-xui-theme="dark"] {
      color-scheme: dark;
      --xui-bg: oklch(0.17 0.018 255);
      --xui-bg-quiet: oklch(0.205 0.02 255);
      --xui-surface: oklch(0.235 0.022 255);
      --xui-surface-raised: oklch(0.265 0.024 255);
      --xui-ink: oklch(0.94 0.006 255);
      --xui-ink-soft: oklch(0.78 0.014 255);
      --xui-muted: oklch(0.66 0.018 255);
      --xui-line: oklch(0.34 0.024 255);
      --xui-line-strong: oklch(0.42 0.03 255);
      --xui-accent-soft: color-mix(in oklch, var(--xui-accent) 18%, var(--xui-surface));
      --xui-shadow-popover: 0 12px 32px oklch(0 0 0 / 0.36);
    }

    * {
      box-sizing: border-box;
    }

    body {
      width: 348px;
      margin: 0;
      background: var(--xui-bg);
      color: var(--xui-ink);
      font: 13px/1.38 var(--xui-font);
      text-rendering: geometricPrecision;
    }

    button,
    input,
    select {
      font: inherit;
    }

    .xui-popup {
      overflow: hidden;
      background: var(--xui-surface);
      color: var(--xui-ink);
    }

    .xui-popup__body {
      display: grid;
      gap: var(--xui-space-2);
      padding: var(--xui-space-3);
    }

    .xui-topbar {
      display: flex;
      min-height: 50px;
      align-items: center;
      justify-content: space-between;
      gap: var(--xui-space-2);
      padding: 0 var(--xui-space-3);
      border-bottom: 1px solid var(--xui-line);
      background: var(--xui-surface-raised);
    }

    .xui-brand,
    .xui-header-actions {
      display: inline-flex;
      align-items: center;
      gap: var(--xui-space-2);
    }

    .xui-brand {
      min-width: 0;
      font-weight: 720;
    }

    .xui-brand__name {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xui-app-icon {
      display: grid;
      width: 26px;
      height: 26px;
      flex: 0 0 auto;
      overflow: hidden;
      place-items: center;
      border: 1px solid var(--xui-line);
      border-radius: var(--xui-radius-2);
      background: var(--xui-surface);
    }

    .xui-app-icon img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .xui-language {
      position: relative;
      display: inline-block;
    }

    .xui-language__trigger {
      display: inline-flex;
      min-width: 82px;
      min-height: 30px;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      border: 1px solid var(--xui-line);
      border-radius: var(--xui-radius-2);
      background: var(--xui-surface);
      color: var(--xui-ink);
      cursor: pointer;
      font: inherit;
      font-size: 11px;
      font-weight: 720;
      padding: 0 8px;
    }

    .xui-language__main {
      display: inline-flex;
      min-width: 0;
      align-items: center;
      gap: 6px;
    }

    .xui-language__flag {
      display: inline-flex;
      width: 18px;
      justify-content: center;
      font-size: 15px;
      line-height: 1;
    }

    .xui-language__code {
      max-width: 42px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xui-language__caret {
      color: var(--xui-muted);
      font-size: 10px;
    }

    .xui-language__popover {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 40;
      display: grid;
      width: 194px;
      max-height: 260px;
      overflow: auto;
      padding: 4px;
      border: 1px solid var(--xui-line-strong);
      border-radius: var(--xui-radius-3);
      background: var(--xui-surface);
      box-shadow: var(--xui-shadow-popover);
    }

    .xui-language__option {
      display: grid;
      grid-template-columns: 20px minmax(0, 1fr) 14px;
      gap: 7px;
      align-items: center;
      min-height: 30px;
      border: 0;
      border-radius: var(--xui-radius-2);
      background: transparent;
      color: var(--xui-ink);
      cursor: pointer;
      font: inherit;
      font-size: 12px;
      padding: 0 7px;
      text-align: left;
    }

    .xui-language__option:hover,
    .xui-language__option[aria-selected="true"] {
      background: var(--xui-bg-quiet);
    }

    .xui-language__label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xui-status {
      display: grid;
      grid-template-columns: 8px minmax(0, 1fr) auto;
      gap: var(--xui-space-2);
      align-items: center;
      min-height: 50px;
      padding: 9px;
      border: 1px solid var(--xui-line);
      border-radius: var(--xui-radius-3);
      background: var(--xui-surface);
    }

    .xui-status__dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: var(--xui-good);
      box-shadow: 0 0 0 4px color-mix(in oklch, var(--xui-good) 14%, transparent);
    }

    .xui-status__dot--idle {
      background: var(--xui-muted);
      box-shadow: none;
    }

    .xui-status strong {
      display: block;
      overflow: hidden;
      font-size: 12px;
      font-weight: 700;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xui-status span,
    .xui-meta {
      color: var(--xui-muted);
      font-size: 11px;
    }

    .xui-section {
      overflow: hidden;
      border: 1px solid var(--xui-line);
      border-radius: var(--xui-radius-3);
      background: var(--xui-surface);
    }

    .xui-section__head {
      display: flex;
      min-height: 34px;
      align-items: center;
      justify-content: space-between;
      gap: var(--xui-space-2);
      padding: 0 var(--xui-space-3);
      border-bottom: 1px solid var(--xui-line);
    }

    .xui-section__title {
      margin: 0;
      font-size: 12px;
      font-weight: 720;
    }

    .xui-section__body {
      display: grid;
      gap: var(--xui-space-2);
      padding: var(--xui-space-3);
    }

    .xui-field {
      display: grid;
      gap: 5px;
    }

    .xui-field > span {
      color: var(--xui-ink-soft);
      font-size: 11px;
      font-weight: 680;
    }

    .xui-input,
    .xui-select {
      width: 100%;
      min-height: 31px;
      border: 1px solid var(--xui-line);
      border-radius: var(--xui-radius-2);
      background: var(--xui-surface);
      color: var(--xui-ink);
      outline: none;
      padding: 0 9px;
    }

    .xui-input:focus,
    .xui-select:focus,
    .xui-button:focus-visible,
    .xui-icon-button:focus-visible,
    .xui-segment:focus-visible {
      border-color: var(--xui-accent);
      box-shadow: 0 0 0 3px color-mix(in oklch, var(--xui-accent) 18%, transparent);
      outline: none;
    }

    .xui-segmented {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
      gap: 2px;
      padding: 2px;
      border: 1px solid var(--xui-line);
      border-radius: var(--xui-radius-3);
      background: var(--xui-bg-quiet);
    }

    .xui-segment {
      min-height: 28px;
      border: 0;
      border-radius: calc(var(--xui-radius-3) - 3px);
      background: transparent;
      color: var(--xui-muted);
      cursor: pointer;
      font-weight: 650;
    }

    .xui-segment[aria-pressed="true"] {
      background: var(--xui-surface);
      color: var(--xui-ink);
      box-shadow: 0 1px 2px oklch(0.22 0.02 255 / 0.08);
    }

    .xui-button,
    .xui-icon-button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: var(--xui-radius-2);
      cursor: pointer;
    }

    .xui-button {
      min-height: 30px;
      gap: 6px;
      padding: 0 10px;
      border: 1px solid var(--xui-line-strong);
      background: var(--xui-surface);
      color: var(--xui-ink);
      font-weight: 650;
    }

    .xui-button--primary {
      border-color: var(--xui-accent);
      background: var(--xui-accent);
      color: white;
    }

    .xui-icon-button {
      display: inline-grid;
      width: 28px;
      height: 28px;
      place-items: center;
      border: 1px solid transparent;
      background: transparent;
      color: var(--xui-muted);
    }

    .xui-icon-button:hover,
    .xui-button:hover {
      border-color: var(--xui-accent-line);
      background: var(--xui-accent-soft);
      color: var(--xui-ink);
    }

    .xui-theme-toggle {
      isolation: isolate;
      position: relative;
    }

    .xui-theme-toggle::before {
      content: "";
      position: absolute;
      inset: 6px;
      z-index: 0;
      border-radius: 999px;
      background: var(--xui-accent-soft);
      opacity: 0;
      pointer-events: none;
      transition: opacity var(--xui-speed-fast) var(--xui-ease);
    }

    .xui-theme-toggle:hover::before {
      opacity: 1;
    }

    .xui-theme-toggle span {
      position: relative;
      z-index: 1;
    }

    .xui-badge {
      display: inline-flex;
      min-height: 20px;
      align-items: center;
      gap: 4px;
      padding: 0 7px;
      border: 1px solid var(--xui-line);
      border-radius: 999px;
      background: var(--xui-surface);
      color: var(--xui-ink-soft);
      font-size: 11px;
      font-weight: 680;
    }

    .xui-badge--accent {
      border-color: var(--xui-accent-line);
      background: var(--xui-accent-soft);
      color: var(--xui-accent-ink);
    }

    .xui-callout {
      display: grid;
      gap: 4px;
      padding: 9px;
      border: 1px solid var(--xui-line);
      border-radius: var(--xui-radius-3);
      background: var(--xui-bg-quiet);
    }

    .xui-callout strong {
      font-size: 12px;
    }

    .xui-callout p {
      margin: 0;
      color: var(--xui-muted);
      font-size: 11px;
    }

    .xui-settings-list {
      display: grid;
      border: 1px solid var(--xui-line);
      border-radius: var(--xui-radius-3);
      background: var(--xui-surface);
    }

    .xui-setting-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: var(--xui-space-2);
      align-items: center;
      min-height: 44px;
      padding: 8px 10px;
      border: 0;
      background: transparent;
      color: var(--xui-ink);
      text-align: left;
    }

    .xui-setting-row + .xui-setting-row {
      border-top: 1px solid var(--xui-line);
    }

    .xui-setting-row--button {
      cursor: pointer;
    }

    .xui-setting-row--button:hover {
      background: var(--xui-bg-quiet);
    }

    .xui-setting-row:disabled {
      cursor: not-allowed;
      opacity: 0.52;
    }

    .xui-setting-row__main {
      min-width: 0;
    }

    .xui-setting-row__main strong {
      display: block;
      overflow: hidden;
      color: var(--xui-ink);
      font-size: 12px;
      font-weight: 760;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xui-setting-row__main span {
      display: block;
      overflow: hidden;
      color: var(--xui-muted);
      font-size: 11px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `;
  document.head.appendChild(style);
}
