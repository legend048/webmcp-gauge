import { setTimeout as delay } from "node:timers/promises";

// Playwright's page list excludes Chrome's native side panel. Attach to its real renderer.
export async function attachPanel(browserSession, extensionId) {
  const prefix = "chrome-extension://" + extensionId + "/desk.html?";
  for (let attempt = 0; attempt < 100; attempt++) {
    const { targetInfos } = await browserSession.send("Target.getTargets", {
      filter: [{ type: "page" }],
    });
    const panel = targetInfos.find(
      ({ url }) =>
        url.startsWith(prefix) &&
        new URL(url).searchParams.get("view") === "panel",
    );
    if (!panel) {
      await delay(60);
      continue;
    }
    const { sessionId } = await browserSession.send("Target.attachToTarget", {
      targetId: panel.targetId,
    });
    let sequence = 0;
    async function send(method, params = {}) {
      const id = ++sequence;
      let listener, timer;
      try {
        const reply = new Promise((resolve, reject) => {
          timer = setTimeout(
            () => reject(new Error("No browser response for " + method)),
            8000,
          );
          listener = (event) => {
            if (event.sessionId !== sessionId) return;
            const message = JSON.parse(event.message);
            if (message.id !== id) return;
            message.error
              ? reject(new Error(message.error.message))
              : resolve(message.result);
          };
          browserSession.on("Target.receivedMessageFromTarget", listener);
        });
        const command = browserSession.send("Target.sendMessageToTarget", {
          sessionId,
          message: JSON.stringify({ id, method, params }),
        });
        const [result] = await Promise.all([reply, command]);
        return result;
      } finally {
        clearTimeout(timer);
        browserSession.off("Target.receivedMessageFromTarget", listener);
      }
    }
    async function evaluate(expression) {
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      });
      if (exceptionDetails)
        throw new Error(
          exceptionDetails.exception?.description ?? exceptionDetails.text,
        );
      return result.value;
    }
    async function waitFor(expression) {
      for (let i = 0; i < 100; i++) {
        if (await evaluate(expression)) return;
        await delay(65);
      }
      throw new Error("Side panel condition timed out: " + expression);
    }
    return { evaluate, waitFor, send };
  }
  throw new Error("The Gauge side panel did not open.");
}
