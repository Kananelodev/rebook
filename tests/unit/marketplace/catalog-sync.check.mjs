import assert from "node:assert/strict";
import test from "node:test";
import * as api from "../../../api/domains/marketplace/catalog.ts";
import * as web from "../../../web/src/lib/catalog.ts";

test("the web app's category and province lists match the API's", () => {
  assert.deepEqual(web.categories, api.categories);
  assert.deepEqual(web.provinces, api.provinces);
});
