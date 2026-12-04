import { Validator } from "@cfworker/json-schema";

self.onmessage = ({ data }) => {
  try {
    const schema = data.schema;
    if (schema === null || schema === undefined)
      return self.postMessage({ ok: true });
    const result = new Validator(
      schema,
      schema.$schema?.includes("draft-07") ? "7" : "2020-12",
      false,
    ).validate(data.value);
    const detail = result.errors?.at(-1);
    self.postMessage({
      ok: result.valid,
      error: detail && (detail.instanceLocation || "#") + " " + detail.error,
    });
  } catch (error) {
    self.postMessage({
      ok: false,
      error: "Schema check failed: " + error.message,
    });
  }
};
