# PhiTrust R3 — Domistika contract adoption

## Provenance and baseline

The standalone validator is copied byte-for-byte from Auralith369 at commit `e60a2ce10da7ae298447053a2eab7cebc9965316`, path `scripts/phitrust/validate-webmcp.mjs` (Git blob `9772aa84e6e11c21653f4ee6b6fe3984cb7dc70ed`). Do not independently fork the profile without tracking its version. This pilot uses actual factory output, not a generic fake registry.

Before changes, the profile returned FAIL for 13 tools with 107 metadata findings: 5 missing required arrays, 39 missing boolean hints and 63 missing descriptions. This is an internal contract baseline, not an external rating.

## Changes

- Describe all tool parameters, including nested points and recipe strokes; add explicit optional required arrays without changing the existing callbacks or accepted argument types.
- Declare read-only, destructive, idempotent, open-world, untrusted and consequential hints per tool. A mixed preview/render tool is classified by its possible render path; eraser, clear/replace, and commands that can alter art are treated conservatively. Setting a color or role replaces local state and is not claimed additive. Untrusted outputs are classified conservatively.
- Transfer stores/replaces a local bridge payload and opens Auralith on success; command execution can route to the same bridge and exports. Both are flagged as open-world-capable conservatively because they can initiate browser actions beyond the current workspace. This does not authorize new network calls.
- Preserve 13 named tools, SDK paths, drawing bounds, transfer hash verification and existing execution behavior.

Run `npm run trust:check --silent` to emit a metadata-only PASS/FAIL receipt and digest. The standard `npm run check` now includes the validator and focused tests. No tools are executed by the validator; existing v0929 compatibility tests use a fake SDK. Full CI also builds the project.

## Focused verification

After changes, the local shared profile returned PASS, 13 tools, 0 findings, metadata digest `sha256:798cbb6101505c3f5d727512856092122fac5df46310dcd8504e4a91658dcf96`. Existing `node tests/v0929-static.mjs`, syntax check, and all 3 new targeted tests passed. Full repository check/build remains a CI gate.

## Limits

Native WebMCP may not consume MCP-specific hints. No claim of runtime permission enforcement, complete security review, external score, or UI parity. This profile checks a defined metadata subset, not all JSON Schema syntax. Reassessment of an independent directory requires a fresh observation by its operator.
