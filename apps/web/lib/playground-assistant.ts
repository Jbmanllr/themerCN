// Deterministic scripted Design System Assistant powering Section 02
// (AI & Agent Workspace). Zero randomness or network calls so unit and E2E
// tests observe reproducible replies, trace runs, attachment retries, and
// 3-step questionnaire summaries.

import type { ContainerFramingId } from "./design-system"

export interface AiTraceStep {
  readonly id: string
  readonly title: string
  readonly meta: string
  readonly status: "done" | "running" | "error"
  readonly detail: string
}

export interface AiAttachmentItem {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly state: "done" | "uploading" | "error" | "idle"
  readonly orientation: "horizontal" | "vertical"
}

export interface AiMessageEntry {
  readonly id: string
  readonly role: "user" | "assistant"
  readonly author: string
  readonly timestamp: string
  readonly text: string
  readonly showTrace?: boolean
  readonly showAttachments?: boolean
  readonly showCodeDiff?: boolean
  readonly reaction?: { readonly label: string; readonly count: number }
}

export type QuestionnaireStepSpec =
  | {
      readonly kind: "radio"
      readonly name: "framing"
      readonly title: string
      readonly description: string
      readonly options: readonly {
        readonly value: ContainerFramingId
        readonly label: string
        readonly description: string
        readonly shortcut: string
      }[]
    }
  | {
      readonly kind: "checkbox"
      readonly name: "families"
      readonly title: string
      readonly description: string
      readonly options: readonly {
        readonly value: string
        readonly label: string
        readonly description: string
        readonly shortcut: string
      }[]
    }
  | {
      readonly kind: "input"
      readonly name: "releaseTag"
      readonly title: string
      readonly description: string
      readonly placeholder: string
    }

export const INITIAL_AI_TRACE_STEPS: readonly AiTraceStep[] = [
  {
    id: "contrast-audit",
    title: "Audited 29 Guardrails contrast pairs on Clean (light & dark)",
    meta: "180 ms",
    status: "done",
    detail:
      "Light minimum ratio 5.28:1 (destructive on background); dark minimum 6.03:1 (muted-foreground on muted); focus ring 4.49:1. Zero blocking contrast issues.",
  },
  {
    id: "bridge-parity",
    title: "Verifying @scope Container Framing parity on untouched base-luma",
    meta: "running",
    status: "running",
    detail:
      "Checking <CardSurface> overlap under sleeve framing, zero !important declarations, and PostCSS idempotency for registry-item.json.",
  },
  {
    id: "legacy-skip",
    title: "Skipped retired Nightjar commerce shims",
    meta: "retired",
    status: "error",
    detail:
      "Pre-release policy: retired Nightjar coffee routes and presets are removed in place rather than shimmed.",
  },
] as const

export const INITIAL_AI_ATTACHMENTS: readonly AiAttachmentItem[] = [
  {
    id: "bridge-css",
    title: "themer-bridge.css",
    description: "CSS Bridge · Verified",
    state: "done",
    orientation: "horizontal",
  },
  {
    id: "registry-json",
    title: "registry-item.json",
    description: "Uploading 74%…",
    state: "uploading",
    orientation: "horizontal",
  },
  {
    id: "visual-png",
    title: "playground-hero-framing.png",
    description: "Docker baseline needs retry",
    state: "error",
    orientation: "horizontal",
  },
  {
    id: "tokens-dtcg",
    title: "clean.tokens.json",
    description: "DTCG 2025.10 queued",
    state: "idle",
    orientation: "vertical",
  },
] as const

export const CODE_DIFF_SNIPPET = `<Card {...frameProps("sleeve")}>
  <CardSurface>
    <CardHeader><CardTitle>Release v2.4</CardTitle></CardHeader>
    <CardContent>{summary}</CardContent>
  </CardSurface>
  <CardFooter>0 !important · packages/ui untouched</CardFooter>
</Card>`

export const INITIAL_AI_MESSAGES: readonly AiMessageEntry[] = [
  {
    id: "msg-1",
    role: "user",
    author: "Design Engineer",
    timestamp: "09:41",
    text: "Audit Clean in both light and dark modes, then prepare a CardSurface diff for sleeve framing without editing packages/ui.",
  },
  {
    id: "msg-2",
    role: "assistant",
    author: "Design System Assistant",
    timestamp: "09:41",
    text: "Clean passes all 29 WCAG 2.2 + SC 1.4.11 contrast pairs with Visual Weight Budget W = 1.5. Below is the zero-!important CardSurface diff for sleeve framing.",
    showTrace: true,
    showAttachments: true,
    showCodeDiff: true,
    reaction: { label: "Verified", count: 3 },
  },
  {
    id: "msg-3",
    role: "user",
    author: "Design Engineer",
    timestamp: "09:42",
    text: "Confirm the rollout options in the questionnaire so we can export registry-item.json.",
  },
] as const

export const QUESTIONNAIRE_STEPS: readonly QuestionnaireStepSpec[] = [
  {
    kind: "radio",
    name: "framing",
    title: "Choose default Container Framing for ReleaseCard",
    description:
      "Select how header, body, and footer partition across the card surface.",
    options: [
      {
        value: "nested",
        label: "Nested (Passe-partout tray)",
        description: "Continuous inner CardSurface over recessed tray",
        shortcut: "A",
      },
      {
        value: "sleeve",
        label: "Sleeve (Tucked summary lip)",
        description:
          "Elevated front CardSurface overlapping recessed footer lip",
        shortcut: "B",
      },
      {
        value: "detached",
        label: "Detached (Floating action dock)",
        description: "Primary CardSurface above a separated action dock",
        shortcut: "C",
      },
    ],
  },
  {
    kind: "checkbox",
    name: "families",
    title: "Which Component Families should carry scoped Family Overrides?",
    description:
      "Untouched families emit zero scoped CSS variables in the exported stylesheet.",
    options: [
      {
        value: "cards",
        label: "Cards & Containers",
        description: "Scopes --cards-pad and data-ui-families",
        shortcut: "1",
      },
      {
        value: "overlays",
        label: "Overlays & Portals",
        description: "Enables frosted Material on floating Z = +2 surfaces",
        shortcut: "2",
      },
      {
        value: "conversation",
        label: "AI & Messaging",
        description: "Aligns Bubble and Attachment radii to outer curvature",
        shortcut: "3",
      },
    ],
  },
  {
    kind: "input",
    name: "releaseTag",
    title: "Release tag for exported registry-item.json",
    description:
      "Enter the version tag embedded in the generated shadcn registry manifest.",
    placeholder: "v2.4.0",
  },
] as const

export type AssistantReplyTopic =
  "contrast" | "framing" | "dark-mode" | "export" | "primitives" | "fallback"

export interface AssistantReply {
  readonly topic: AssistantReplyTopic
  readonly text: string
}

const TOPIC_RULES: readonly {
  readonly topic: Exclude<AssistantReplyTopic, "fallback">
  readonly pattern: RegExp
  readonly text: string
}[] = [
  {
    topic: "contrast",
    pattern: /\b(contrast|wcag|apca|aa|aaa|guardrail|lc|ratio)\b/i,
    text: "Guardrails checks all 29 WCAG 2.2 AA/AAA and SC 1.4.11 non-text pairs with advisory beta APCA Lc polarity. Clean maintains >= 4.5:1 text contrast and >= 3:1 focus ring contrast in both light and dark modes.",
  },
  {
    topic: "framing",
    pattern:
      /\b(fram(e|ing)|sleeve|detached|nested|outboard|segmented|immersive|cardsurface|frameprops)\b/i,
    text: 'All 8 Container Framings and 50 legal Envelope × Caps tuples run via complete three-token data-ui-framing (emitted by frameProps("sleeve")) without editing packages/ui. Wrapping CardHeader + CardContent in <CardSurface> unlocks continuous elevated planes for nested, detached, sleeve, and asymmetric framings.',
  },
  {
    topic: "dark-mode",
    pattern: /\b(dark|law 4|elevation|halation|split|island|mode)\b/i,
    text: 'Law 4 dark craftsmanship steps card lightness above the canvas, scales dark shadow-opacity independently, and adds a rim highlight on black-floor sunken wells. Inspect the always-visible Live Theme Island ([data-ui-mode="dark"] with nested light card and portalled overlays) at the top of the canvas to edit both modes live.',
  },
  {
    topic: "export",
    pattern: /\b(export|registry|dtcg|share|base62|tailwind|css|import)\b/i,
    text: "Open Code in the Themer to export Tailwind v4 globals.css (Full or Minimal Diff), PostCSS-idempotent registry-item.json with the 10 Local Primitives, Next.js layout.tsx, dual-contract W3C DTCG 2025.10 tokens, or a 64-bit Share Code v2.",
  },
  {
    topic: "primitives",
    pattern:
      /\b(bento|well|sunken|primitives?|marks|grid|vertices|cell|container|section|panel|rail|sidebar|itembody|partition)\b/i,
    text: "The 10 consumer-side Local Primitives—frameProps, <Container>/<Section>, <Grid>/<Cell>, <GridVertices>, <Marks>, <Panel>/<PanelSurface>, <CardSurface>, <AppSidebar>, <ItemBody>, and <Well>—live in apps/web/components/primitives/ with zero themercn runtime imports and stay off <html> per ADR 0004.",
  },
]

/** Deterministic scripted response for a Design System Assistant prompt. */
export function answerDesignQuery(rawPrompt: string): AssistantReply {
  const prompt = rawPrompt.trim()
  for (const rule of TOPIC_RULES) {
    if (rule.pattern.test(prompt)) {
      return { topic: rule.topic, text: rule.text }
    }
  }
  return {
    topic: "fallback",
    text: "Try asking about WCAG contrast, frameProps/CardSurface framing, Law 4 Live Theme Island dark mode, the 10 Local Primitives, or Tailwind v4, DTCG 2025.10 & registry-item.json export.",
  }
}

/** Returns a new attachment list with the targeted failed attachment retried to done. */
export function retryAttachment(
  attachments: readonly AiAttachmentItem[],
  id: string
): AiAttachmentItem[] {
  return attachments.map((item) =>
    item.id === id
      ? {
          ...item,
          state: "done",
          description: "Retried · 1440×900 verified",
        }
      : item
  )
}

export interface RolloutAnswers {
  readonly framing: string
  readonly families: readonly string[]
  readonly releaseTag: string
}

/** Formats the completed 3-step Questionnaire rollout summary. */
export function formatRolloutSummary(answers: RolloutAnswers): string {
  const familiesLabel =
    answers.families.length > 0 ? answers.families.join(", ") : "none"
  return `Framing: ${answers.framing} · Families: ${familiesLabel} · Release tag: ${answers.releaseTag.trim()}`
}
