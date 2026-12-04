# WebMCP Gauge store submission

- **Category** Developer Tools
- **Language** English
- **Distribution** Free, public

## Summary

Inspect WebMCP tools on the current page, run repeatable tests, and compare tool schemas against a saved baseline.

## Description

WebMCP Gauge gives developers a local workspace to check the tools their website exposes to Chrome. Click the extension to open Chrome’s side panel beside that page and inspect its tool catalog, descriptions, annotations and JSON schemas. Select Open in tab for a full-size workspace.

Run a tool with a JSON input and inspect its response and execution time. Save the input as a named test, optionally add a JSON Pointer and expected value, and rerun it after a change. Gauge reports a missing path or the actual value when a response check fails.

Capture a baseline for a page and refresh the catalog after a deployment to see added tools, removed tools and individual definition changes. Saved tests are scoped to the site’s origin. Baselines are scoped to the origin and path.

Native tool execution requires Chrome 155 or later with WebMCP available. Enable WebMCP for testing in chrome://flags/#enable-webmcp-testing and relaunch Chrome if needed. With native WebMCP off, Gauge can inspect annotated forms in the top-level document.

Gauge works locally. Tool calls go to the selected website through its browser-provided WebMCP API. No Gauge account or API key is required.

## Single purpose and permission justifications

Single purpose: manually test and inspect the WebMCP tools exposed by the selected webpage.

- `sidePanel` displays the inspector beside the tab that the user selected.
- `activeTab` gives temporary access to the tab where the user opened the extension.
- `scripting` reads WebMCP definitions or declarative form metadata from that document and invokes the specific tool the user selects.
- `storage` persists explicitly saved test inputs, assertions and catalog baselines on the device.

The extension packages its own scripts, schema validator and fonts. It has no host permission patterns. See the project privacy policy for website invocations and local retention.

## Reviewer test instructions

Use Chrome 155 or newer. Enable WebMCP for testing in chrome://flags/#enable-webmcp-testing and relaunch. Open [Fieldwork](https://fieldwork-webmcp-shop.vercel.app/) and click the Gauge toolbar icon. The inspector opens in the side panel. Verify that Open in tab opens the same catalog in a full tab and Open in side panel returns to the inspected page. Select `get_product` and run `{"productId":"arc-lamp"}`. The response includes product data. Save a test with pointer `/ok` and expected value `true`, then open Saved tests and run it. In Schema changes, select Save baseline and refresh to see the matching snapshot. No login or purchase is required.

The repository also includes an offline Station Archive test page, run with `npm run demo`.

## Submission files

- Upload the versioned ZIP from `release`.
- Use `store/side-panel.png` for the sidebar screenshot and `store/inspector.png` for the full workspace. Both are 1280 × 800.
- Use `extension/icons/gauge-128.png` as the store icon and `store/promo-440x280.png` as the small promotional tile.
- Privacy policy URL: https://gist.github.com/legend048/2777f5e6592dc6305f963f69f59e2962
