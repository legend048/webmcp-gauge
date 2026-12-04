import test from "node:test";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { attachPanel } from "./panel.mjs";
import { startDemo } from "../demo/server.mjs";

const shots = fileURLToPath(new URL("../test-results/", import.meta.url));

async function setup(t, native) {
  const extension = fileURLToPath(
    new URL(native ? "../dist" : "../extension", import.meta.url),
  );
  const { server, url } = await startDemo();
  t.after(() => server.close());
  const browser = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [
      "--enable-unsafe-extension-debugging",
      "--disable-extensions-except=" + extension,
      native ? "--enable-features=WebMCP" : "--disable-features=WebMCP",
    ],
  });
  t.after(() => browser.close());
  const rootSession = await browser.browser().newBrowserCDPSession();
  const { id } = await rootSession.send("Extensions.loadUnpacked", {
    path: extension,
  });
  const target = await browser.newPage();
  await target.goto(url);
  const worker =
    browser.serviceWorkers().find((item) => new URL(item.url()).host === id) ??
    (await browser.waitForEvent("serviceworker", {
      predicate: (item) => new URL(item.url()).host === id,
      timeout: 10000,
    }));
  assert.equal(
    await worker.evaluate(() => chrome.action.onClicked.hasListeners()),
    true,
  );
  async function openInspector() {
    const { targetInfos } = await rootSession.send("Target.getTargets", {
      filter: [{ type: "tab" }],
    });
    const tab = targetInfos.find((item) => item.url === target.url());
    await rootSession.send("Extensions.triggerAction", {
      id,
      targetId: tab.targetId,
    });
    const panel = await attachPanel(rootSession, id);
    const status = native ? "Native WebMCP" : "Markup only";
    await panel.waitFor("innerWidth >= 320");
    await panel.waitFor(
      'document.getElementById("connection")?.textContent === ' +
        JSON.stringify(status),
    );
    assert.equal(
      await panel.evaluate(
        '(async () => (await chrome.runtime.getContexts({contextTypes: ["SIDE_PANEL"], documentUrls: [location.href]})).length)()',
      ),
      1,
    );
    assert.equal(
      await panel.evaluate(
        "document.documentElement.scrollWidth <= innerWidth",
      ),
      true,
    );
    assert.equal(
      await panel.evaluate('document.getElementById("targetName").textContent'),
      new URL(url).host + "/",
    );
    if (native) {
      await panel.evaluate(
        'Array.from(document.querySelectorAll(".tool-item")).find(b => b.textContent === "get_reading").click()',
      );
      await panel.evaluate(
        'Array.from(document.querySelectorAll(".actions button")).find(b => b.textContent === "Run tool").click()',
      );
      await panel.waitFor(
        'document.querySelector(".response .status")?.textContent.startsWith("Completed")',
      );
      assert.equal(
        await panel.evaluate(
          'JSON.parse(document.querySelector(".response pre").textContent).temperatureC',
        ),
        18.4,
      );
    }
    const opened = browser.waitForEvent("page", { timeout: 10000 });
    await panel.evaluate('document.getElementById("switchView").click()');
    const inspector = await opened;
    await inspector.waitForURL("chrome-extension://" + id + "/desk.html*");
    await inspector
      .locator("#connection")
      .filter({ hasText: native ? "Native WebMCP" : "Markup only" })
      .waitFor({ timeout: 8000 });
    return inspector;
  }
  return { browser, target, openInspector, url };
}
test(
  "toolbar discovery, input validation, assertions, catalog changes and persistence",
  { timeout: 65000 },
  async (t) => {
    const { target, openInspector } = await setup(t, true);
    await target.getByText("Native tools registered.").waitFor();
    const desk = await openInspector();
    const errors = [];
    desk.on("pageerror", (e) => errors.push(e.message));
    await desk
      .getByRole("button", { name: "get_reading", exact: true })
      .click();
    const response = desk.locator(".response");
    await desk.locator("#input").fill('{"station":22}');
    await desk.getByRole("button", { name: "Run tool", exact: true }).click();
    await response.locator(".status").filter({ hasText: "Error" }).waitFor();
    assert.match(await response.innerText(), /type|string/);
    await desk.locator("#input").fill('{\n  "station": "NTH-01"\n}');
    await desk.getByRole("button", { name: "Run tool", exact: true }).click();
    await response
      .locator(".status")
      .filter({ hasText: /Completed|Error/ })
      .waitFor();
    assert.match(await response.innerText(), /Completed/);
    assert.equal(
      JSON.parse(await response.locator("pre").innerText()).temperatureC,
      18.4,
    );
    await mkdir(shots, { recursive: true });
    await desk.screenshot({ path: shots + "inspector.png" });
    await desk.getByRole("button", { name: "Definition", exact: true }).click();
    assert.match(await desk.locator("#detail pre").innerText(), /inputSchema/);
    await desk.getByRole("button", { name: "Test console" }).click();
    async function save(name, expected) {
      await desk
        .getByRole("button", { name: "Save test", exact: true })
        .click();
      await desk.getByLabel("Test name").fill(name);
      await desk.getByLabel("Check an expected result").check();
      await desk.getByLabel("JSON Pointer").fill("/temperatureC");
      await desk.getByLabel("Expected JSON value").fill(expected);
      await desk
        .getByRole("dialog")
        .getByRole("button", { name: "Save test" })
        .click();
      await desk.getByRole("dialog").waitFor({ state: "hidden" });
    }
    await save("North Pier temperature", "18.4");
    await save("Wrong temperature", "99");
    await desk.getByRole("button", { name: /Saved tests/ }).click();
    const rows = desk.locator(".case");
    await rows.first().getByRole("button", { name: "Run test" }).click();
    await rows.first().locator(".pass").waitFor();
    await rows.last().getByRole("button", { name: "Run test" }).click();
    await rows.last().locator(".fail").waitFor();
    assert.match(await rows.last().innerText(), /Received 18.4/);
    await rows.last().getByRole("button", { name: "Edit" }).click();
    await desk.getByLabel("Expected JSON value").fill("18.4");
    await desk
      .getByRole("dialog")
      .getByRole("button", { name: "Save test" })
      .click();
    await rows.last().getByRole("button", { name: "Run test" }).click();
    await rows.last().locator(".pass").waitFor();
    await rows.last().getByRole("button", { name: "Delete" }).click();
    await desk.locator(".case").nth(1).waitFor({ state: "detached" });
    await desk.getByRole("button", { name: "Schema changes" }).click();
    await desk.getByRole("button", { name: "Save baseline" }).click();
    await desk.getByText("No changes detected").waitFor();
    await target
      .getByRole("button", { name: "Enable station status tool" })
      .click();
    await target.getByText("Disable station status tool").waitFor();
    await desk.getByRole("button", { name: "Refresh catalog" }).click();
    await desk
      .locator(".change")
      .filter({ hasText: "station_status" })
      .waitFor();
    assert.match(await desk.locator(".change").innerText(), /Added/);
    await desk.reload();
    await desk.getByRole("button", { name: "Schema changes" }).click();
    await desk
      .locator(".change")
      .filter({ hasText: "station_status" })
      .waitFor();
    await desk.getByRole("button", { name: /Saved tests/ }).click();
    assert.equal(await rows.count(), 1);
    await target.reload();
    await desk.getByText("No page connected").waitFor();
    await desk.getByRole("button", { name: "Refresh catalog" }).click();
    await desk
      .locator("#connection")
      .filter({ hasText: "Native WebMCP" })
      .waitFor();
    assert.deepEqual(errors, []);
  },
);
test(
  "native API off shows declarative markup and disables execution",
  { timeout: 25000 },
  async (t) => {
    const { openInspector } = await setup(t, false);
    const desk = await openInspector();
    await desk
      .getByRole("button", { name: "find_station", exact: true })
      .click();
    await desk.getByText("Declared form fields").waitFor();
    assert.match(await desk.locator("#detail pre").innerText(), /station/);
    assert.equal(
      await desk.getByRole("button", { name: "Run tool" }).count(),
      0,
    );
  },
);
