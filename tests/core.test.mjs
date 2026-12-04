import test from "node:test";
import assert from "node:assert/strict";
import {
  assertAt,
  compareCatalog,
  exampleFor,
  parseInput,
  storageKeys,
} from "../extension/core.js";

test("response assertions resolve escaped JSON Pointer keys and arrays", () => {
  assert.deepEqual(
    assertAt({ "a/b": [{ "~key": false }] }, "/a~1b/0/~0key", false),
    { passed: true, actual: false },
  );
  assert.equal(assertAt({}, "/constructor", null).missing, true);
  assert.equal(assertAt(null, "", null).passed, true);
  assert.equal(assertAt({ a: 1, b: 2 }, "", { b: 2, a: 1 }).passed, true);
  assert.throws(() => assertAt({}, "/~2", 2));
  assert.throws(() => assertAt({}, "x", 2));
});
test("catalog comparison ignores object key ordering and reports nested changes", () => {
  const a = {
    name: "lookup",
    inputSchema: { properties: { id: { type: "string" } } },
  };
  assert.deepEqual(
    compareCatalog([a], [{ inputSchema: a.inputSchema, name: "lookup" }]),
    [],
  );
  const b = structuredClone(a);
  b.inputSchema.properties.id.type = "integer";
  const delta = compareCatalog([a, { name: "old" }], [b, { name: "fresh" }]);
  assert.deepEqual(
    delta.map((d) => d.kind),
    ["Added", "Changed", "Removed"],
  );
  assert.equal(delta[1].changes[0].path, "/inputSchema/properties/id/type");
});
test("creates editable input from required fields, constants and examples", () => {
  assert.deepEqual(
    exampleFor({
      type: "object",
      required: ["n", "id"],
      properties: {
        n: { const: 0 },
        id: { examples: ["x"] },
        other: { type: "number" },
      },
    }),
    { n: 0, id: "x" },
  );
  assert.throws(() => parseInput("null"));
  assert.throws(() => parseInput("[]"));
  assert.deepEqual(parseInput("{}"), {});
});
test("saved tests are origin-scoped and baselines are path-scoped", () => {
  const a = storageKeys("https://a.test", "/home"),
    b = storageKeys("https://a.test", "/shop");
  assert.equal(a.tests, b.tests);
  assert.notEqual(a.baseline, b.baseline);
  assert.notEqual(a.tests, storageKeys("http://a.test", "/home").tests);
});
