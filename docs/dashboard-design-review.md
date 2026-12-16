GATE: OPEN 30 (rounds used up)

# Dashboard design review

Used design-taste-frontend 2.5.1 for the authenticated user dashboard. The marketing-page gate remains open; this is not a full gate pass. The three rounds were run without modifying or hiding any kit checks.

## Direction and scope

Software / personal finance. Dealt palette: blue-black-cornflower (#0a0d14, #131824, #e9edf3, #5ab9fc). Its neutral ground keeps financial records prominent, with blue reserved for actions. Funnel Display and Funnel Sans are self-hosted through Next fonts; tabular Funnel Sans replaces an additional mono font after the first performance audit. Sharp 4/6/8 radius family, fixed desktop sidebar, existing mobile bottom navigation, compact wallet directory and real authenticated records.

Voice: technical-dry; literal wallets, income, expenses, goals and due dates. No marketing slogans, invented balances, third-party artwork, customer claims, assumed business facts or stand-in contact forms. Existing real forms, RLS and session checks remain active.

No photos, shader, WebGL, continuous animation, marketing hero, static export, or extra database requests were added. Native CSS provides a 180ms heading entrance, 2px card hover lift and button hover feedback; reduced motion disables these. The global installed skill was not modified.

## Verification

- Navigation and performance tests: 10 passed. Lint and production build passed.
- Skill perf audit at 1440 and 390: zero failures; zero layout shift; no broken requests; about 70.4 KiB fonts in four files, about 84.1 KiB CSS and 6.9 KiB images.
- Performance warnings retained: inherited parent font makes three families, existing parsed JS about 541 KiB, and busy-host timing. Local CPU LCP medians were about 644/660ms; these are not production network or login promises.
- Gate browser audit at 1440 and 390 plus its narrow/sweep passes: no off-viewport, collision, tap-size, unnamed-control, field-label, heading-order, contrast or link failures were reported.
- The gate uses quick browser checks. It does not prove every form submission or every financial calculation. Existing protected operations and their tests remain unchanged.
- Additional responsive screenshots and any tool limitations are listed below.

## Waiver

- focus-ring: Existing shared TextField wrappers supply the visible focus-within border and ring. The static stylesheet check cannot follow the wrapper; the dashboard also supplies its own focus-visible outline.

## Open gate findings

1. **hero-fill** (1440): the next section shows on the first screen: it starts at 316px on a 900px screen (the hero ends at 262px)
   - Location: `main#dashboard-content > div:nth-of-type(2) "3 wallets INR Indian Rupee Personal reco"`
   - Retained because: Compact wallet actions and records share the first screen; a full-screen marketing hero would obstruct the requested daily workflow.
2. **flush** (1440, 390): its last line sits 0px above the lower edge of section, where the ground changes to aside
   - Location: `div:nth-of-type(3) > section > div:nth-of-type(2) > article.card:nth-of-type(3) "Family savings Created 16 Dec 2026 Open "`
   - Retained because: These are content-aligned sibling dashboard regions on the same page ground, not full-screen sections changing background.
3. **flush** (1440): its first line sits 0px under the top edge of aside, where the ground changes
   - Location: `h2#quick-access-title "Planning tools"`
   - Retained because: These are content-aligned sibling dashboard regions on the same page ground, not full-screen sections changing background.
4. **nav** (1440): "Your Wallet" sits outside the nav bar div.O77rTW_dashboard.wr9hRG_variable > div.flex.min-h-dvh > header (232-1440px)
   - Location: `div.flex.min-h-dvh > header > div:nth-of-type(1) > a.inline-flex.shrink-0 "Your Wallet"`
   - Retained because: Desktop navigation is a persistent left sidebar. The account link deliberately has a name and email on two lines.
5. **nav** (1440): "Wallets" sits outside the nav bar div.O77rTW_dashboard.wr9hRG_variable > div.flex.min-h-dvh > header (232-1440px)
   - Location: `div.flex.min-h-dvh > header > nav > a.inline-flex.min-h-10:nth-of-type(1) "Wallets"`
   - Retained because: Desktop navigation is a persistent left sidebar. The account link deliberately has a name and email on two lines.
6. **nav** (1440): nav link wraps to a second line
   - Location: `header > div:nth-of-type(2) > div > a:nth-of-type(1) "D Dashboard Review temporary-test-account"`
   - Retained because: Desktop navigation is a persistent left sidebar. The account link deliberately has a name and email on two lines.
7. **cta** (1440, 390): the hero has no button (the nav's does not count)
   - Location: `main#dashboard-content > div:nth-of-type(1)`
   - Retained because: The actual Create Wallet button and planning links are present. There is no closing marketing CTA.
8. **cta** (1440, 390): the last section before the footer ends with no button
   - Location: `main#dashboard-content > div:nth-of-type(3) > aside "Planning tools"`
   - Retained because: The actual Create Wallet button and planning links are present. There is no closing marketing CTA.
9. **copy-headline** (1440): the page has no visible h1
   - Location: `(the page)`
   - Retained because: The Your wallets h1 is present in the actual DOM and screenshots; this marketing-hero heuristic does not recognise the app structure.
10. **copy-fact** (1440): the first screen holds no number, price, date, place, platform or genre
   - Location: `(the page)`
   - Retained because: The authenticated wallet count, INR currency and creation dates are visible; there are no invented proof figures.
11. **moment-none** (1440): a software page (--type) deals no moment: every kind carries one, two on a long page (moments.md)
   - Location: `(the page)`
   - Retained because: A full-screen scroll moment or continuous effect would add distraction and cost to the fast everyday dashboard the user requested.
12. **hero-screen** (1440): the hero ends at 262px on a 900px screen, 638px above the fold: it ends at the fold, 1px either way (SR-1)
   - Location: `main#dashboard-content > div:nth-of-type(1) "Personal finance / WalletsYour wallets.R"`
   - Retained because: This authenticated application has natural content heights, not a promotional hero.
13. **hero-screen** (1440): 606px of the next section shows on the first screen (from 294px on a 900px screen): nothing below the hero shows at load (SR-1)
   - Location: `main#dashboard-content > div:nth-of-type(2) "3 walletsINRIndian RupeePersonal records"`
   - Retained because: This authenticated application has natural content heights, not a promotional hero.
14. **section-height** (1440): the section is 63px tall (0.1 screens), 837px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2)
   - Location: `main#dashboard-content > div:nth-of-type(2) "3 walletsINRIndian RupeePersonal records"`
   - Retained because: Dashboard regions and footers grow with user data rather than being forced to one or two viewport heights.
15. **section-height** (1440): the section is 76px tall (0.1 screens), 825px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2)
   - Location: `div.O77rTW_dashboard.wr9hRG_variable > div.flex.min-h-dvh > footer "Your WalletINR · Asia/Kolkata"`
   - Retained because: Dashboard regions and footers grow with user data rather than being forced to one or two viewport heights.
16. **section-air** (1440): 63px of air between the content of these two sections: 128-480px (64-600px WARN) (SR-3)
   - Location: `main#dashboard-content > div:nth-of-type(2) / main#dashboard-content > div:nth-of-type(3)`
   - Retained because: Compact spacing deliberately keeps records and actions visible together.
17. **section-air** (1440): the content fills 28.5% of the section's height (18 of 63px): 55% or more (40% WARN) (SR-3)
   - Location: `main#dashboard-content > div:nth-of-type(2) "3 walletsINRIndian RupeePersonal records"`
   - Retained because: Compact spacing deliberately keeps records and actions visible together.
18. **one-section** (1440): the screen at scroll 0px (stride 0) shows 125px of section 1 and the heading of section 1 whole and the content of 2 sections, over 24px each beside section 3: a screen shows one section (another may peek 8px, 24px WARN) (SR-4)
   - Location: `main#dashboard-content > div:nth-of-type(1) > div > h1 "Your wallets."`
   - Retained because: The page is an application workspace with sibling regions, not a sequence of promotional screens.
19. **one-section** (1440): the screen at scroll 284px (the top of section 2) shows 76px of section 4 beside section 3: a screen shows one section (another may peek 8px, 24px WARN) (SR-4)
   - Location: `div.O77rTW_dashboard.wr9hRG_variable > div.flex.min-h-dvh > footer "Your WalletINR · Asia/Kolkata"`
   - Retained because: The page is an application workspace with sibling regions, not a sequence of promotional screens.
20. **one-heading** (1440): the section holds 2 h2 headings: one per section, first in its .wrap (SR-5)
   - Location: `h2#quick-access-title "Planning tools"`
   - Retained because: Wallet directory and Planning tools are independently labelled sibling regions.
21. **container-edges** (1440): the nav's content runs 12px from the left and 48px from the right (read from its outermost blocks: no .wrap): the page's container starts at 280px; 12 and 48px are not one margin; the margin is 64-120px at 1440px (one container, equal margins, 2px either way) (SR-6)
   - Location: `div.O77rTW_dashboard.wr9hRG_variable > div.flex.min-h-dvh > header "Skip to contentYour WalletPersonal finan"`
   - Retained because: Content uses equal gutters inside the available workspace; the left sidebar occupies its own 232px. The skip link is intentionally outside the ordinary content flow.
22. **container-edges** (1440): the content of section 1 runs 280px from the left and 48px from the right (read from its outermost blocks: no .wrap): 280 and 48px are not one margin; the margin is 64-120px at 1440px (one container, equal margins, 2px either way) (and 2 more like it: "Wallet directoryIncome &", "Your WalletINR · Asia/Ko") (SR-6)
   - Location: `main#dashboard-content > div:nth-of-type(1) "Personal finance / WalletsYour wallets.R"`
   - Retained because: Content uses equal gutters inside the available workspace; the left sidebar occupies its own 232px. The skip link is intentionally outside the ordinary content flow.
23. **container-edges** (1440): a <div> at the top of the page, outside header.nav, main, footer.closing and nav.actionbar (SR-6)
   - Location: `div.O77rTW_dashboard.wr9hRG_variable "Skip to contentYour WalletPersonal finan"`
   - Retained because: Content uses equal gutters inside the available workspace; the left sidebar occupies its own 232px. The skip link is intentionally outside the ordinary content flow.
24. **container-edges** (1440): a box runs 12-150px, outside the container lines of the nav at 280-1392px: full width is for background layers and grounds only (SR-6)
   - Location: `div.O77rTW_dashboard.wr9hRG_variable > div.flex.min-h-dvh > header > a "Skip to content"`
   - Retained because: Content uses equal gutters inside the available workspace; the left sidebar occupies its own 232px. The skip link is intentionally outside the ordinary content flow.
25. **container-edges** (1440): "WalletsWallets" runs 16-216px, outside the container lines of the nav at 280-1392px: full width is for background layers and grounds only (and 16 more like it: "Savings goalsGoals", "PaymentsPayments", "AccountAccount") (SR-6)
   - Location: `div.flex.min-h-dvh > header > nav > a.inline-flex.min-h-10:nth-of-type(1) "WalletsWallets"`
   - Retained because: Content uses equal gutters inside the available workspace; the left sidebar occupies its own 232px. The skip link is intentionally outside the ordinary content flow.
26. **container-edges** (1440): the h2 starts 832px right of the container's left: every h1 and h2 starts on it, 2px either way (SR-6)
   - Location: `h2#quick-access-title "Planning tools"`
   - Retained because: Content uses equal gutters inside the available workspace; the left sidebar occupies its own 232px. The skip link is intentionally outside the ordinary content flow.
27. **container-edges** (1440): a box over half the container wide runs 280-1080px, not on the container's lines at 280-1392px (and 2 more like it: "Everyday spendingCreated", "Family savingsCreated 16") (SR-6)
   - Location: `div:nth-of-type(3) > section > div:nth-of-type(2) > article.card:nth-of-type(1) "Travel fundCreated 16 Dec 2026Open walle"`
   - Retained because: Content uses equal gutters inside the available workspace; the left sidebar occupies its own 232px. The skip link is intentionally outside the ordinary content flow.
28. **hero-fill** (390): the next section shows on the first screen: it starts at 344px on a 844px screen (the hero ends at 320px)
   - Location: `main#dashboard-content > div:nth-of-type(2) "3 wallets INR Indian Rupee"`
   - Retained because: Compact wallet actions and records share the first screen; a full-screen marketing hero would obstruct the requested daily workflow.
29. **flush** (390): its button sits 0px above the lower edge of div:nth-of-type(1), where the ground changes to div:nth-of-type(2)
   - Location: `main#dashboard-content > div:nth-of-type(1) > button.btn-primary "Create Wallet"`
   - Retained because: These are content-aligned sibling dashboard regions on the same page ground, not full-screen sections changing background.
30. **container** (1440, 390): no .wrap
   - Location: `page`
   - Retained because: The app uses its existing Next.js component structure and scoped CSS instead of the marketing kit .wrap scaffold.

## Gate warnings retained

- cut-text: shortened with an ellipsis
- copy-actions: the main action "Create Wallet" does not read word for word the same in the nav or hero and the closing section
- heading-scale: the page has no visible h1
- section-gaps: the sections overlap by 589px
- one-screen: 1 section is shorter than the screen, so the next one's heading or picture shows with it: "Wallet directory" is 589px of the 900px under the nav, and "Planning tools" shows below it
- share-meta: the head lacks og:title, og:description, og:image, twitter:card: a shared link shows no picture or title of its own
- fade-cut: a line of div fades out under its edge ("Created 16 Dec 2026"): drawn at a fraction of #a0a8b8 on #131824, half-erased

The account email is truncated in the header to protect layout; the account view shows the identity. The heading-scale and screen-gap warnings come from the marketing layout model. Copy action counts include working application navigation. No copy-lint warning requires an invented fact.

## Additional layout-tool limitation

The standalone layout checker with --shots failed with `Cannot read properties of undefined (reading map)` on this application DOM. It did not complete its five-width screenshot audit; this is reported as not checked, not as a pass. The skill screenshot renderer and gate audits ran separately. No kit files or application markup were changed to hide this error.


## Responsive visual review

The skill screenshot renderer completed the wallet directory at 1440, 1024, 820, 768 and 390 widths. The supplied standalone layout checker could not complete its screenshot audit as described above; screenshots were reviewed directly. The gate independently walked 320px. Local screenshots are in `.taste-skill/shots/` and are excluded from Git.

No business fact, name, price, contact detail or financial balance was invented for the product. Temporary QA wallets and ledger entries belong only to the disposable test account and are removed after review. The existing logo is the only artwork. No assets are required from the owner. Existing real application forms keep their real authenticated endpoints; no `.example` contact form is introduced. The existing live domain is https://your-wallet-amdg.vercel.app; private dashboard routes are marked noindex rather than advertised as canonical marketing pages.
