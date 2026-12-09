// Live Guardrails engine public facade.
//
// Combines the 29-pair WCAG 2.2 + SC 1.4.11 + advisory beta APCA contrast
// audit, all 4 Physical Laws + Norman Anti-False-Signifier rule, Visual Weight
// Budget (`W`), and deterministic 2-phase idempotent 1-click Harmonize over v2
// 5-domain ThemeState.

export { evaluateGuardrails } from "./guardrails-eval"
export {
  computeContrastFixAllPatch,
  computeHarmonizePatch,
  computeHarmonizePreview,
  computeSingleContrastFixPatch,
  harmonizeTheme,
} from "./guardrails-harmonize"
export {
  computeVisualWeight,
  type GuardrailsEvaluationOptions,
} from "./guardrails-physics"
