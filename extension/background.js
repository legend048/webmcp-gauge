import { openSidePanel, openWorkspace } from "./workspace.js";

chrome.action.onClicked.addListener(async (tab) => {
  if (!Number.isInteger(tab.id)) return;
  try {
    await openSidePanel(tab.id);
  } catch (error) {
    console.warn("Chrome could not open the side panel.", error.message);
    await openWorkspace(tab.id);
  }
});
