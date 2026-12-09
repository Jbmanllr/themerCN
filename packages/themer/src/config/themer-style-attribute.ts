// Dedicated leaf module for `THEMER_STYLE_ATTRIBUTE`.
//
// Kept outside `config/constants.ts` so Rolldown does not emit
// `"data-themer-style"` into a shared chunk imported by lazy code-dialog
// bundles: the Host page must load exactly one chunk containing this marker
// (`apps/web/e2e/frame-chunk.count.spec.ts`).

/**
 * Attribute on the <style> that carries the Themer's own CSS
 * (components/themer-scope.tsx). apply-theme's CSSOM walk skips a sheet
 * whose owner node carries it: only the Host's variant shadow rules are
 * mirrored into the shadow override sheet.
 */
export const THEMER_STYLE_ATTRIBUTE = "data-themer-style"
