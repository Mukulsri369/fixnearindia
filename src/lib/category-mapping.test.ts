import { describe, test } from "node:test";
import { strict as assert } from "node:assert";
import { SEGMENTS } from "./technician-catalog.ts";
import {
  CATALOG_CATEGORY_TO_SLUGS,
  SEEDED_CATEGORY_SLUGS,
  categorySlugsForCatalogCategories,
} from "./category-mapping.ts";

describe("catalog category mapping", () => {
  test("maps all 53 catalog categories to valid seeded DB slugs", () => {
    const allowed = new Set<string>(SEEDED_CATEGORY_SLUGS);
    const catalogNames = SEGMENTS.flatMap((segment) => segment.categories.map((category) => category.name));
    assert.equal(catalogNames.length, 53);

    for (const name of catalogNames) {
      const mapped = CATALOG_CATEGORY_TO_SLUGS[name];
      assert.ok(mapped && mapped.length > 0, `Missing mapping for catalog category "${name}"`);
      for (const slug of mapped) {
        assert.ok(allowed.has(slug), `Unknown DB slug "${slug}" for "${name}"`);
      }
    }
  });

  test("fixes previously missed fuzzy matches deterministically", () => {
    assert.deepEqual(categorySlugsForCatalogCategories(["Refrigeration"]), ["refrigerator"]);
    assert.deepEqual(categorySlugsForCatalogCategories(["Washing / Laundry"]), ["washing-machine"]);
    assert.deepEqual(categorySlugsForCatalogCategories(["Water Purification"]), ["others"]);
    assert.deepEqual(categorySlugsForCatalogCategories(["AC / Cooling"]), ["ac"]);
    assert.deepEqual(categorySlugsForCatalogCategories(["Computer / IT"]), ["laptop", "desktop", "printer"]);
  });

  test("deduplicates slugs across multiple categories and falls back to others", () => {
    assert.deepEqual(
      categorySlugsForCatalogCategories(["AC / Cooling", "Commercial HVAC", "Unknown Future Category"]),
      ["ac", "others"],
    );
  });
});
