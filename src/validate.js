export function validate(schema, value) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(chrome.runtime.getURL("validator.js"));
    const stop = () => {
      clearTimeout(timer);
      worker.terminate();
    };
    const timer = setTimeout(() => {
      stop();
      reject(new Error("Schema validation timed out."));
    }, 1500);
    worker.onmessage = ({ data }) => {
      stop();
      data.ok
        ? resolve()
        : reject(new Error(data.error || "Schema validation failed."));
    };
    worker.onerror = () => {
      stop();
      reject(new Error("The local schema validator could not start."));
    };
    worker.postMessage({ schema, value });
  });
}
