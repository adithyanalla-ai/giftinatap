# Accessibility audit

Target: WCAG 2.2 AA where applicable. Automated results are not a compliance claim.

## Automated (axe-core, tags wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa)
Run by `tests/e2e-polish.js` on the production build:
- 14 app routes (home, studio, dashboard, account, checkout/orders/share demos, admin demo, privacy, contact, refunds, unavailable recipient, publish) at desktop widths.
- All 12 templates at 390 px in four states each (gate closed, opened, mid-scroll, end).

## Violations found and fixed this phase
- Low contrast: `text-charcoal` at 55 to 74% alpha and `text-plum` at 60 to 74% alpha raised; a dimmed state in Will You Be Mine; low-opacity "Tap to reveal" hint; RSVP choice and submit buttons on gold accents (now dark button, ringed in the accent).
- `label-content-name-mismatch`: photo buttons (visible caption and "Sample art" text were missing from the name), polaroid flip buttons, scrapbook cover, secret seal, proposal gate.
- `aria-hidden-focus`: scrapbook pages hidden with `aria-hidden` while focusable (now `inert`).
- `scrollable-region-focusable`: the card screenshot carousel is keyboard focusable.

## Manual and scripted checks
Keyboard: hero gift (Enter), lantern (Enter), balloon (Space), final envelope (Enter) and its call to action; native `<dialog>` Quick Preview closes with Escape and returns focus to its opener; one `<h1>` on the homepage; touch targets of at least 24 px on home, dashboard, sign-in and checkout; reduced motion removes camera and depth transforms.

## Not verified / limitations
No screen-reader (NVDA, VoiceOver, TalkBack) testing; no real-device testing; contrast on imagery under text relies on axe's sampling; focus order in every template mechanism has not been walked by a person; automated tools catch only a part of WCAG. A manual audit by an accessibility specialist is recommended before launch.
