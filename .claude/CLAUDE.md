# Zeller Industries site

Static Italian landing site (`lang="it"`), no framework, built with `@minimaz/sitekit`. JS is limited to the contact form handler and `nav.ts` (closes the mobile menu on Escape or an outside tap), both in `src/scripts/`, and the error page script (`src/pages/error/script.ts`), all TypeScript.

## Commands

This site is the template for the other `websites/` sites' lint scripts and configs. `lint:css` runs stylelint on `src/styles` only, and `lint:spelling` runs cspell with it/en.

```bash
npx minimaz validate --path=<file>   # minimaz's own validator for one file
```

```bash
pnpm run verify       # everything below, plus format:check and lint: run before committing
pnpm run layout       # write scripts/layout/*.html into every page (layout:check only reports)
pnpm run sitemap      # date changed pages, report missing ones (sitemap:check only reports)
pnpm run check:pages  # build, then every sitemap page in the installed Chrome
pnpm run icons        # rebuild the icon font subset
```

**Shared blocks** are opt-in: a page wraps the spot in `<!-- block: name -->` and `<!-- /block -->`, `scripts/layout/name.html` fills it on `pnpm run layout`, and the current-page marks are applied. A variant is another file (`header-referral.html`); a page without markers keeps its own markup. Edit a block in its file, not between the markers.

`scripts/check-pages.mjs` and `scripts/lint-links.mjs` share `scripts/serve-dist.mjs`, which runs `mz serve` on their own port from a temporary copy of the config, and refuses to run if the port is taken.

## Architecture

**Build tool**: `@minimaz/sitekit` (`mz`), configured in `minimaz.config.json`. It maps `src/pages`, `scripts`, `styles` and `public` into the output root, bundles and minifies CSS/HTML/JS, and writes `dist/`. Subfolders survive (`src/pages/linkinbio/linkinbio.css` is served as `/linkinbio/linkinbio.css`). `bootstrap-icons` fonts come in via `input.externals`, with paths rewritten by `output.replace`, which also holds the `__TOKEN__` placeholders pages write instead of repeated literals: site URL (so canonical and hreflang URLs are `__SITE_URL__/...`), bare domain, email, WhatsApp, each social link, store and VAT number. Add or change those values only in the config. `robots.txt`, `sitemap.xml`, `llms.txt` and `security.txt` are copied raw, so they stay literal.

**Page → CSS wiring**: `src/style.css` is the single bundle entry. It `@import`s every file in `src/styles/` in a fixed order (tokens and base first: `root`, `fonts`, `reset`, `typography`, `layout`, `accessibility`, `base`; then components, including `items.css` (plain content items, the `.item` pattern) and `services.css` (services overview rows) after `tiles.css`; `link-list.css` (ruled link rows) after `buttons.css`; `prefers.css` after `header.css`; `responsive.css` last). A new stylesheet in `src/styles/` has no effect until it is added there, and order matters for overrides. Top-level pages link only `/style.css`. Section pages add their own stylesheet next to them: `legal/legal.css`, `referral/referral.css`, `error/error.css`, `linkinbio/linkinbio.css`. These sit outside the import chain and are linked directly in each page's `<head>`.

**Pages** (`src/pages/`): `index.html` (landing: hero with the process panel, services, reusable bases, closing CTA; no customers or client proof anywhere on the site for now), `services/index.html` (overview) plus seven detail pages `services/{software-development,consulting,maintenance-and-support,research-and-development,training,automation,creator-support}.html`, `business/index.html` (`/business`, B2B), `personal/index.html` (`/personal`, B2C and creators), `faq/index.html` (`/faq`), all three linked from every footer, `work/index.html` (`/work`), `about/index.html` (`/about`), `contact/index.html` (`/contact`, static info, no form), `form/index.html` (`/form`, the contact form), `linkinbio/index.html`, `legal/{privacy,terms,cookie}`, `referral/{index,terms}` and `error/index.html` (+ `script.ts`, which maps HTTP status codes to Italian messages).

- Header nav: `Servizi`, `Lavori`, `Azienda`, then `Contatti` (`/contact`) as `.btn.secondary`. A link to the current page (header, bottom bar, footer, logo) has no `href` and carries `aria-current="page"`; `Servizi` on `/services/*` stays a link with `aria-current="true"`. Keep this when copying header or footer markup. `/form` and `legal/*` mark nothing.
- The seven `services/` detail pages share one template (header, hero, `Cosa include` list, `Come lavoriamo` 5-step process, closing CTA, footer). To add one, copy the closest existing file, and keep the five `Come lavoriamo` steps identical across pages (and on the home and overview). Also add it to `sitemap.xml`, `llms.txt`, the overview and home service lists, the footer on every page, the `form/index.html` subject select and the `index.html` JSON-LD `OfferCatalog`.
- `work/` and `about/` are built from `.item` blocks (`items.css`), not cards. A `.card` is for the hero process panel and the referral page.
- Stacked link lists (`/linkinbio`, the `/contact` socials) use `ul.link-list` > `a.link-row` (icon, label, `link-arrow`: `arrow-up-right` for external links, `arrow-right` for internal), with an optional `.primary` row. Don't build them from `.btn` with a `.tile` icon inside (double borders).
- `main` has no minimum height: `body` is a `100dvh` flex column and `main` has `flex: 1`, so short pages keep the footer at the bottom without an empty band. Don't reintroduce `min-height` on `main`.
- Top-level and `services/` pages use the standard `#site-header`/`#site-footer` markup (copy from `contact/index.html`). `referral/*` adds a `Referral` header item; header and footer are otherwise identical on every page. Main pages (`/`, `/services` and its detail pages, `/work`, `/about`, `/contact`) carry the mobile bottom bar (`Servizi` marked current on `services/*`); scoped pages (`/form`, `referral/*`, `legal/*`, `linkinbio`, `error`) don't.

**Design tokens**: all colors, spacing, font sizes, radii, shadows and transitions are CSS custom properties in `src/styles/root.css`, on a golden-ratio scale (`--ratio`). Names are `--color-*`, `--spacing-*`, `--font-size-*`, `--radius-*`, `--shadow-*`, `--transition-fast`/`--transition-base`, `--ease`, with a few `--clr-*` leftovers; read `root.css` for the current set. `root.css` sets `color-scheme: dark`, and `src/styles/prefers.css` overrides the same properties under `prefers-color-scheme: light`, `prefers-contrast: more` and `prefers-reduced-motion: reduce`, so the site is adaptive, not dark-only. The look is minimal brutalism: near-black ground, cream text, orange (`--color-primary`) as the accent, and all radii 0 except `--radius-pill`. Structure comes from `--rule` (2px cream), `--rule-thin`, `--shadow-hard` (hard offset, no blur), `--shadow-accent` and `--color-text-on-primary` (text on orange).

**Contact form** (`form/index.html` + `src/scripts/form.ts`): 24h resubmission lock. All limits live in `CONFIG` in `form-types.ts`. There is no local API route. The function stores messages in Google Sheets; it is planned to move to the Eve API, and that change must also update the CSP `connect-src` and the recipients list in `legal/privacy.html`. `form.ts` imports `form-types.ts`, `form-validators.ts` and `form-utils.ts`; everything DOM-coupled stays in `form.ts` as one closure with early returns for pages without the form. The submit button is a `.btn.primary` (no separate button styles in `forms.css`) and is `aria-disabled`, never `disabled`: a disabled button can't fire `submit`, so the errors and the "fix the errors" message would never show. `handleSubmit` validates before the fill-time bot check, so an early press on an empty form shows errors instead of a fake success.

**Gotcha**: sitekit emits one ES module per file under `src/scripts/` (no concatenation), so `dist/form.js` imports `./form-types.js`, `./form-validators.js` and `./form-utils.js`. They must stay in `dist/`, so don't add them to `input.exclude`. `form/index.html` loads `/form-init.js`. Every page has a meta CSP with no inline scripts allowed (speculation rules and JSON-LD excepted); a new external origin goes into the CSP of each page that loads it (`connect-src` on `/form` holds the Lambda origin).

**Display preferences** (`src/scripts/preferences.ts`, panel in `scripts/layout/footer.html`): theme, contrast and motion choices rewrite the matching media queries, so write preference styles as plain `prefers-*` queries only. Every page loads `/preferences.js` as a classic script first in `<body>` (no `import`/`export` in it), which avoids a flash. The choice is kept in `localStorage`.

**Three contact methods**: phone, WhatsApp and the form (`__PHONE__`/`__PHONE_URL__`, `__WHATSAPP_URL__`, `/form`; the phone and WhatsApp number are the same). Wherever contact is offered, offer all three; `scripts/layout/contact-methods.html` is the list. The footer email is a legal requirement, not a fourth method.

**Contact CTA convention**: primary contact CTAs link to `/form`, not `mailto:info@zellerindustries.com`. The email address appears only in the page footer (Cloudflare obfuscates it at the edge): never in page bodies, structured data, `llms.txt` or the `/form` `<noscript>` fallback. It must stay published (D.Lgs. 70/2003 art. 7).

**Icons**: the icon rules are in `src/styles/bootstrap-icons.css`. The font is a committed subset (`src/public/fonts/bootstrap-icons.woff2`): after adding an icon run `pnpm run icons`, or it renders blank. Every page preloads the two main fonts, which keeps layout shift at zero.

**Assets**: `src/public/` maps to the output root (favicon, fonts, `assets/`, `robots.txt`, `sitemap.xml`, `llms.txt`, `.well-known/security.txt`). `llms.txt` is a plain-text company summary for LLM crawlers; keep it in sync with `index.html`. `sitemap.xml` is edited by hand: set a page's `<lastmod>` when its content changes. The file uses CRLF line endings and has no final newline, so edit it with a tool that keeps both (`sed -i` strips the CRs).

## CSS & UI/UX conventions

- **Short lists** use `ul.service-list` as a direct child of `.section-inner`, which puts them beside the heading from 1024px. Don't use an `.item-grid` of title-only cells. A single featured project uses `.item-grid.feature`.
- **`__ROBOTS__`** in `minimaz.config.json` feeds the `googlebot` meta on every page and ships to production: keep it `index, follow`. `scripts/robots.mjs` stops the production deploy if a sitemap page is hidden, and hides every page of staging.
- **Tokens only.** Every color, spacing, font size, radius or timing comes from `root.css`. If a value is missing, add the token there. A hardcoded color silently opts out of the light, high-contrast and reduced-motion overrides in `prefers.css`. Add a matching override there when a new color token needs one.
- **Transitions** use `--transition-fast`/`--transition-base` and `--ease`; no new durations or curves per component.
- **Visible copy is for people.** Plain Italian, "noi" and "tu", no third-person company name in answers, no stacked jargon ("scalabili e performanti"). Wording for search engines and AI goes in titles, descriptions, JSON-LD and `llms.txt`; FAQ JSON-LD still matches the visible answer. `h3` is sentence case, `h1`/`h2` uppercase.
- **Motion lives in `motion.css`.** It is mechanical (blocks snap, rules draw; no fades or floating), runs once or answers an action (nothing loops), and sits inside `prefers-reduced-motion: no-preference`.
- **Gate every `:hover` behind `@media (hover: hover) and (pointer: fine)`**, grouped in one block near the bottom of the stylesheet (see `buttons.css`, `items.css`, `header.css`). `:focus-visible` stays ungated, and the global outline from `root.css` is never suppressed without an equivalent visible state.
- **Custom properties inherit downward.** A locally scoped token must be declared on the common ancestor of every selector that reads it (`legal.css` once declared its tokens on a child of `body`, so `body`'s background couldn't see them).
- **One breakpoint (`768px`)** collapses grids to a single column; new layouts degrade the same way.
- **Wrap `auto-fit`/`auto-fill` track minimums in `min(Npx, 100%)`**, as `.grid` in `root.css` does, to avoid horizontal overflow on narrow viewports.
- **Icon badges are square bordered cells** (`.tile`: padding + `--rule` border, no radius). A `clip-path` hexagon was tried and rejected; ask the maintainers before reintroducing hexagon motifs.
- **Deliberate brutalist exception.** This site departs from `ui-colour-surfaces`, `ui-spacing-layout` and the heading-case advice in `ui-typography` (2px cream rules, hard offset shadows, uppercase display headings, an orange closing slab); buttons, contrast, focus and target rules still apply.
- **One state language.** Neutral controls invert on hover (`--color-text` fill, `--color-bg` text) and orange ones darken to `--color-primary-hover`. Focus rings are `--color-focus`, flipping to `--color-bg` only for inset rings on cream (nav and bar cells, burger) and to `--color-text-on-primary` on orange cells or the orange band. Every `.btn` inside `main` casts a hard diagonal shadow in a darker shade, lifts on hover and sinks into it on press (no movement under reduced motion); header and bottom-bar cells stay flat. Neutral controls also fill orange when pressed. Disabled uses the dashed `--border-disabled`, and invalid gets a red border with a thicker start edge.
- **Heading links cover their `.item`** (`items.css`, stretched `::after`), and the focus ring is drawn on the item. Any other link inside an item sits above the cover with `position: relative`.
- **Button states have one home.** A new button is a `.btn` variant in `buttons.css`; don't restyle `button` elements elsewhere. Every pressed state must differ from its hover state.
- **Brand changes need sign-off.** Brand colors, the hexagon mark or the dark palette are design decisions to confirm with the maintainers. Small component tweaks are not.

## Skills

- **claude-in-chrome** — before calling any CSS/layout change done, run `npm run start` and check it in a real browser on `localhost`; stop the server afterwards.
- **design-sync** (`/design-sync`) — pushes or pulls `src/styles/` components against a claude.ai/design project. Not for routine page edits.

## Deployment

`.github/workflows/deploy.yml` also runs on `workflow_dispatch`: **build** (`pnpm install --frozen-lockfile --prod` → `pnpm run build` → checks `dist/index.html` → uploads `dist/`) then **deploy** (rsync of that artifact over SSH to the production server). Self-hosted, not GitHub Pages. Secrets: `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`, `SERVER_USER`, `SERVER_IP`, `SERVER_PATH`. The build runs with `--prod`, so anything the build needs belongs in `dependencies`.

## Scope

@SCOPE.md
