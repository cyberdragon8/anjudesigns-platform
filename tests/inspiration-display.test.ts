import { describe, expect, it } from "vitest";
import { itemTitle, sentenceCase, titleCase } from "@/lib/inspiration/display";

describe("inspiration display", () => {
  it("shows tags in Title Case, keeping small words lower case", () => {
    expect(titleCase("warm white oak")).toBe("Warm White Oak");
    expect(titleCase("coastal and relaxed")).toBe("Coastal and Relaxed");
    expect(titleCase("the hamptons")).toBe("The Hamptons");
  });

  it("names a picture from its title, or from its style and room when the title is only a label", () => {
    const analysis = { styleTags: ["coastal", "hamptons", "relaxed"], description: "A light filled living room." };
    expect(itemTitle({ title: "Linen Sofa Inspiration", analysis }, "Lounge", "Picture")).toBe("Linen Sofa Inspiration");
    expect(itemTitle({ title: "AI Concept", analysis }, "Living Room", "Picture")).toBe("Coastal Hamptons Living Room");
    expect(itemTitle({ title: null, analysis }, null, "Picture")).toBe("Coastal Hamptons Look");
    expect(itemTitle({ title: null, analysis: { styleTags: [], description: "a bright kitchen with timber benches and brass." } }, null, "Picture")).toBe("A Bright Kitchen with Timber Benches");
    expect(itemTitle({ title: null, analysis: null }, null, "Uploaded")).toBe("Uploaded");
  });

  it("puts a caption in sentence case", () => {
    expect(sentenceCase("relaxed coastal living room")).toBe("Relaxed coastal living room");
  });
});
