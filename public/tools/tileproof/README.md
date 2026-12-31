# TileProof369 v0.1.0

Original offline discrete edge-symbol equality workbench. Open index.html directly in a modern browser. No installation, account, server, network, telemetry, image generation, pattern generation, image editing, automatic persistence or physical/manufacturing/design certification.

Declare up to 16 tile aliases (uppercase letter first, max16), each with north/east/south/west symbol A-F. Symbols are arbitrary tokens, not colors or materials. Explicitly enter 1..6 by 1..6 rectangular grid of existing tile aliases and clockwise rotations 0/90/180/270 using TILE@rotation, single ASCII space between cells and LF between rows, no surrounding whitespace. Clear with empty text. Grid may be rectangular, not necessarily square. Unknown tiles, malformed symbols, dimensions, duplicate tile additions and invalid rotations refuse; remove references before deleting tile. Editing a tile re-evaluates committed grid only.

Checks: oriented tuple N,E,S,W rotates clockwise 90° to W,N,E,S. Every horizontal internal adjacency tests E of left against W of right; every vertical adjacency tests S of upper against N of lower. Match requires literal symbol equality, no wrap-around or outside-boundary condition. One cell has zero internal checks, not a physical pass.

Symmetry: transform coordinates and oriented edge tuples together for R90/R180/R270, left-right/top-bottom/main-diagonal/anti-diagonal reflection. Compare transformed full finite matrix to original; equality refers only to oriented edge symbols, not tile aliases or colors. Rotation/reflection can change dimensions; differing matrices are DIFFERENT. Empty grid NOT_EVALUATED. No claim of coverage, infinite tiling, manufacturability or physical compatibility. No generated patterns or solver.

CSV all cells/checks/equality results, explicit coordinates and symbol values; formula-safe restricted aliases/symbols. Canonical JSON contains declared tiles/grid, not derived claims. Max64 KiB, strict fatal UTF8 retains BOM for refusal, SHA-256 consistency only, not signature or truth. Invalid/tampered/re-sealed invalid/noncanonical/stale async input refuses before mutation. Valid re-sealed book may be accepted with explicit confirmation. Drafts block export, no auto storage.

Sample: one tile TILE-A N=A E=B S=A W=B, 2×2 all @0, four internal checks match, R180 and two orthogonal reflections equal (3), quarter rotations and diagonal reflections differ. Change one cell to 90° and inspect mismatches. No outside/physical claims.

Node 22+: node --test test.cjs. Browser sample; invalid token/refused grid; apply rotated cell, verify mismatch; draft export refusal, canonical backup, actual selected malformed/BOM File refusal, stale async rejection, restore. Distinct from art shaders, physical geometric/recursive research, craft row charts and mosaic collage tools. Original MIT.
