import { describe, it, expect } from "vitest";
import { daily, dayAt, empty, totals, months, size } from "../src/model";
import { people, scan, search, summary } from "../src/demo";
describe("synthetic repository", () => {
  it("derives every annual figure from the filtered records", () => {
    const s = summary("2025"),
      t = totals(s),
      v = t.values;
    expect(v.message! + v.play! + v.watch!).toBe(t.all);
    expect(v.post).toBeNull();
    expect(months(s, "2025").reduce((n, m) => n + m, 0)).toBe(t.all);
    expect(s.hours.reduce((n, h) => n + h[2], 0)).toBe(t.all);
    expect(v.thread).toBeLessThan(v.message!);
    expect(totals(summary("1998")).values.hours).toBeNull();
  });
  it("places each day on the year, leap years included", () => {
    const s = summary("2024"),
      days = daily(s, "2024", "message");
    expect(days.length).toBe(366);
    expect(dayAt("2024", 365)).toBe("2024-12-31");
    expect(days.reduce((a, b) => a + b)).toBe(totals(s).values.message);
    const one = daily(s, "2024", "message", "Discord");
    expect(one.every((n, i) => n <= days[i])).toBe(true);
  });
  it("groups one person across platforms and finds planted secrets", () => {
    const maya = people().find((p) => p.name === "Maya Chen")!;
    expect(maya.sources.length).toBe(3);
    expect(maya.months.reduce((n, m) => n + m[1], 0)).toBe(maya.n);
    expect(
      search({ ...empty, person: "Maya Chen" }).rows.every(
        (r) => r.person === "Maya Chen",
      ),
    ).toBe(true);
    expect(
      scan()
        .map((f) => f.kind)
        .sort(),
    ).toEqual(["card", "iban", "password", "password"]);
  });
  it("filters by date, source and type", () => {
    const rows = search({
      ...empty,
      from: "2025-03-01",
      to: "2025-03-31",
      source: "Discord",
      kind: "file",
    }).rows;
    expect(rows.length).toBeGreaterThan(0);
    expect(
      rows.every(
        (r) =>
          r.date.startsWith("2025-03") &&
          r.source === "Discord" &&
          r.attachments,
      ),
    ).toBe(true);
  });
  it("finds an older entry within its original context", () => {
    const r = search({ ...empty, q: "hike", page: 3 }).rows[0];
    const result = search(
      { ...empty, thread: r.thread, source: r.source },
      r.id,
    );
    expect(result.rows.length).toBeLessThanOrEqual(size);
    expect(result.rows).toContainEqual(r);
    expect(result.page).toBeGreaterThan(0);
  });
});
