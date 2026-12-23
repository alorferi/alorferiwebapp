# alorferiwebapp

Library-based social network built with Vue 3, Pinia, Vue Router, Vite and Tailwind CSS 4.

## Library wall posts and locations

The post Place picker puts the original library wall first inside the result list with a small “This library / এই পাঠাগার” suffix, without a separate heading above the controls. It never selects a place automatically. Absolute public image URLs remain intact; missing or failed logos show a visible library icon. “Use current location” opts into nearest-first discovery within 10, 25 or 50 km; names can filter nearby results, and Search all libraries restores ordinary search. Permission denial/unavailable location preserves the draft and selected place. Nearby results use only libraries with published map locations.

Deploy authenticated `POST /api/post-library-locations/search` before these picker clients; no additional migration is required. Device coordinates are sent in the search body only and never saved in posts or client storage. `postLibraryPosting.test.js` covers picker/editor behavior, and `ALORFERI_BROWSER_ONLY=library-locations npm run test:browser -- http://127.0.0.1:8081 /tmp/alorferi-location-ui-results.json` runs English/Bengali checks at desktop/mobile widths using a browser-test Vite server and mocked coordinates.

Create a personal post from the feed, or open a library wall to create an official library post. The editor takes its wall from that entry point and has no destination selector. Editing a post from either the feed or a wall preserves its existing wall, image, engagement and original date.

Every signed-in reader can tag one public library with the **Place / স্থান** control below image upload and preview. Places can be changed or removed without moving the post. The library profile has separate Posts and Tagged posts tabs; tagged content does not imply official publication and full tagged lists require login.

Deploy the backend `2026_12_23_000001_add_library_location_to_posts.php` migration and APIs first. Authorized wall posts follow library privacy, and edits preserve explicit hidden choices. Edits omit `library_id` to preserve the current wall; the compatible API still supports legacy clients. Picker failures retain the draft and place. The browser-only fixtures never ship in production.

Run `npm test`, `npm run lint` and `npm run build`. For focused Chrome checks, start `npm run dev -- --mode browser-test`, then run `ALORFERI_BROWSER_ONLY=library-posts npm run test:browser -- http://127.0.0.1:8080 /tmp/alorferi-library-ui-results.json`. This covers personal/wall creation, wall-preserving edits, bottom placement and Bengali/English labels, draft recovery and the tagged tab at desktop/mobile widths with mocked APIs.

## Post reactions

Posts offer four reactions: 👍 Like, ❤️ Love, 🤗 Care and 😮 Wow. Hover over the reaction action on desktop or press and hold it on mobile web to open the floating picker. The adjacent menu button also opens it with keyboard support. A normal click/tap adds Like when empty or removes the current reaction; choosing another emoji replaces it without changing the total. Escape/outside interaction dismisses the picker, and scrolling cancels a pending touch hold.

Deploy the backend reaction API before the web/Android clients; no new migration is needed. The API keeps existing like routes and `emoji_html_code`, adds `reaction_type`, and returns `meta.total` after writes. Legacy heart codes remain readable. Failed writes preserve the old reaction and count and allow retry.

Run `ALORFERI_BROWSER_ONLY=reactions npm run test:browser -- http://127.0.0.1:8081 /tmp/alorferi-reactions-ui-results.json` against a Vite `--mode browser-test --port 8081` server for the focused hover, touch, keyboard, switching/count and failure/retry checks. APIs are mocked in that runner.

## Manual production deployment

The [Deploy to Production workflow](.github/workflows/deploy.yml) runs only through **Actions → Deploy to Production → Run workflow**, with `master` selected. It uses the protected `production` environment and deploys that exact commit over SSH. An advanced remote branch, dirty server checkout or divergent history stops the deployment.

Configure these variables in the repository's `production` environment:

- `PRODUCTION_SSH_HOST` and `PRODUCTION_SSH_USER`: the production server and deployment account.

Configure these environment secrets: `PRODUCTION_SSH_KEY` and `PRODUCTION_SSH_KNOWN_HOSTS`. The workflow uses port 22 and verifies the supplied host key, matching the backend workflow's SSH setup.

The server needs a clean `master` checkout at `/var/www/html/aflsrc/alorferiwebapp`, GitHub fetch access, the exact Node version in `.nvmrc`, the npm version in `package.json`, PHP, rsync and curl. The document root is fixed to `/var/www/html/aflsrc/alorferiwebapp/dist`; no `PRODUCTION_WEB_ROOT` variable is needed. The SSH account needs write access to the checkout and `dist`. Install the pinned Node/npm versions once before running the workflow. Install/update the [reader PHP adapter and Nginx integration](docs/profile-sharing.md#sharing-on-plssrv) first; the workflow checks that the installed adapter matches this release.

Git commands trust only this deployment checkout through per-command `safe.directory` configuration, supporting an SSH deployment account different from the checkout owner without changing global Git settings. The workflow uses that account's nvm installation, falling back to the checkout owner's nvm installation when needed.

Deployment installs locked dependencies, runs tests/lint, and builds against `https://dash.alorferi.com` in a temporary directory outside the live `dist`. It copies assets before atomically replacing `dist/index.html`, retaining older hashed assets for existing browser sessions. It seeds `.well-known/` and `app-ads.txt` on first deployment and preserves existing copies. Public homepage and entry-asset checks follow publication; a failure restores the previous index, or removes the failed index on first deployment.

Set this root in the `alorferi.com` Nginx HTTPS server block, alongside the existing reader adapter include:

```nginx
root /var/www/html/aflsrc/alorferiwebapp/dist;
include /opt/alorferi-reader/profile-shell.nginx;
```

Install the updated adapter files, replace the server block's existing root directive with the line above, then run `nginx -t` before reloading Nginx. The PHP adapter uses `/var/www/html/aflsrc/alorferibackend` explicitly through `ALORFERI_BACKEND_ROOT`; it does not infer the backend from the document root's parent.

## Run locally

Use Node **26.13.1** and npm **12.2.3**. With nvm:

```sh
nvm install
nvm use
npm install --global npm@12.2.3
npm ci
```

The API origin defaults to `https://dash.alorferi.com`. To override it, set
`VITE_API_BASE_URL` in `.env`. Existing private `.env` files take precedence.
`VUE_APP_API_SERVER_BASE_URL` remains supported as a migration fallback.
API origins are public browser configuration. Never put credentials or client
secrets in frontend environment variables. Only the API origin is explicitly
injected by Vite; unused legacy OAuth client configuration is no longer bundled.

```sh
npm run serve
```

Open http://127.0.0.1:8080. VS Code's **Run app (Vue 3 + Vite + Chrome)** starts
that server and opens the debugger. Ports are strict: stop the server already
using 8080 or choose another port explicitly:

```sh
npm run serve -- --port 8082
```

Project scripts select the exact `.nvmrc` runtime from nvm when an older Node
appears first on PATH. For installation or audit commands in such a shell, use
`node scripts/toolchain.cjs npm ci` or `node scripts/toolchain.cjs npm audit`.
The wrapper does not download or change a system runtime.

## Build and check

```sh
npm run lint
npm test
npm run i18n:report
npm run build
npm run preview
```

The production build is in `dist`; preview uses http://127.0.0.1:4173.
Production hosting must serve `index.html` for application history URLs such as
`/courses` and `/libraries/123`. Serve real missing asset/API requests normally.
Minimum supported browsers: Chrome/Edge 111, Safari 16.4 and Firefox 128.

The full browser regression suite uses isolated Chrome and intercepted API
fixtures. It never submits fixture data to the real API. Start the dedicated
browser-test mode first; its test hooks are excluded from normal builds:

```sh
npm run serve -- --mode browser-test --port 8082
# In another terminal:
npm run test:browser -- http://127.0.0.1:8082 /tmp/alorferi-ui-results.json
```

Set `CHROME_BIN` if Chrome is installed elsewhere. `UI_SMOKE_ONLY=1` skips the
longer authentication scenarios. Production-format browser verification can use
`npm run build -- --mode browser-test --outDir /tmp/alorferi-browser-dist`, then
`npm run preview -- --outDir /tmp/alorferi-browser-dist --port 4174` and the same
browser runner against 4174. Deploy only the normal `npm run build` output.

## Styling and state

Tailwind runs through its Vite plugin. Shared tokens and API-supplied color
safelists are in `src/styles/tailwind.css`; component styles using `@apply`
reference that stylesheet. Shared dialogs use native Vue Teleport and Vue 3
`v-model`; dropdowns and file pickers are in `src/components/ui`.

The 23 native Pinia domain stores live in `src/store`. Components use their
state and actions directly through `$stores`; `$actions` binds the few dynamic
action names used by shared lists and upload dialogs. Vuex and PortalVue are
removed. API calls share `src/api.js`; authentication requests use AbortController.
The interface opens in Bangla unless the user has saved English in this browser.
English and Bengali messages are explicit imports; `i18n:report` checks parity
and literal translation references without the obsolete Vue CLI plugin.

## Docker development

```sh
docker compose up --build
```

The development image uses Node 26.13.1/npm 12.2.3, installs with `npm ci`, and
serves on http://127.0.0.1:8081. Its named volume keeps Linux dependencies separate
from host `node_modules`. After lockfile changes run
`docker compose run --rm vueapp npm ci` and restart the service. The existing
external `alorferiwebapp_default` network must exist; its configured static IP
must be available.

See [the modernization record](docs/modernization.md) for versions, verification,
remaining upstream audit findings and rollback. The earlier
[dependency recovery record](docs/dependency-recovery.md) is historical.

## Email verification

The `/verify-email` screen supports email OTP entry, resend cooldowns, address correction and logout. Signed-in navigation refreshes verification state from `/api/auth/me`; protected API responses with `EMAIL_VERIFICATION_REQUIRED` route to this screen without discarding the login token. Email changes from profile settings also use this screen and preserve the current email until the replacement is verified.

Use the canonical `https://dash.alorferi.com` API origin in production; avoid the legacy hostname redirect for API POST requests. Publish this web client and the updated Android client before enabling the backend's `EMAIL_VERIFICATION_REQUIRED` flag. The backend defaults it to false for staged rollout. Browser tests use intercepted APIs and never send a real SMS/email.

## Verified contact changes

Profile and library editing use `ContactEditor.vue` beside the ordinary form. New email/mobile values stay pending until the code sent to that destination is verified; normal saves omit contact fields and verification timestamps. Verification updates contact state without replacing unsaved name/address drafts. Personal verification refreshes the signed-in user, while library proof updates only library contacts.

Saved verified contacts show a green tick with Verified/যাচাই করা and a Change action. Existing unverified values offer Verify; missing contacts offer Add. Equivalent verified input (email case/outer whitespace or Bangladesh mobile aliases) cannot send another code. The standalone email screen also opens with a verified summary and explicit Change/Cancel actions. Verified status remains through cancellation and reloads from saved channel timestamps.

Requires the backend contact-binding migration and authenticated `/api/auth/{email|mobile}-verification/{send|verify}` and `/api/libraries/{library}/contact-verification/{email|mobile}/{send|verify}` endpoints. Contact proof remains required with the staged mandatory-email flag off. Coordinate web/dashboard/Android releases with the backend; older clients cannot directly change mobile. Keep the account access gate off until all clients are available.

Contact work verified on 2026-12-11: 25 unit/component tests, lint, production build, and fixture API Chrome checks at 390px/1280px covering all four contact edits, wrong codes, draft preservation and ordinary save payloads. No production API writes or real delivery were used.

Verified-tick update on 2026-12-11: 53 tests, lint and production build passed. Chrome component fixtures covered Bengali/English at 390px/1280px, all contact scopes/channels, equivalent-value request suppression, cancel, successful verification and reopening, plus standalone/unverified/missing states.

## Library About

Library About groups identity/counts, introduction, verified contacts, visiting information and secondary details into responsive cards. Direct visits load the requested library with retry and scoped Edit access; the embedded tab retains existing identity/follow/membership controls. Phone/email/web/map links only use their intended destination types, missing coordinates suppress the map, and long descriptions expand without dropping text. Public-link copy has a selectable fallback; QR/logo failures remain readable. Bengali/English layouts were checked at 390px, 768px and 1280px. The 61-test suite, lint and production build passed on 2026-12-11.

## Redesigned editors

Profile and library edit pages share green section cards, responsive fields, a persistent Save/Cancel area and a separate verified-contact panel. Draft guards protect reload/navigation, allow explicit discard, clear after restoring original values and do not block logout/session recovery. Loading/retry, validation focus and duplicate-submit states are explicit. New profile fields use the supported nickname/introduction/address API fields; library saves send editable fields only, with post code inside the flattened address resource.

On 2026-12-11, 32 tests, lint and production build passed. Isolated Chrome checks covered both Bengali and English at 390px/1280px, OTP/error flows, unsaved guards, independent normal saves and preserved drafts. These browser checks used intercepted fixture APIs; no production writes or real delivery were used.

## Public profile links

Guest library and reader previews use the Laravel public endpoints. Links and QR codes use the current public username when available. Older names and ID routes open the same profile and preserve the selected tab. Configure [origin previews on plssrv or the profile Worker](docs/profile-sharing.md) so the initial HTML includes metadata before JavaScript runs.

## SEO and public discovery

The homepage, `/libraries` and public library profiles use anonymous server-rendered HTML and metadata through the PHP-FPM adapter. The public directory supports URL-based search and pagination. Current usernames are canonical, with permanent redirects from library IDs and retired names; unnamed libraries keep their IDs. Robots and chunked XML sitemaps include public libraries only. Contact publication rules apply equally to HTML, JSON-LD and browser previews. See [deployment and indexing contracts](docs/profile-sharing.md). Vite development serves the client app; initial HTML/status verification requires the reader adapter.
