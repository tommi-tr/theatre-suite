import { describe, expect, it } from "vitest";
import { addDays, dayLabel, dayShort, endTime, isDay, isTime, joinNames, minutesBetween } from "./dates";
import { seriesDates, type Series } from "./series";

describe("days and times", () => {
  it("accepts only real days and times", () => {
    expect(isDay("2027-02-28")).toBe(true);
    expect(isDay("2027-02-30")).toBe(false);
    expect(isDay("0001-01-01")).toBe(false);
    expect(isDay("2027-2-3")).toBe(false);
    expect(isTime("23:59")).toBe(true);
    expect(isTime("24:00")).toBe(false);
  });

  it("walks over months and leap years", () => {
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("writes days in both languages", () => {
    expect(dayLabel("2027-01-05", "it")).toBe("martedì 5 gennaio");
    expect(dayLabel("2027-01-05", "en")).toBe("Tuesday 5 January");
    expect(dayShort("2027-01-05", "it")).toBe("mar 5 gen");
  });

  it("a rehearsal may end after midnight", () => {
    expect(minutesBetween("21:00", "23:30")).toBe(150);
    expect(minutesBetween("22:00", "00:30")).toBe(150);
    expect(endTime("22:00", 150)).toBe("00:30");
  });

  it("joins names", () => {
    expect(joinNames(["Anna"], "it")).toBe("Anna");
    expect(joinNames(["Anna", "Luca", "Pia"], "it")).toBe("Anna, Luca e Pia");
    expect(joinNames(["Anna", "Luca"], "en")).toBe("Anna and Luca");
  });
});

describe("series", () => {
  const base: Series = { weekdays: [2, 4], from: "2027-01-04", until: "2027-01-15", start: "21:00", end: "23:30", place: " Sala ", note: "" };

  it("every Tuesday and Thursday until a day, included", () => {
    const list = seriesDates({ ...base, until: "2027-01-14" });
    expect(list.map((d) => d.day)).toEqual(["2027-01-05", "2027-01-07", "2027-01-12", "2027-01-14"]);
    expect(list[0]).toEqual({ day: "2027-01-05", time: "21:00", minutes: 150, place: "Sala", note: "" });
  });

  it("skips what is already there and refuses nonsense", () => {
    expect(seriesDates(base, [{ day: "2027-01-05", time: "21:00" }]).map((d) => d.day)).not.toContain("2027-01-05");
    expect(seriesDates(base, [{ day: "2027-01-05", time: "10:00" }]).map((d) => d.day)).toContain("2027-01-05");
    expect(seriesDates({ ...base, until: "2026-01-01" })).toEqual([]);
    expect(seriesDates({ ...base, weekdays: [] })).toEqual([]);
    expect(seriesDates({ ...base, weekdays: [0, 1, 2, 3, 4, 5, 6], until: "2190-01-01" }).length).toBeLessThanOrEqual(550);
  });
});
