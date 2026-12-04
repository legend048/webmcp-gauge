import { openSidePanel, openWorkspace } from "./workspace.js";
import { callPage } from "./bridge.js";
import {
  assertAt,
  compareCatalog,
  exampleFor,
  parseInput,
  pretty,
  storageKeys,
} from "./core.js";
import { validate } from "./validate.js";

const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const panel = query.get("view") === "panel";
const tabParam = query.get("tab");
const tabId = /^\d+$/.test(tabParam ?? "") ? Number(tabParam) : null;
let page = null,
  selected = "",
  view = "inspect",
  pane = "console",
  generation = 0;
let cases = [],
  baseline = null,
  busy = false,
  loading = false,
  dialogContext;
const drafts = new Map(),
  outputs = new Map(),
  verdicts = new Map();
const names = {
  inspect: "Tool inspector",
  tests: "Saved tests",
  changes: "Schema changes",
};

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(svg.namespaceURI, "use");
  use.setAttribute("href", "#i-" + name);
  svg.setAttribute("aria-hidden", "true");
  svg.append(use);
  return svg;
}
function button(text, action, cls = "button", symbol) {
  const node = el("button", undefined, cls);
  if (symbol) node.append(icon(symbol));
  node.append(document.createTextNode(text));
  node.addEventListener("click", () =>
    Promise.resolve()
      .then(action)
      .catch((error) => notice(error.message)),
  );
  return node;
}
function group(cls, ...children) {
  const box = el("div", undefined, cls);
  box.append(...children);
  return box;
}
function empty(title, detail) {
  return group("empty", el("h3", title), el("p", detail));
}
function code(value) {
  return el("pre", pretty(value), "code");
}
function notice(message = "") {
  $("notice").textContent = message;
  $("notice").hidden = !message;
}
const getTool = () => page?.tools.find((tool) => tool.name === selected);
const keys = () => storageKeys(page.page.origin, page.page.path);

async function scanPage(id) {
  let timer;
  try {
    return await Promise.race([
      callPage(id, { kind: "scan" }),
      new Promise((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                "The page did not return its tool catalog within 12 seconds. Let it finish loading, then refresh the catalog.",
              ),
            ),
          12_000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function refresh() {
  if (busy) return;
  const epoch = ++generation;
  loading = true;
  notice();
  render();
  try {
    if (tabId === null)
      throw new Error(
        "Open an HTTP or HTTPS page and click the Gauge toolbar icon.",
      );
    const data = await scanPage(tabId);
    const scope = storageKeys(data.page.origin, data.page.path);
    const stored = await chrome.storage.local.get([
      scope.tests,
      scope.baseline,
    ]);
    if (epoch !== generation) return;
    if (
      page?.documentId !== data.documentId ||
      page?.page.href !== data.page.href
    )
      resetDrafts();
    data.tools.sort((a, b) => a.name.localeCompare(b.name));
    page = data;
    cases = stored[scope.tests] ?? [];
    baseline = stored[scope.baseline] ?? null;
    if (!getTool()) selected = page.tools[0]?.name ?? "";
    if (!data.native)
      notice(
        "Native WebMCP discovery is unavailable. Enable “WebMCP for testing” at chrome://flags/#enable-webmcp-testing and relaunch Chrome. Visible form declarations can still be inspected.",
      );
  } catch (error) {
    if (epoch !== generation) return;
    page = null;
    resetDrafts();
    cases = [];
    baseline = null;
    notice(
      "Could not inspect this page. " +
        error.message +
        " If access is unavailable, click the Gauge toolbar icon on the target page.",
    );
  } finally {
    if (epoch === generation) {
      loading = false;
      render();
    }
  }
}
function resetDrafts() {
  selected = "";
  drafts.clear();
  outputs.clear();
  verdicts.clear();
}
function invalidate(message) {
  ++generation;
  loading = false;
  page = null;
  cases = [];
  baseline = null;
  resetDrafts();
  if ($("saveDialog").open) $("saveDialog").close();
  notice(message);
  render();
}
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === tabId && (change.status === "loading" || change.url))
    invalidate(
      "The target page navigated. Refresh the catalog to inspect its current tools.",
    );
});
chrome.tabs.onRemoved.addListener((id) => {
  if (id === tabId)
    invalidate("The target tab closed. Open Gauge from another page.");
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !page) return;
  const scope = keys();
  if (changes[scope.tests]) cases = changes[scope.tests].newValue ?? [];
  if (changes[scope.baseline])
    baseline = changes[scope.baseline].newValue ?? null;
  $("navCount").textContent = String(cases.length);
  if (view === "tests") renderTests();
  if (view === "changes") renderChanges();
});
function render() {
  for (const [id, label] of Object.entries(names)) {
    const node = document.querySelector('[data-view="' + id + '"]');
    if (view === id) node.setAttribute("aria-current", "page");
    else node.removeAttribute("aria-current");
    node.disabled = busy;
    $(id + "View").hidden = id !== view;
    if (view === id)
      $("title").textContent = $("crumbPage").textContent = label;
  }
  $("navCount").textContent = page ? String(cases.length) : "";
  $("targetName").textContent = page
    ? new URL(page.page.origin).host + page.page.path
    : loading
      ? "Connecting…"
      : "No page connected";
  $("targetName").title = page ? page.page.origin + page.page.path : "";
  $("connection").textContent = loading
    ? "Scanning…"
    : !page
      ? "Disconnected"
      : page.native
        ? "Native WebMCP"
        : "Markup only";
  $("connection").dataset.live = String(Boolean(page?.native && !loading));
  $("openPage").hidden = panel;
  $("openPage").disabled = !page;
  $("switchView").disabled = tabId === null || busy;
  $("refresh").disabled = busy || loading || tabId === null;
  if (view === "inspect") {
    renderCatalog();
    renderDetail();
  }
  if (view === "tests") renderTests();
  if (view === "changes") renderChanges();
}
function renderCatalog() {
  const tools = page?.tools ?? [],
    term = $("filter").value.trim().toLowerCase();
  const matches = tools.filter((tool) =>
    (tool.name + " " + tool.description).toLowerCase().includes(term),
  );
  $("toolCount").textContent = String(tools.length);
  $("toolList").replaceChildren(
    ...matches.map((tool) => {
      const node = button(
        tool.name,
        () => {
          selected = tool.name;
          render();
        },
        "tool-item",
        "box",
      );
      node.setAttribute("aria-pressed", String(tool.name === selected));
      if (tool.name === selected) {
        const arrow = icon("chevron");
        arrow.classList.add("arrow");
        node.append(arrow);
      }
      node.disabled = busy;
      return node;
    }),
  );
  if (!matches.length)
    $("toolList").append(
      empty(
        term ? "No matches" : "No tools",
        term
          ? "Try a different name or description."
          : "Tools from the target page appear here.",
      ),
    );
}
function renderDetail() {
  const host = $("detail"),
    tool = getTool();
  if (!tool) {
    host.replaceChildren(
      empty(
        loading ? "Reading the catalog…" : "No tool selected",
        page?.native
          ? "This document has no registered tools."
          : "Open Gauge on a WebMCP-enabled page to run a test.",
      ),
    );
    return;
  }
  const head = el("div", undefined, "detail-head");
  const type = tool.markupOnly
    ? "Form declaration"
    : tool.annotations?.readOnlyHint
      ? "Read-only hint"
      : "WebMCP tool";
  head.append(
    group(
      "row",
      el("span", "SELECTED TOOL", "overline"),
      el("span", type, "mini"),
    ),
    el("h2", tool.name),
    el("p", tool.description || tool.title || ""),
  );
  if (tool.markupOnly) {
    host.replaceChildren(
      head,
      group(
        "pane",
        el("h3", "Declared form fields"),
        code(tool.fields),
        el("p", "Enable native WebMCP to run this tool.", "muted"),
      ),
    );
    return;
  }
  const tabs = group(
    "tabs",
    ...[
      ["console", "Test console", "console"],
      ["definition", "Definition", "code"],
    ].map(([id, label, symbol]) => {
      const node = button(
        label,
        () => {
          pane = id;
          renderDetail();
        },
        "",
        symbol,
      );
      node.setAttribute("aria-pressed", String(pane === id));
      return node;
    }),
  );
  const area = el("div", undefined, "pane");
  if (pane === "definition")
    area.append(el("h3", "Tool definition"), code(tool));
  else {
    const editor = el("textarea", undefined, "editor");
    editor.id = "input";
    editor.rows = 3;
    editor.spellcheck = false;
    editor.value =
      drafts.get(tool.name) ?? pretty(exampleFor(tool.inputSchema) ?? {});
    editor.disabled = busy;
    editor.addEventListener("input", () => drafts.set(tool.name, editor.value));
    const caption = el("label", "JSON input");
    caption.htmlFor = "input";
    const format = button(
      "Format JSON",
      () => {
        try {
          editor.value = pretty(parseInput(editor.value));
          drafts.set(tool.name, editor.value);
          notice();
        } catch (error) {
          notice(error.message);
        }
      },
      "linkbutton",
    );
    const run = button(
      busy ? "Running…" : "Run tool",
      () => runTool(tool, editor.value),
      "button primary",
      "play",
    );
    const save = button(
      "Save test",
      () => openSave(tool, editor.value),
      "button",
      "book",
    );
    run.disabled = save.disabled = format.disabled = busy || loading;
    const result = outputs.get(tool.name);
    const response = group(
      "response",
      group(
        "row",
        el("h3", "Response"),
        el("span", result?.status ?? "Not run", "status"),
      ),
      el("pre", result?.text ?? "Run the tool to see its response."),
    );
    response.dataset.state = result?.state ?? "";
    response.setAttribute("role", "status");
    area.append(
      group("row", caption, format),
      editor,
      group("actions", save, run),
      response,
    );
  }
  host.replaceChildren(head, tabs, area);
}

async function runTool(tool, raw, test) {
  if (busy || loading || !page?.native) return;
  const target = page,
    epoch = generation;
  busy = true;
  notice();
  outputs.set(tool.name, {
    status: "Running…",
    text: "Waiting for the tool.",
    state: "",
  });
  render();
  let status,
    text,
    passed = false;
  try {
    const input = parseInput(raw);
    await validate(tool.inputSchema, input);
    if (epoch !== generation)
      throw new Error("The target changed while checking the input.");
    const result = await callPage(
      tabId,
      { kind: "run", tool, input, href: target.page.href },
      target.documentId,
    );
    text = pretty(result.value);
    await validate(tool.outputSchema, result.value);
    if (test?.assertion) {
      const { pointer, expected } = test.assertion;
      const check = assertAt(result.value, pointer, expected);
      if (!check.passed)
        throw new Error(
          "Expected " +
            pretty(expected) +
            " at " +
            (pointer || "(root)") +
            ". Received " +
            (check.missing ? "a missing path" : pretty(check.actual)) +
            ".",
        );
    }
    passed = true;
    status = (test ? "Passed" : "Completed") + " · " + result.ms + " ms";
  } catch (error) {
    status = test ? "Failed" : "Error";
    text = error.message + (text === undefined ? "" : "\n\nResponse\n" + text);
  } finally {
    if (epoch === generation) {
      outputs.set(tool.name, { status, text, state: passed ? "pass" : "fail" });
      if (test)
        verdicts.set(test.id, { passed, summary: passed ? status : text });
    }
    busy = false;
    render();
  }
}

async function openSave(tool, raw, existing = null) {
  const target = page;
  const input = parseInput(raw);
  if (page !== target) return;
  dialogContext = {
    tool: tool.name,
    schema: tool.inputSchema,
    target,
    id: existing?.id,
  };
  $("saveForm").reset();
  $("dialogTitle").textContent = existing ? "Edit saved test" : "Save a test";
  $("caseName").value = existing?.name ?? tool.name.replaceAll("_", " ");
  $("caseInput").value = pretty(input);
  $("useAssertion").checked = Boolean(existing?.assertion);
  $("pointer").value = existing?.assertion?.pointer ?? "";
  $("expected").value = existing?.assertion
    ? pretty(existing.assertion.expected)
    : "";
  $("assertFields").hidden = !$("useAssertion").checked;
  $("saveError").textContent = "";
  $("saveFor").textContent =
    "Store this input for " + tool.name + " on " + page.page.origin + ".";
  $("saveDialog").showModal();
  $("caseName").select();
}
async function updateCases(key, edit) {
  // Separate inspector tabs can edit the same origin's collection concurrently.
  return navigator.locks.request(key, async () => {
    const stored = await chrome.storage.local.get(key);
    const next = edit(stored[key] ?? []);
    await chrome.storage.local.set({ [key]: next });
    return next;
  });
}
$("saveForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    if (!dialogContext || page !== dialogContext.target)
      throw new Error("The inspected page changed. Reopen the test editor.");
    const name = $("caseName").value.trim();
    if (!name) throw new Error("Enter a test name.");
    let assertion = null;
    if ($("useAssertion").checked) {
      const pointer = $("pointer").value;
      const expected = JSON.parse($("expected").value);
      assertAt(null, pointer, expected);
      assertion = { pointer, expected };
    }
    const input = parseInput($("caseInput").value);
    await validate(dialogContext.schema, input);
    if (page !== dialogContext.target)
      throw new Error("The inspected page changed.");
    const entry = {
      id: dialogContext.id ?? crypto.randomUUID(),
      name,
      tool: dialogContext.tool,
      input,
      assertion,
    };
    await updateCases(keys().tests, (list) => {
      if (!dialogContext.id) return [...list, entry];
      if (!list.some((item) => item.id === entry.id))
        throw new Error("This test was deleted in another workspace.");
      return list.map((item) => (item.id === entry.id ? entry : item));
    });
    verdicts.delete(entry.id);
    $("saveDialog").close();
    notice("Saved “" + name + "” to this origin’s tests.");
  } catch (error) {
    $("saveError").textContent = error.message;
  }
});
$("cancelSave").addEventListener("click", () => $("saveDialog").close());
$("useAssertion").addEventListener("change", () => {
  $("assertFields").hidden = !$("useAssertion").checked;
});
function renderTests() {
  const card = el("div", undefined, "card section-card");
  card.append(
    el("h2", "Test collection"),
    el("p", "Saved inputs and response checks for this origin."),
  );
  if (!cases.length)
    card.append(
      empty(
        "No saved tests",
        "Choose a tool in the inspector, enter an input, then select Save test.",
      ),
    );
  else {
    const list = el("div", undefined, "cases");
    for (const test of cases) {
      const tool = page?.tools.find(
        (item) => item.name === test.tool && !item.markupOnly,
      );
      const run = button(
        "Run test",
        () => runTool(tool, pretty(test.input), test),
        "button primary",
        "play",
      );
      run.disabled = !tool || busy || loading;
      const remove = button("Delete", async () => {
        await updateCases(keys().tests, (entries) =>
          entries.filter((entry) => entry.id !== test.id),
        );
        verdicts.delete(test.id);
      });
      const edit = button("Edit", () =>
        openSave(tool ?? { name: test.tool }, pretty(test.input), test),
      );
      remove.disabled = edit.disabled = busy;
      const details = el("details");
      details.append(
        el("summary", "Saved input and expectation"),
        code({ input: test.input, assertion: test.assertion }),
      );
      const item = group(
        "case",
        group(
          "row",
          el("span", test.name, "case-name"),
          el(
            "span",
            tool
              ? test.assertion
                ? "Assertion"
                : "Invocation"
              : "Tool unavailable",
            "mini",
          ),
        ),
        el("code", test.tool),
        details,
        group("actions", run, edit, remove),
      );
      const result = verdicts.get(test.id);
      if (result) {
        const line = el(
          "p",
          result.summary,
          result.passed ? "result pass" : "result fail",
        );
        line.setAttribute("role", "status");
        item.append(line);
      }
      list.append(item);
    }
    card.append(list);
  }
  $("testsView").replaceChildren(card);
}
function renderChanges() {
  const card = el("div", undefined, "card section-card");
  const save = button(
    baseline ? "Replace baseline" : "Save baseline",
    async () => {
      if (!page?.native) return;
      const value = { at: new Date().toISOString(), tools: page.tools };
      await chrome.storage.local.set({ [keys().baseline]: value });
      notice("Baseline saved for this page.");
    },
  );
  save.disabled = !page?.native || loading;
  const controls = group("actions", save);
  if (baseline)
    controls.append(
      button("Delete baseline", async () => {
        await chrome.storage.local.remove(keys().baseline);
        notice("Baseline deleted.");
      }),
    );
  card.append(
    group("row", el("h2", "Catalog baseline"), controls),
    el(
      "p",
      "Compare the current definitions with a snapshot saved for this origin and path.",
    ),
  );
  if (!baseline)
    card.append(
      empty(
        "No baseline yet",
        "Save a baseline, change your site, then refresh the catalog to compare definitions.",
      ),
    );
  else if (!page?.native)
    card.append(
      empty(
        "Native discovery required",
        "Reconnect to native WebMCP to compare this baseline.",
      ),
    );
  else {
    const changes = compareCatalog(baseline.tools, page.tools);
    card.append(
      el(
        "p",
        "Saved " +
          new Date(baseline.at).toLocaleString() +
          " · " +
          baseline.tools.length +
          " tools",
        "baseline-date",
      ),
    );
    if (!changes.length)
      card.append(
        empty(
          "No changes detected",
          "The current tool catalog matches the saved baseline.",
        ),
      );
    else {
      const list = el("div", undefined, "changes");
      for (const item of changes) {
        const row = el("details", undefined, "change"),
          summary = el("summary");
        summary.append(
          el("span", item.kind, "mini"),
          document.createTextNode(item.name),
        );
        row.append(summary);
        if (item.changes.length)
          for (const diff of item.changes)
            row.append(el("code", diff.path), code(diff));
        else
          row.append(
            code(
              (item.kind === "Added" ? page.tools : baseline.tools).find(
                (tool) => tool.name === item.name,
              ),
            ),
          );
        list.append(row);
      }
      card.append(list);
    }
  }
  $("changesView").replaceChildren(card);
}
document.querySelectorAll("[data-view]").forEach((node) =>
  node.addEventListener("click", () => {
    view = node.dataset.view;
    render();
  }),
);
$("switchView").append(
  document.createTextNode(panel ? "Open in tab" : "Open in side panel"),
  icon("go"),
);
$("switchView").addEventListener("click", async () => {
  try {
    if (panel) await openWorkspace(tabId);
    else {
      const focused = chrome.tabs.update(tabId, { active: true });
      await Promise.all([focused, openSidePanel(tabId)]);
    }
  } catch (error) {
    notice("Could not switch views. " + error.message);
  }
});
$("filter").addEventListener("input", renderCatalog);
$("refresh").addEventListener("click", refresh);
$("openPage").addEventListener("click", async () => {
  try {
    const tab = await chrome.tabs.update(tabId, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } catch (error) {
    notice(error.message);
  }
});
refresh();
