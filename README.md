# WebMCP Gauge

Gauge is a Chrome extension for developers who maintain WebMCP-enabled pages. Click its toolbar icon to inspect the current document in Chrome’s side panel. Select **Open in tab** for the full-size workspace. Run a tool, save a repeatable response check and compare definitions after the next release.

![Gauge showing the Fieldwork tool catalog beside the shop](store/side-panel.png)

## Install locally

1. Use Chrome 155 or newer. Enable **WebMCP for testing** at `chrome://flags/#enable-webmcp-testing` and relaunch Chrome if native discovery is unavailable.
2. Extract the release ZIP to a folder, or use the repository’s ready-to-load `extension` folder.
3. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the extracted folder or the repository’s `extension` directory. If Gauge is already loaded from the updated folder, click **Reload** on its card.
4. Open the website you want to inspect and click **WebMCP Gauge** in the Chrome Extensions menu. The panel opens beside that website. Use **Open in tab** and **Open in side panel** to switch layouts. Both views use the same saved tests and baselines. The default keyboard shortcut is **Alt+Shift+U** when available.

## Try a complete test

Run `npm run demo` and open the printed loopback URL. The Station Archive demo registers native WebMCP tools and includes a declarative form. It uses fixed sample records.

1. Open Gauge on the demo. Select `get_reading`, keep the sample station `NTH-01` and click **Run tool**. The response contains `"temperatureC": 18.4`.
2. Select **Save test**, name the check and enable **Check an expected result**. Set the JSON Pointer to `/temperatureC` and the expected JSON value to `18.4`. Rerun it under **Saved tests**. The verdict includes the actual value when an assertion fails.
3. In **Schema changes**, save a baseline. Return to the demo and enable its optional station status tool. Refresh Gauge to see the added definition. Expand a changed entry to see the before and after values by field.

## What Gauge inspects

Gauge lists native tools registered by the current top-level document through `document.modelContext.getTools()`. It validates JSON inputs, invokes the browser-returned tool and validates the result when an output schema is provided. This release targets Chrome’s object-argument API. Other frames, standalone MCP servers and site-specific JavaScript polyfills are outside its inspection scope.

When native discovery is unavailable, Gauge lists top-level HTML forms carrying `toolname` and their declared field names. This view can help diagnose page markup before enabling the Chrome testing flag.

Saved tests belong to the exact website origin. Catalog baselines belong to an origin and path. Refresh the catalog after changing a site or its tool registrations. Gauge runs tools only when you select **Run tool** or **Run test**. The website handles each call in your current browser session and can change its own state. Raw invocation output stays in the open inspector. See the [privacy policy](PRIVACY.md).

## Verify the source build

```sh
npm ci
npm test
npx playwright install chromium
npm run test:browser
npm run build
```

The browser tests open Chrome’s native side panel through the toolbar, run a tool in the panel, open the full workspace, exercise native discovery and execution, check response assertions and saved baselines, and launch a second browser with WebMCP disabled for the markup fallback. Build output is in `dist/` and `release/`.

## Existing tools reviewed

- Google Chrome Labs’ inspector provides discovery, schema inspection and manual or Gemini-assisted execution. [Model Context Tool Inspector](https://chromewebstore.google.com/detail/webmcp-model-context-tool/gbpdfapgefenggkahomfgkhfehlcenpd)
- WebMCP DevTools includes schema snapshots, diffs, execution history and cross-tab tooling. [WebMCP DevTools](https://chromewebstore.google.com/detail/webmcp-devtools/cgfogfkcfjdgpekdndcihajfjkaekjcl)
- WebMCP Lens includes saved functional tests and logging. [WebMCP Lens](https://chromewebstore.google.com/detail/webmcp-lens/eiedpomemkldlallfjelkpaadmgfhohf)

Gauge combines per-field response assertions and path-specific schema comparisons in a manual testing workflow. The toolbar grants temporary access to the selected tab. Fonts, validation code and the interface are bundled locally.

[Chrome WebMCP API updates](https://developer.chrome.com/docs/ai/webmcp/updates) · [Chrome Web Store submission guide](https://developer.chrome.com/docs/webstore/publish)
