import { tomorrow } from "@/features/personal/tools/BackendCalculatorToolScreen";

describe("Personal tool day offsets", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("uses calendar days across the year boundary", () => {
    const hour = new Date(2026, 11, 29).getTimezoneOffset() < 0 ? 0 : 23;
    jest.setSystemTime(new Date(2026, 11, 29, hour, 30));
    expect(new Date().toISOString().slice(0, 10)).not.toBe("2026-12-29");
    expect(tomorrow(0)).toBe("2026-12-29");
    expect(tomorrow()).toBe("2026-12-30");
    expect(tomorrow(3)).toBe("2027-01-01");
    expect(tomorrow(21)).toBe("2027-01-19");
  });

  it("preserves date offsets over a clock change and a leap day", () => {
    jest.setSystemTime(new Date(2026, 2, 7, 23, 30));
    expect(tomorrow(1)).toBe("2026-03-08");
    jest.setSystemTime(new Date(2026, 9, 31, 0, 30));
    expect(tomorrow(1)).toBe("2026-11-01");
    jest.setSystemTime(new Date(2028, 1, 28, 12));
    expect(tomorrow(1)).toBe("2028-02-29");
    expect(tomorrow(2)).toBe("2028-03-01");
  });

  it("does not produce a usable day from an invalid offset", () => {
    expect(() => tomorrow(NaN)).toThrow(RangeError);
  });
});
