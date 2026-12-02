import { apiRequest } from "@/api/apiRequest";
import {
  getGeneticsRecord,
  listGeneticsCatalog,
  saveGeneticsRecord
} from "@/api/geneticsCatalog";
import { newEntry } from "@/features/genetics/catalogContract";
jest.mock("@/api/apiRequest", () => ({ apiRequest: jest.fn() }));
const row = (id: string, catalog = "plant") => ({
  id,
  title: id,
  payload: {
    kind: "genetics_catalog_entry",
    catalog,
    schemaVersion: 1,
    revision: 2,
    entryType: "seed_lot",
    label: id
  }
});
test("loads all catalog-filtered pages and binds detail reads to the catalog", async () => {
  (apiRequest as jest.Mock)
    .mockResolvedValueOnce({ items: [row("a")], nextCursor: "a" })
    .mockResolvedValueOnce({ items: [row("b")], nextCursor: null });
  expect((await listGeneticsCatalog("plant")).map((item) => item.id)).toEqual(["a", "b"]);
  expect(apiRequest).toHaveBeenNthCalledWith(
    2,
    "/api/growpath-modules",
    expect.objectContaining({ params: { catalog: "plant", limit: 100, before: "a" } })
  );
  (apiRequest as jest.Mock).mockResolvedValueOnce({ item: row("a") });
  await getGeneticsRecord("plant", "a");
  expect(apiRequest).toHaveBeenLastCalledWith(
    "/api/growpath-modules/a",
    expect.objectContaining({ params: { catalog: "plant" } })
  );
});
test("wrong catalog and transport failures are visible, and edits send the saved revision", async () => {
  (apiRequest as jest.Mock).mockResolvedValueOnce({ items: [row("x", "cannabis")] });
  await expect(listGeneticsCatalog("plant")).rejects.toThrow("could not be verified");
  (apiRequest as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  await expect(getGeneticsRecord("plant", "a")).rejects.toThrow("offline");
  const draft = newEntry("plant", "seed_lot");
  draft.payload.label = "Tomato lot";
  (apiRequest as jest.Mock).mockResolvedValueOnce({ item: row("a") });
  await saveGeneticsRecord("plant", draft, row("a") as any);
  expect(apiRequest).toHaveBeenLastCalledWith(
    "/api/growpath-modules/a",
    expect.objectContaining({
      method: "PATCH",
      body: expect.objectContaining({
        expectedRevision: 2,
        payload: expect.objectContaining({ catalog: "plant" })
      })
    })
  );
});
