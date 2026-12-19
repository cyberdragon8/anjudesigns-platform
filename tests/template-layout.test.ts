import { describe, expect, it } from "vitest";
import { allTasks, daysForPixels, dragPhase, lengthFrom, lengthIn, moveItem, preferredUnit, startFrom, startIn, templateMilestones, templateSpan, weeksText, weekTicks } from "@/lib/tasks/template-layout";
import { standardResidentialTemplate } from "@/lib/tasks/templates";

describe("template editor layout", () => {
  it("says lengths in weeks, with days when they do not divide", () => {
    expect(weeksText(154)).toBe("22 weeks");
    expect(weeksText(7)).toBe("1 week");
    expect(weeksText(23)).toBe("3 weeks 2 days");
    expect(weeksText(5)).toBe("5 days");
    expect(preferredUnit(14)).toBe("weeks");
    expect(preferredUnit(null)).toBe("weeks");
    expect(preferredUnit(10)).toBe("days");
  });

  it("turns weeks and week numbers into days and back", () => {
    expect(lengthIn(14, "weeks")).toBe(2);
    expect(lengthFrom(2, "weeks")).toBe(14);
    expect(lengthFrom(1.5, "weeks")).toBe(11);
    expect(lengthFrom(null, "days")).toBeNull();
    expect(startIn(0, "weeks")).toBe(1);
    expect(startIn(14, "weeks")).toBe(3);
    expect(startFrom(3, "weeks")).toBe(14);
    expect(startFrom(1, "days")).toBe(0);
    expect(startFrom(0, "weeks")).toBe(0);
    expect(lengthFrom(9999, "weeks")).toBe(1500);
  });

  it("measures the whole template", () => {
    expect(templateSpan(standardResidentialTemplate)).toBe(154);
    expect(templateSpan({ phases: [{ name: "A", stage: null, startOffsetDays: null, lengthDays: null, tasks: [] }] })).toBe(0);
  });

  it("drags a bar's body, left edge and right edge", () => {
    const phase = { startOffsetDays: 14, lengthDays: 21 };
    expect(dragPhase(phase, "move", 7)).toEqual({ startOffsetDays: 21, lengthDays: 21 });
    expect(dragPhase(phase, "move", -30)).toEqual({ startOffsetDays: 0, lengthDays: 21 });
    expect(dragPhase(phase, "end", -7)).toEqual({ startOffsetDays: 14, lengthDays: 14 });
    expect(dragPhase(phase, "end", -40)).toEqual({ startOffsetDays: 14, lengthDays: 1 });
    expect(dragPhase(phase, "start", 7)).toEqual({ startOffsetDays: 21, lengthDays: 14 });
    expect(dragPhase(phase, "start", 40)).toEqual({ startOffsetDays: 34, lengthDays: 1 });
    expect(daysForPixels(25, 6)).toBe(4);
    expect(daysForPixels(-13, 6)).toBe(-2);
  });

  it("reorders phases", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });

  it("places the milestones and labels the weeks", () => {
    expect(templateMilestones(standardResidentialTemplate)).toEqual([
      { key: "installation", label: "Installation", day: 143 },
      { key: "target_completion", label: "Target Completion", day: 154 },
    ]);
    expect(weekTicks(4)).toEqual([1, 2, 3, 4]);
    expect(weekTicks(23)).toEqual([1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23]);
  });

  it("lists every task with its phase", () => {
    const tasks = allTasks(standardResidentialTemplate);
    expect(tasks.length).toBe(31);
    expect(tasks[0]).toMatchObject({ phase: 0, index: 0 });
  });
});
