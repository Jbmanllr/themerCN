import { describe, expect, it } from "vitest"

import {
  CODE_DIFF_SNIPPET,
  INITIAL_AI_ATTACHMENTS,
  INITIAL_AI_MESSAGES,
  INITIAL_AI_TRACE_STEPS,
  QUESTIONNAIRE_STEPS,
  answerDesignQuery,
  formatRolloutSummary,
  retryAttachment,
} from "./playground-assistant"

describe("Design System Assistant scripted model", () => {
  it("seeds realistic thread messages, trace steps, attachments, v2 snippets, and 3 questionnaire steps", () => {
    expect(INITIAL_AI_MESSAGES.length).toBeGreaterThanOrEqual(3)
    expect(INITIAL_AI_TRACE_STEPS.map((step) => step.status)).toEqual([
      "done",
      "running",
      "error",
    ])
    expect(INITIAL_AI_ATTACHMENTS.map((item) => item.state)).toEqual([
      "done",
      "uploading",
      "error",
      "idle",
    ])
    expect(QUESTIONNAIRE_STEPS).toHaveLength(3)
    expect(CODE_DIFF_SNIPPET).toContain('frameProps("sleeve")')
    expect(CODE_DIFF_SNIPPET).toContain("<CardSurface>")

    const familiesStep = QUESTIONNAIRE_STEPS.find(
      (step) => step.name === "families"
    )
    expect(familiesStep?.kind).toBe("checkbox")
    if (familiesStep?.kind === "checkbox") {
      const cardsOption = familiesStep.options.find((o) => o.value === "cards")
      expect(cardsOption?.description).toContain("--cards-pad")
      expect(cardsOption?.description).toContain("data-ui-families")
    }
  })

  it("matches contrast, framing, dark mode, export/registry, and primitive topics deterministically", () => {
    const contrast = answerDesignQuery("Check WCAG contrast on Clean")
    expect(contrast.topic).toBe("contrast")
    expect(contrast.text).toMatch(/WCAG|APCA|contrast/i)

    const framing = answerDesignQuery(
      "How does sleeve framing use CardSurface?"
    )
    expect(framing.topic).toBe("framing")
    expect(framing.text).toContain("CardSurface")
    expect(framing.text).toContain("frameProps")

    const dark = answerDesignQuery("Verify dark mode elevation and Law 4")
    expect(dark.topic).toBe("dark-mode")
    expect(dark.text).toMatch(/dark|Law 4|elevation/i)
    expect(dark.text).toContain("Live Theme Island")
    expect(dark.text).not.toContain("Split L/D")

    const exportReply = answerDesignQuery("How do I export registry-item.json?")
    expect(exportReply.topic).toBe("export")
    expect(exportReply.text).toMatch(/registry-item\.json|Tailwind v4/i)
    expect(exportReply.text).toContain("10 Local Primitives")

    const primitives = answerDesignQuery("What Local Primitives exist?")
    expect(primitives.topic).toBe("primitives")
    expect(primitives.text).toContain("10")
    expect(primitives.text).toContain("frameProps")
    expect(primitives.text).toContain("<Container>")
    expect(primitives.text).toContain("<Section>")
    expect(primitives.text).not.toContain("<Page>")
    expect(primitives.text).toContain("<Grid>")
    expect(primitives.text).toContain("<Cell>")
    expect(primitives.text).toContain("<GridVertices>")
    expect(primitives.text).toContain("<Marks>")
    expect(primitives.text).toContain("<Panel>")
    expect(primitives.text).toContain("<AppSidebar>")
    expect(primitives.text).toContain("<ItemBody>")

    const fallback = answerDesignQuery("Hello there!")
    expect(fallback.topic).toBe("fallback")
    expect(fallback.text.length).toBeGreaterThan(20)
    expect(fallback.text).toContain("10 Local Primitives")
  })

  it("retries a failed attachment cleanly without mutating sibling attachments", () => {
    const failed = INITIAL_AI_ATTACHMENTS.find((item) => item.state === "error")
    expect(failed).toBeDefined()

    const next = retryAttachment(INITIAL_AI_ATTACHMENTS, failed!.id)
    const updated = next.find((item) => item.id === failed!.id)
    expect(updated?.state).toBe("done")
    expect(updated?.description).toContain("Retried")
    // Original list stays untouched.
    expect(
      INITIAL_AI_ATTACHMENTS.find((item) => item.id === failed!.id)?.state
    ).toBe("error")
  })

  it("formats the completed questionnaire rollout summary cleanly", () => {
    const summary = formatRolloutSummary({
      framing: "sleeve",
      families: ["cards", "overlays"],
      releaseTag: "v2.4.0",
    })
    expect(summary).toContain("sleeve")
    expect(summary).toContain("cards, overlays")
    expect(summary).toContain("v2.4.0")

    const noneSummary = formatRolloutSummary({
      framing: "nested",
      families: [],
      releaseTag: "v2.4.1",
    })
    expect(noneSummary).toContain("none")
  })
})
