chrome.action.onClicked.addListener(async (tab) => {
  if (!Number.isInteger(tab.id)) return;
  const url = new URL(chrome.runtime.getURL("desk.html"));
  url.searchParams.set("tab", String(tab.id));
  await chrome.tabs.create({
    url: url.href,
    windowId: tab.windowId,
    index: tab.index + 1,
  });
});
