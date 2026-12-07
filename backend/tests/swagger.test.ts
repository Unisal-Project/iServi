import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { buildApp } from "../src/app.js";

test("development Swagger documents the API routes and product version", async () => {
  const app = await buildApp(false);
  try {
    const response = await app.inject({ url: "/docs/json" });
    assert.equal(response.statusCode, 200);
    const spec = response.json();
    const { version } = createRequire(import.meta.url)("../../package.json");
    assert.equal(spec.info.version, version);
    assert.ok(spec.paths["/api/v1/health"]?.get);
    assert.ok(spec.paths["/api/v1/auth/login"]?.post);
  } finally {
    await app.close();
  }
});
