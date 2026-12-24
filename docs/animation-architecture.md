# Animation architecture, v5

The existing system (see `animation-system.md`) is kept: CSS-variable scroll engine (`src/components/scroll`), `useScene` phases, and `motion` only where already used. GSAP was **not** added: nothing in v5 needed it, and the repo deliberately avoids the dependency.

## Scene state
`useScene` exposes `closed -> anticipating -> opening -> revealed` with `start`, `skip`, `replay`. The brief's 7-state model maps as: idle=closed, anticipating, opening, revealing=opening (late), revealed, returning/completed=replay. The extra names were **not** added as separate states.

## Patterns introduced
- **Layered stage** (`.v5-stage`, `.v5-layer`): perspective container, absolutely stacked images that share one canvas so layers register exactly. Chest: base, glow (screen blend), lid (`rotateX` about 9.6%).
- **Lantern lifecycle** (Under the Stars): each lantern is `idle -> lighting (320 ms) -> flying (3 s) -> gone`. Three nested elements own separate transforms (`.lantern-flight` position/scale, `.lantern-bob` idle float, `.lantern-body` glow) so animations never fight over `transform`. Slots and flight vectors are constants (no randomness), taps on a non-idle lantern are ignored, and decorative layers are `pointer-events:none`. Messages appear in a fixed panel, so nothing overlaps or jumps.
- **Book spread**: `BookSpread` shows two pages on >= 900 px and one on phones; a paper leaf rotates over the spine (`book-turn-next/prev`, 0.9 s); content swaps at the end of the turn.
- **Curtains**: two panels translate and compress (`scaleX .55`) over 1.9 s.
- **Camera push-in**: `WeddingEntrance zoom` (1.32 for Sacred).
- **Backdrop** component: fixed environment plus colour veil for contrast.

## Reduced motion
`usePrefersReducedMotion` short-circuits transitions (lantern jumps straight to revealed, curtains open instantly, page turn is instant). CSS `prefers-reduced-motion` blocks disable the keyframes.

## Known gaps
No per-frame performance profiling of the lantern flight was done beyond visual film strips.
