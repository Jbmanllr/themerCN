# APCA ships as a clean-room advisory beta metric alongside normative WCAG 2.2

The **Guardrails** contrast engine needs a polarity-aware perceptual metric in addition to WCAG 2.2 contrast ratios: WCAG 2.x luminance ratios treat light-on-dark and dark-on-light symmetrically and over-rate low-luminance dark-mode text. APCA (`0.0.98G-4g`) solves that blind spot, but its official npm distribution and pending-patent status impose legal constraints on an Apache-2.0 package.

We therefore make two coupled decisions:

1. **Clean-room implementation reusing `culori`.** `themercn` must not depend on npm `apca-w3` or its transitive dependency `colorparsley`. `apca-w3` ships under a modified W3C Software and Document License with restrictive field-of-use, audit, revocation, and non-modification terms (ASF Category X incompatible with Apache-2.0 redistribution), and `colorparsley` is licensed under AGPL-3.0. Instead, the contrast module implements the public `0.0.98G-4g` math directly over sRGB channels parsed and gamut-mapped by our existing `culori` dependency (`gamma = 2.4`, luminance weights `0.2126729 / 0.7151522 / 0.0721750`, `blkThrs = 0.022`, `blkClmp = 1.414`, `deltaYmin = 0.0005`, `normBG = 0.56`, `normTXT = 0.57`, `revTXT = 0.62`, `revBG = 0.65`, `scale = 1.14`, `loClip = 0.1`, `offset = 0.027`, scaled by `100`).
2. **Advisory beta status with patent-caveat guardrails.** APCA is covered by pending US patent application `US 2023/0316596 A1` (W3C Patent Disclosure #174) and is not yet a normative W3C Recommendation. Inside the **Themer UI** and docs:
   - Normative pass/fail grading, the **Guardrails** blocking badge count, and 1-click Auto-Fix targets are governed strictly by **WCAG 2.2** (SC 1.4.3, SC 1.4.6, SC 1.4.11, SC 2.4.13).
   - APCA `Lc` is displayed strictly as an **advisory beta** metric beside the WCAG 2.2 ratio, always showing its signed polarity (`Lc +72` / `Lc -64`), and never counts as a blocking failure.
   - The **Themer UI**, exports, and documentation never claim "WCAG 3 Compliant" and never use Myndex trademarks or logos.

## Consequences

- `packages/themer` adds zero runtime dependencies, preserves strict Apache-2.0 license cleanliness, and avoids AGPL-3.0 contagion.
- If the pending patent (`US 2023/0316596 A1`) issues on terms incompatible with Apache-2.0 distribution, or if W3C WCAG 3 adopts a different contrast algorithm, removing or swapping the isolated APCA module and its advisory column leaves normative WCAG 2.2 contrast checking, Auto-Fix, and exported **Themes** completely unaffected.
- Unit tests pin the clean-room math against the published `0.0.98G-4g` reference vectors (`#000/#fff → +106.04`, `#fff/#000 → -107.88`, `#888/#fff → +63.06`, `#fff/#888 → -68.54`, `#123/#def → +91.67`, `#def/#123 → -93.07`) without importing third-party APCA packages.

## Considered Options

- **Depending on npm `apca-w3`**: rejected due to ASF Category X license incompatibility and AGPL-3.0 `colorparsley` transitive dependency.
- **Using `culori.wcagLuminance()` inside APCA**: rejected because WCAG 2.x uses piecewise sRGB linearization (`0.03928` / `0.04045` threshold), whereas APCA `0.0.98G-4g` specifies a pure `2.4` power-law transfer function; substituting WCAG luminance drifts dark-mode `Lc` values by several points.
- **Making APCA the primary pass/fail gate or dropping WCAG 2.2**: rejected because WCAG 2.2 is the legally binding accessibility standard (EAA, ADA, Section 508) and APCA remains non-normative with a pending patent disclosure.
- **Omitting APCA altogether**: rejected because WCAG 2.2 fails to catch washed-out dark-mode secondary text (`muted-foreground` on dark `card`) that signed APCA `Lc` flags immediately as an advisory signal for **Theme** authors.
