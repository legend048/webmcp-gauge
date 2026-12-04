export const pretty = (value) => JSON.stringify(value, null, 2);
export const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, canonical(value[key])]),
  );
}
export const equal = (a, b) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

export function parseInput(text) {
  const value = JSON.parse(text);
  if (!isObject(value)) throw new Error("Input must be a JSON object.");
  return value;
}

export function exampleFor(schema, depth = 0) {
  if (depth > 8 || !isObject(schema)) return null;
  if (Object.hasOwn(schema, "const")) return schema.const;
  if (schema.default !== undefined) return schema.default;
  if (schema.examples?.length) return schema.examples[0];
  if (schema.enum?.length) return schema.enum[0];
  const type = Array.isArray(schema.type)
    ? schema.type.find((t) => t !== "null")
    : schema.type;
  if (type === "object" || schema.properties) {
    return Object.fromEntries(
      (schema.required ?? []).map((name) => [
        name,
        exampleFor(schema.properties?.[name], depth + 1),
      ]),
    );
  }
  if (type === "array") return [];
  if (type === "boolean") return false;
  if (type === "integer" || type === "number") return schema.minimum ?? 0;
  if (type === "string") return "";
  return null;
}

export function assertAt(value, pointer, expected) {
  if (pointer && !pointer.startsWith("/"))
    throw new Error("A JSON Pointer must start with a slash.");
  if (/~(?![01])/.test(pointer))
    throw new Error("Use ~0 for a tilde and ~1 for a slash in a JSON Pointer.");
  for (const part of pointer ? pointer.slice(1).split("/") : []) {
    const key = part.replaceAll("~1", "/").replaceAll("~0", "~");
    if (
      value === null ||
      typeof value !== "object" ||
      !Object.hasOwn(value, key)
    )
      return { passed: false, missing: true };
    value = value[key];
  }
  return { passed: equal(value, expected), actual: value };
}

function differences(before, after, path = "") {
  if (equal(before, after)) return [];
  if (isObject(before) && isObject(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .sort()
      .flatMap((key) => {
        const next =
          path + "/" + key.replaceAll("~", "~0").replaceAll("/", "~1");
        return differences(before[key], after[key], next);
      });
  }
  return [{ path: path || "/", before, after }];
}

export function compareCatalog(baseline, current) {
  const before = new Map(baseline.map((tool) => [tool.name, tool]));
  const after = new Map(current.map((tool) => [tool.name, tool]));
  return [...new Set([...before.keys(), ...after.keys()])]
    .sort()
    .flatMap((name) => {
      if (!before.has(name)) return [{ name, kind: "Added", changes: [] }];
      if (!after.has(name)) return [{ name, kind: "Removed", changes: [] }];
      const changes = differences(before.get(name), after.get(name));
      return changes.length ? [{ name, kind: "Changed", changes }] : [];
    });
}

export function storageKeys(origin, path) {
  return {
    tests: "tests:" + origin,
    baseline: "baseline:" + JSON.stringify([origin, path]),
  };
}
