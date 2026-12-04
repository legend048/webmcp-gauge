function workspacePath(tabId, panel = false) {
  const query = new URLSearchParams({ tab: String(tabId) });
  if (panel) query.set("view", "panel");
  return "desk.html?" + query;
}

export async function openSidePanel(tabId) {
  const configured = chrome.sidePanel.setOptions({
    tabId,
    path: workspacePath(tabId, true),
    enabled: true,
  });
  // Dispatch both requests during the originating click; awaiting drops user activation.
  await Promise.all([configured, chrome.sidePanel.open({ tabId })]);
}

export async function openWorkspace(tabId) {
  const tab = await chrome.tabs.get(tabId);
  await chrome.tabs.create({
    url: chrome.runtime.getURL(workspacePath(tabId)),
    windowId: tab.windowId,
    index: tab.index + 1,
    openerTabId: tabId,
  });
}
