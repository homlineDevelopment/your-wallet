GATE: OPEN 22 (round 3 of 3)

# Dashboard cleanup review � 22 December 2026

Preserved the homepage green palette, existing logo and Funnel Display / Funnel Sans. This is an authenticated personal finance application, with literal labels and the existing create/open-wallet action. No business facts, financial balances, new brand names, stock photography, external assets, shaders, scenes or scroll effects were introduced. The compact application layout takes precedence over the skill's marketing hero and screen-height recipes.

## Changes

- Removed the repeated wallet facts strip, directory subtitle and estimated-age explanation from the overview. Age remains available to the existing wallet-creation form.
- Replaced the tall planning rail with two compact links below the wallets.
- Added the create-wallet action directly to the empty state and reduced visual spacing.
- Bounded directory width, simplified sidebar copy and tightened navigation. Mobile keeps single-column links, full-width empty-state creation and bottom navigation.

## Validation and limits

Production build and targeted ESLint passed; 12 existing navigation, performance and signup/deletion checks passed. No API, SQL, auth or financial mutation logic changed.

Visual previews render the actual MyBanks, BankHeader, PlanningNavigation and Brand components with current CSS and local self-hosted fonts. Router, auth/provider boundaries and dialogs are mocked in an ignored local harness. The preview checks layout, not real authenticated navigation, notifications or form submissions. The populated Personal wallet is a local fixture only. No production records were created.

The skill's quick browser gate checked 1440 and 390, with a 320px narrow pass and 1280/1152/1024/896/768 sweep. No overflow, collision or tap-size findings were reported. Full interaction, reduced-motion and form browser walks were not run by the quick gate; existing CSS retains reduced-motion handling.

The skill screenshot tool omits fixed controls in stitched full-page images; those images cannot independently establish bottom navigation placement.

## Open marketing-layout findings

These are reported openly rather than hidden or changed to promotional page layouts. The application has a visible h1 and create button; the checker uses marketing-hero heuristics. Sidebar content occupies its own rail; the directory uses equal inner gutters within a bounded content area. Natural-height wallet and planning regions intentionally share the screen.

- **hero-fill** (1440, 390), main#dashboard-content > div:nth-of-type(2) > section "Wallet directory": the next section shows on the first screen: it starts at 247px on a 900px screen (the hero ends at 219px)
- **nav** (1440), div.flex.min-h-dvh > header > div:nth-of-type(1) > a.inline-flex.shrink-0 "Pockwall": "Pockwall" sits outside the nav bar div.dashboard > div.flex.min-h-dvh > header (232-1440px)
- **nav** (1440), div.flex.min-h-dvh > header > nav > a.inline-flex.min-h-10:nth-of-type(1) "Wallets": "Wallets" sits outside the nav bar div.dashboard > div.flex.min-h-dvh > header (232-1440px)
- **cta** (1440, 390), main#dashboard-content > div:nth-of-type(1): the hero has no button (the nav's does not count)
- **cta** (1440, 390), main#dashboard-content > div:nth-of-type(2) > aside "Plan ahead": the last section before the footer ends with no button
- **copy-headline** (1440), (the page): the page has no visible h1
- **copy-fact** (1440), (the page): the first screen holds no number, price, date, place, platform or genre
- **moment-none** (1440), (the page): a software page (--type) deals no moment: every kind carries one, two on a long page (moments.md)
- **hero-screen** (1440), main#dashboard-content > div:nth-of-type(1) "Your walletsA place for your everyday in": the hero ends at 219px on a 900px screen, 681px above the fold: it ends at the fold, 1px either way (SR-1)
- **hero-screen** (1440), main#dashboard-content > div:nth-of-type(2) "Wallet directoryCreate your first wallet": 653px of the next section shows on the first screen (from 247px on a 900px screen): nothing below the hero shows at load (SR-1)
- **section-height** (1440), div.dashboard > div.flex.min-h-dvh > footer "PockwallINR · Asia/Kolkata": the section is 76px tall (0.1 screens), 825px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2)
- **section-height** (1440), main#dashboard-content > div:nth-of-type(2) "Wallet directoryCreate your first wallet": the section is 452px tall (0.5 screens), 448px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2)
- **one-section** (1440), main#dashboard-content > div:nth-of-type(1) > div > h1 "Your wallets": the screen at scroll 0px (stride 0) shows 84px of section 1 and the heading of section 1 whole and the content of 2 sections, over 24px each beside section 2: a screen shows one section (another may peek 8px, 24px WARN) (SR-4)
- **container-edges** (1440), div.dashboard > div.flex.min-h-dvh > header "Skip to contentPockwallPersonal financeY": the nav's content runs 12px from the left and 48px from the right (read from its outermost blocks: no .wrap): the page's container starts at 280px; 12 and 48px are not one margin; the margin is 64-120px at 1440px (one container, equal margins, 2px either way) (SR-6)
- **container-edges** (1440), main#dashboard-content > div:nth-of-type(2) "Wallet directoryCreate your first wallet": the content of section 2 runs 324px from the left and 92px from the right (read from its outermost blocks: no .wrap): the page's container starts at 280px; 324 and 92px are not one margin; the margin is 64-120px at 1440px (one container, equal margins, 2px either way) (SR-6)
- **container-edges** (1440), div.dashboard > div.flex.min-h-dvh > footer "PockwallINR · Asia/Kolkata": the content of section 3 runs 280px from the left and 48px from the right (read from its outermost blocks: no .wrap): 280 and 48px are not one margin; the margin is 64-120px at 1440px (one container, equal margins, 2px either way) (SR-6)
- **container-edges** (1440), div.dashboard "Skip to contentPockwallPersonal financeY": a <div> at the top of the page, outside header.nav, main, footer.closing and nav.actionbar (SR-6)
- **container-edges** (1440), main#dashboard-content > div:nth-of-type(1) "Your walletsA place for your everyday in": the section needs exactly one in-flow child .wrap (it has 1 in-flow child, 0 .wrap) (and 2 more like it: "Wallet directoryCreate y", "PockwallINR · Asia/Kolka") (SR-6)
- **container-edges** (1440), div.dashboard > div.flex.min-h-dvh > header > a "Skip to content": a box runs 12-150px, outside the container lines of the nav at 280-1392px: full width is for background layers and grounds only (SR-6)
- **container-edges** (1440), div.flex.min-h-dvh > header > nav > a.inline-flex.min-h-10:nth-of-type(1) "WalletsWallets": "WalletsWallets" runs 16-216px, outside the container lines of the nav at 280-1392px: full width is for background layers and grounds only (and 14 more like it: "Savings goalsGoals", "PaymentsPayments", "AccountAccount") (SR-6)
- **container-edges** (1440), main#dashboard-content > div:nth-of-type(1) > div > h1 "Your wallets": the h1 starts 44px right of the container's left: every h1 and h2 starts on it, 2px either way (SR-6)
- **container** (1440, 390), page: no .wrap

## Existing waiver

- focus-ring, .app-input:focus, .app-input:focus-visible: Existing shared TextField wrappers supply the visible focus-within border and ring. The static stylesheet check cannot follow the wrapper; the dashboard also supplies its own focus-visible outline.

4 gate warnings retained. Copy-action and heading heuristics target a marketing page; page/share metadata warnings refer to the local preview document. The deployed dashboard retains its own metadata and noindex settings.

No owner-supplied artwork, stand-in forms or canonical-domain change is required. The existing live URL remains https://your-wallet-amdg.vercel.app.

## Final visual and performance audit

Reviewed screenshot previews at 1440, 1024, 820, 768 and 390px, plus a populated wallet at 390px. The first desktop/empty-phone previews used a system fallback font; later previews and gate runs used the bundled Funnel fonts. No runtime dependencies were added.

The skill perf audit ran on the static preview at 1440 and 390. It reported zero layout shift, broken requests, long tasks or blocking time. It failed transfer size at both widths (about 3.7 MiB measured) because the isolated preview embeds font files, the full original logo and compiled CSS directly in its HTML. The oversized-logo warning is also from that unoptimized local fixture. These preview bytes are not shipped in the application: Next retains its existing font/CSS delivery and optimized Image component. This fixture audit is not a production performance pass and cannot measure authenticated login or API latency.

The application production build passed and Vercel deployment c48889c completed successfully. No Supabase migration is needed.
