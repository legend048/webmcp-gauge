// Chrome serializes this function into the target document's isolated world.
export async function inspectDocument(message) {
  try {
    const request = JSON.parse(message);
    const page = {
      origin: location.origin,
      path: location.pathname,
      href: location.href,
    };
    if (!/^https?:$/.test(location.protocol))
      throw new Error("Open an HTTP or HTTPS page to inspect it.");
    const context = document.modelContext;
    if (!context || typeof context.getTools !== "function") {
      if (request.kind === "run")
        throw new Error("The native WebMCP testing API is unavailable.");
      const tools = Array.from(
        document.querySelectorAll("form[toolname]"),
        (form) => ({
          name: form.getAttribute("toolname"),
          description: form.getAttribute("tooldescription") || "",
          fields: Array.from(form.elements, (element) =>
            element.getAttribute("name"),
          ).filter(Boolean),
          origin: page.origin,
          markupOnly: true,
        }),
      );
      return JSON.stringify({ ok: true, page, native: false, tools });
    }

    const tools = (await context.getTools()).filter((tool) => {
      const source = tool.source ?? tool.window;
      return source === window || (!source && tool.origin === page.origin);
    });
    const definitions = tools.map((tool) => ({
      name: tool.name,
      title: tool.title || "",
      description: tool.description || "",
      origin: tool.origin || page.origin,
      inputSchema: tool.inputSchema ?? null,
      outputSchema: tool.outputSchema ?? null,
      annotations: tool.annotations ?? {},
    }));
    if (request.kind === "scan")
      return JSON.stringify({
        ok: true,
        page,
        native: true,
        tools: definitions,
      });

    if (location.href !== request.href)
      throw new Error(
        "The page navigated. Refresh the catalog before running a tool.",
      );
    const index = definitions.findIndex(
      (tool) =>
        tool.name === request.tool.name && tool.origin === request.tool.origin,
    );
    // Chrome may reorder dictionary keys when crossing into the isolated world.
    const signature = (value) =>
      JSON.stringify(value, (_, item) => {
        if (item === null || typeof item !== "object" || Array.isArray(item))
          return item;
        return Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]]),
        );
      });
    if (
      index < 0 ||
      signature(definitions[index]) !== signature(request.tool)
    ) {
      throw new Error(
        "The tool definition changed. Refresh the catalog and review the new definition.",
      );
    }

    const started = performance.now();
    const controller = new AbortController();
    let timer;
    try {
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(
            new Error(
              "Stopped waiting after 30 seconds. Check the page before running this tool again.",
            ),
          );
        }, 30_000);
      });
      const result = await Promise.race([
        context.executeTool(tools[index], request.input, {
          signal: controller.signal,
        }),
        deadline,
      ]);
      let value = result;
      if (typeof result === "string") {
        try {
          value = JSON.parse(result);
        } catch {
          /* Text results are valid. */
        }
      }
      const serialized = JSON.stringify(value ?? null);
      if (serialized.length > 256_000)
        throw new Error(
          "The tool finished, but its result exceeds the 256,000-character inspection limit.",
        );
      return JSON.stringify({
        ok: true,
        value: value ?? null,
        ms: Math.round(performance.now() - started),
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    return JSON.stringify({
      ok: false,
      error: error?.message || String(error),
    });
  }
}

export async function callPage(tabId, request, documentId) {
  const target = documentId
    ? { tabId, documentIds: [documentId] }
    : { tabId, frameIds: [0] };
  const [response] = await chrome.scripting.executeScript({
    target,
    world: "ISOLATED",
    func: inspectDocument,
    args: [JSON.stringify(request)],
  });
  const result = response?.result ? JSON.parse(response.result) : null;
  if (!result?.ok)
    throw new Error(
      result?.error ||
        "The page closed or navigated during the request. Refresh the catalog.",
    );
  return { ...result, documentId: response.documentId };
}
