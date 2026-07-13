const FIGMA_URL_PREFIX = "https://www.figma.com/";
const ACTIVE_TITLE = "Figma Export Saver is active on this tab";
const DEFAULT_TITLE = "Figma Export Saver";
const ACTIVE_DOT_COLOR = "#16a34a";
const ICON_PATHS = {
  16: "icons/icon-16.png",
  32: "icons/icon-32.png",
  48: "icons/icon-48.png",
  128: "icons/icon-128.png"
} as const;

type IconImageDataSet = { [size: number]: ImageData };

let activeIconCache: IconImageDataSet | null = null;

async function updateBadgeForTab(tabId: number, url?: string) {
  const isFigmaTab = typeof url === "string" && url.startsWith(FIGMA_URL_PREFIX);

  await chrome.action.setBadgeText({ tabId, text: "" });

  await chrome.action.setTitle({
    tabId,
    title: isFigmaTab ? ACTIVE_TITLE : DEFAULT_TITLE
  });

  await chrome.action.setIcon({
    tabId,
    ...(isFigmaTab ? { imageData: await getActiveIconSet() } : { path: ICON_PATHS })
  });
}

async function refreshActiveTabBadge(windowId?: number) {
  const [tab] = await chrome.tabs.query({
    active: true,
    ...(typeof windowId === "number" ? { windowId } : { currentWindow: true })
  });

  if (!tab?.id) {
    return;
  }

  await updateBadgeForTab(tab.id, tab.url);
}

chrome.runtime.onInstalled.addListener(() => {
  void refreshActiveTabBadge();
});

chrome.runtime.onStartup.addListener(() => {
  void refreshActiveTabBadge();
});

chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
  void (async () => {
    const tab = await chrome.tabs.get(tabId);
    await updateBadgeForTab(tabId, tab.url);
    await refreshActiveTabBadge(windowId);
  })();
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!changeInfo.url && changeInfo.status !== "complete") {
    return;
  }

  void updateBadgeForTab(tabId, changeInfo.url ?? tab.url);
});

async function getActiveIconSet() {
  if (activeIconCache) {
    return activeIconCache;
  }

  const entries = await Promise.all(
    Object.entries(ICON_PATHS).map(async ([sizeKey, path]) => {
      const size = Number(sizeKey) as keyof typeof ICON_PATHS;
      return [size, await createActiveIcon(path, Number(sizeKey))] as const;
    })
  );

  activeIconCache = Object.fromEntries(entries) as IconImageDataSet;
  return activeIconCache;
}

async function createActiveIcon(path: string, size: number) {
  const response = await fetch(chrome.runtime.getURL(path));
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(size, size);
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error(`Could not create canvas context for icon ${size}.`);
  }

  context.clearRect(0, 0, size, size);
  context.drawImage(bitmap, 0, 0, size, size);
  bitmap.close();

  const radius = Math.max(2, Math.round(size * 0.16));
  const inset = Math.max(2, Math.round(size * 0.12));
  const centerX = size - inset - radius;
  const centerY = size - inset - radius;

  context.fillStyle = "rgba(255, 255, 255, 0.96)";
  context.beginPath();
  context.arc(centerX, centerY, radius + Math.max(1, Math.round(size * 0.05)), 0, Math.PI * 2);
  context.fill();

  context.fillStyle = ACTIVE_DOT_COLOR;
  context.beginPath();
  context.arc(centerX, centerY, radius, 0, Math.PI * 2);
  context.fill();

  return context.getImageData(0, 0, size, size);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== "downloadFile") {
    return false;
  }

  void (async () => {
    try {
      await chrome.downloads.download({
        url: message.payload.url,
        filename: message.payload.filename,
        conflictAction: "uniquify",
        saveAs: false
      });

      sendResponse({ ok: true });
    } catch (error) {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : "Download failed."
      });
    }
  })();

  return true;
});
