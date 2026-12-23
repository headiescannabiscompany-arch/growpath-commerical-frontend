import { publishCourse } from "@/api/courses";
import { apiRequest } from "@/api/apiRequest";

jest.mock("@/api/apiRequest", () => ({ apiRequest: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
});

it("sends the requested audience to the existing publish endpoint", () => {
  for (const visibility of ["unlisted", "public"]) {
    publishCourse("owned", visibility);
    expect(apiRequest).toHaveBeenLastCalledWith("/api/courses/owned/publish", {
      method: "PUT",
      body: { visibility }
    });
  }
  expect(apiRequest).toHaveBeenCalledTimes(2);
});

it("rejects invalid choices and preserves the original one argument request", () => {
  for (const visibility of ["", "private", "other", "facilityOnly"]) {
    expect(() => publishCourse("owned", visibility)).toThrow(/Choose Public Catalog/);
  }
  expect(apiRequest).not.toHaveBeenCalled();
  publishCourse("owned");
  expect(apiRequest).toHaveBeenCalledWith("/api/courses/owned/publish", {
    method: "PUT"
  });
});
