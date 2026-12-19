import type { MDXComponents } from "mdx/types";
import { Callout, Compare, Flow, KeyFacts, LessonUpdates, MockButton, MockCard, MockCards, MockField, MockRow, MockStages, MockTile, MockTiles, ScreenMap, Step, Steps, UiMock } from "@/components/help";

// The help diagram kit, available in every article without an import.
const helpComponents = { Callout, Compare, Flow, KeyFacts, LessonUpdates, MockButton, MockCard, MockCards, MockField, MockRow, MockStages, MockTile, MockTiles, ScreenMap, Step, Steps, UiMock };

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return { ...helpComponents, ...components };
}
