# Public profile links and social sharing

The reader homepage, public library directory, library profiles and reader introductions return visible HTML and metadata before JavaScript runs. Library pages also include structured data. Production uses the PHP-FPM adapter. The optional Cloudflare adapter uses the same anonymous page contract; activate only one adapter. Neither forwards visitor cookies or authorization. Missing profiles return 404, backend failures return 503 with Retry-After, and dynamic responses use no-store.

## Reader usernames and profiles (2026-12-25)

Deploy the backend migration `2026_12_25_000001_widen_reader_username.php` before the updated reader and Android clients. It widens the existing nullable unique username column to 255 characters; rollback retains that width to avoid truncating newly saved names. The existing profile username history migration must already be installed. No names are assigned automatically.

The owner-only existing `PUT /api/users/{user}` accepts an optional nullable `username`: omission preserves the previous value, a valid name assigns or renames it, and explicit null removes the public name. Clients populate the editor from `public_username`, never from a legacy email/mobile login identifier, and omit the field when unchanged. Old names remain reserved to their owner and redirect to the current canonical username or ID path. Authenticated `GET /api/users/username-availability?username=...` returns `data.username` and `data.available`; it is advisory, throttled, and does not reserve names. Final writes retain atomic database/history enforcement and field-level 422 errors.

Public user resources include `intro` and nullable `cover_url`. The cover endpoint is `/api/public/users/{id}/cover`; missing, deleted or suspended readers do not expose covers. Suspended and erased readers also return 404 for public profile, photo and initial HTML. Public payloads remain allowlisted and uncached. Reader old-name and ID redirects now use the same initial HTTP 301 behavior as libraries. Canonical/share URLs omit tab and tracking parameters.

Reader profiles open Posts first. On desktop, Info occupies the left column and Posts the right; mobile stacks Info above Posts. Guest Posts shows public Info beside a sign-in panel and never mounts the protected timeline. Selecting Posts or its login action opens sign-in with the target tab preserved; Follow still requires an explicit action after sign-in. A QR that exceeds encoding capacity leaves copy/share available. Regression coverage: `readerProfile.test.js`, backend `ReaderProfileEditingTest`, and the focused Chrome runner below. Start a `--mode browser-test --port 8088` Vite server, then run:

```sh
ALORFERI_BROWSER_ONLY=reader-profile node scripts/toolchain.cjs browser http://127.0.0.1:8088 /tmp/reader-profile-results.json
```

The Chrome runner uses mocked APIs and checks Bengali/English at 320, 390 and 1366px, the same reader posts after sign-in, desktop column alignment, mobile stacking, explicit Info/default Posts navigation, no automatic Follow, username availability, and navigation to the saved username URL. Native installation/device verification remains separate from the build/unit checks.

## Separate reader and member profiles

Reader profiles have Posts, Information and Reading shelves, plus My library memberships for the owner. The owner’s Add a book field is a Select2-style combobox: 300ms title-search suggestions from the existing authenticated catalog, cover/title/author rows, keyboard ↑/↓/Enter/Escape support, Bengali IME handling, pagination, loading/empty/retry and stale-request cancellation. Selecting a result opens the existing review/status editor and does not save or publish automatically. New entries remain private until explicitly published. Guests and other readers do not see the selector. Guests can browse only explicitly published shelf entries; posts/follow still require sign-in. Shelves contain owner-curated `want_to_read`, `reading`, `read`, a review and a private/public switch. Nothing is inferred or published from a library return. Adding a library book first checks the existing entry so an earlier review or public choice is not erased.

`/libraries/{library}/members/{member}` is an authenticated member profile with its own membership code/status/dates and private loan/return/request/attendance/fee/fine sections. It links back to the reader profile only when a reader is linked. The owner-only membership selector supports multiple libraries. Each library page also exposes My member profile for that library only, plus a direct link to its private fee/receipt section. Member directory links open an authorized member profile or the reader identity; private member fields are omitted for other viewers.

Deploy backend migrations `2026_12_25_000002_create_reader_books` and `2026_12_25_000003_create_member_fees` first. Member fee/receipt writes require the library owner or active staff with explicit `library_member_fee_manage`; receipt entry does not execute a payment. A stable client UUID deduplicates fee-create retries. Existing return-delay fines remain separate. There is no automatic reading-history backfill or automatic staff fee grant.

Reader/member tests are in `readerMemberSeparation.test.js`. Real local Chrome checks covered public/private shelves, library-scoped routing, preserving an existing review on import, private fee/receipt recording and responsive layouts at 320/390/1366px. Native physical checks require an isolated Android device installation.

## Search indexing

- `/libraries` is public, with 24 libraries per page and name/ID ordering. Search uses `term`; pagination uses `page`. Links work without JavaScript. Private, locked and deleted libraries are excluded from directory, profiles and sitemap.
- `/api/public/libraries` returns the allowlisted public resources and pagination metadata. `/api/public/reader-page?path=...` returns `status`, `metadata`, `head`, `html`, `bootstrap` and `redirect`. A library or reader redirect is returned as a JSON instruction with API status 200; the reader adapter issues HTTP 301. The same payload initializes Vue without another profile/activity request. The Laravel renderer is the source of truth for publication rules and metadata.
- Current library usernames are canonical. ID paths and retired names redirect permanently to the current name, preserving query parameters. Libraries without usernames retain UUID URLs. Tab/tracking parameters never appear in profile canonicals. Directory pages have their own canonical; filtered searches use noindex,follow.
- Homepage schema uses WebSite/Organization, the directory uses CollectionPage/ItemList, and library pages use Library/BreadcrumbList. Contact and hours schema includes only currently public values under the backend's persistent visibility or legacy approval rules. Account and management routes use noindex. Public reader previews keep their previous behavior and stay out of the library sitemap.
- `/robots.txt` advertises `/sitemap.xml`, which indexes `/sitemaps/pages.xml` and library chunks of at most 10,000 current canonical URLs. No fabricated lastmod dates are emitted. The reader adapter serves the backend XML on the public origin.
- Use view-source or curl to verify visible headings, public contacts and crawlable links as well as head tags. Inspect client navigation for one title, description and canonical, and removal of stale JSON-LD on account pages.

## Sharing on plssrv

This host serves initial tags directly via PHP-FPM using the public Laravel API through an in-process anonymous request. The source checkout is `/var/www/html/aflsrc/alorferiwebapp`, and the Nginx document root is `/var/www/html/aflsrc/alorferiwebapp/dist`. Install `deploy/profile-shell.php` and `deploy/profile-shell.nginx` under `/opt/alorferi-reader/` (root-owned, readable by the web server). The include sets `ALORFERI_BACKEND_ROOT=/var/www/html/aflsrc/alorferibackend`; the adapter uses that explicit path independently of the nested document root. The built index must contain `<title>Alor Feri</title>`.

Back up the current reader `dist` directory, if present, and the alorferi.com Nginx configuration. Perform steps 1–3 below. Replace the HTTPS server block's root directive with `root /var/www/html/aflsrc/alorferiwebapp/dist;`, include `/opt/alorferi-reader/profile-shell.nginx`, and use `try_files $uri $uri/ @alorferi_profile;` inside `location /`. Test with `nginx -t`, reload and verify both profile routes and an unrelated SPA route. The manual workflow builds in a temporary directory, copies assets into `dist` and publishes the new index last, retaining older assets and restoring the prior index on a failed health check. The include routes `/` through PHP instead of the static directory index and provides exact robots/sitemap routes. FastCGI failures retain a 503 response; they must not become a successful empty SPA. Redirect HTTP and www hosts to the fixed `https://alorferi.com` origin.

The origin configuration replaces steps 4–5. To switch to Cloudflare later, restore the static `/index.html?$query_string` fallback and remove the include to avoid running two lookups.

## Release order

1. Deploy the Laravel changes on `dash.alorferi.com`. Set `APP_URL=https://dash.alorferi.com`, `LIBRARY_PUBLIC_BASE_URL=https://alorferi.com` and `READER_WEB_BASE_URL=https://alorferi.com`. Refresh any cached configuration and routes through the normal release process. Back up the database and pause username writes before switching releases. Run `php artisan migrate --force` against the intended database before serving the new API. The migration imports existing eligible names, giving libraries priority. It cannot recover earlier names that were never stored. Resume writes once all application instances use the updated code.
   Run `php artisan profiles:refresh-qr --dry-run` to inspect the scope, then `php artisan profiles:refresh-qr`. Named libraries use generated SVGs keyed by URL. Existing custom images stay on disk.
2. Confirm that the API accepts the reader site’s origin. Check both library URLs below without a session. The public JSON must have the same `data.attributes.canonical_url` and `image_url` for both, and the image must return a PNG without a login challenge.
3. Publish through the manual production workflow, which builds with `VITE_API_BASE_URL=https://dash.alorferi.com` into staging before publishing to the live `/var/www/html/aflsrc/alorferiwebapp/dist` directory. For an initial release before the server checkout is ready for Actions, build with `npm run build` locally and upload the resulting files into that same document root. Preserve the public `/.well-known/assetlinks.json` for Android App Links and verify the signed app on a device.
4. Use a Cloudflare account with access to the proxied `alorferi.com` zone. Review the `alorferi.com/*` route in `worker/wrangler.toml` against existing routes. If another Worker owns it, integrate the handler into that Worker before publishing. Keep the API subdomain outside this route.
5. From the web project root, check the package and then deploy the Worker with the authorized account.

```sh
npx wrangler@4 deploy --dry-run --config worker/wrangler.toml
npx wrangler@4 deploy --config worker/wrangler.toml
```

## Verification

The December 16 persistent-visibility implementation passed 92 reader tests, lint and the pinned Node 26 build. Chrome checked real backend fixture payloads through the production HTML adapter at 1366px, 390px and 320px, including public/hidden fields, separate three-book/three-post groups, introduction expansion, settings controls and initial content without JavaScript. No live backfill or deployment was performed. Empty contacts may arrive as `[]` after the PHP adapter re-encodes JSON; the guest component normalizes them to an empty object before reading map/contact fields.

Deploy the persistent public profile visibility migration before the updated backend and reader assets. New libraries show their plain-text introduction, valid official contact details and recent book additions by default. The owner, active library administrators and general administrators create public library posts; other authors' posts need approval. Public Profile Settings can hide the whole page, introduction, individual contact fields, books, all posts or individual posts. Private choices persist through later contact, text and image edits.

Library profiles default to the information tab (তথ্য) before and after sign-in. The bare link and `?tab=about` show the same overview. More opens `?tab=books` or `?tab=posts`, requesting authentication first for visitors. Reader profiles default to Posts, with Info on the left and Posts on the right at desktop sizes; mobile stacks the panels. Explicit `?tab=about`, `?tab=books` and `?tab=posts` remain supported. Guests see the public introduction and a Posts sign-in prompt; the timeline loads after sign-in. Guests see only the name, public username, photo, cover and introduction; personal contact, birth, address and circulation data are not included in the public payload or HTML. Logout keeps the route, query and fragment and opens the login dialog. Protected pages render a sign-in prompt until the new session is ready.

The guest page shows “এই পাঠাগার সম্পর্কে”, local hours and public contact links. Long introductions expand inline without login. Separate sections display up to three distinct recent books and three recent public posts, using the same activity data as the initial HTML. Bootstrap data avoids another profile/activity request. Book details, full posts and reactions still require sign-in.

Existing libraries keep their legacy publication rules until initialized. The backend command `php artisan libraries:public-defaults` reports the scope without changing data; add `--apply` to initialize eligible public libraries, optionally with `--library=<uuid>`. Private, locked, deleted and already-initialized libraries are skipped. Re-running it preserves later private choices. Follow the backend's `docs/LOCAL_DEVELOPMENT.md#public-library-defaults` release instructions. Use an isolated demo library to verify default visibility, three books plus three posts, editing both public/private records, and removal from API, initial HTML, metadata and images when hidden.

```sh
curl -fsS https://dash.alorferi.com/api/public/libraries/4911b1c0-13b2-4bf5-b452-cac734ef55c1
curl -fsS https://dash.alorferi.com/api/public/profiles/alorferipathagar
curl -fsS https://alorferi.com/alorferipathagar | grep -E 'og:|twitter:|canonical|<title>'
curl -fsS https://alorferi.com/libraries/4911b1c0-13b2-4bf5-b452-cac734ef55c1 | grep -E 'og:|twitter:|canonical|<title>'
```

- Repeat on a reader ID and handle. Check one title, the correct HTTPS image and one canonical URL using the current public name or the ID when no public name exists. Rename a test profile twice and open its original link with a tab selected. Verify the new address, the selected tab, the QR destination and rejection of the old name on a different account. Missing and private profiles must return 404 without an identity or profile schema. Verify that login, assets, and library creation still work.
- Open a guest link on mobile, select Find books and authenticate in the dialog. The same profile should open with `?tab=books` and focus on the search field. Test a title, numeric code and empty result. Follow and Join library still need explicit actions.
- Check the library as a visitor, pending applicant, member and editor. Only an editor with `library_edit` on this library should see the edit and image upload controls. Check another reader and your own profile for the corresponding follow and edit controls.
- Check the QR code, copied link and native sharing where available. The inline QR below contacts and the share dialog both use the canonical alorferi.com username URL, falling back to the library ID path without query or fragment. Private and locked libraries omit sharing.
- Request a fresh scrape in Facebook Sharing Debugger and check a link in WhatsApp and Messenger. External caches can retain older images. Monitor Worker errors, lookup latency and API rate-limit responses after release.

## Rollback and maintenance

Restore the prior Worker version or detach its route to return to static HTML. Restore the previous frontend build before reverting the backend API. Retain the profile username history table and pause username writes if reverting to a release without reservation support. Keep the reserved names in `worker/index.js` aligned with new top-level Vue routes. Run `npm test` and the browser suite in the README when changing the profile contract.


## 2026-12-15 SEO release verification

Reader code `52c32d2` and backend code `797becff` (production release `e69c2add`) were deployed on plssrv. Backend recovery files, including the verified database snapshot, are in `/var/backups/alorferi-deploy/release-e69c2add.gkA2tW`. The reader web root, adapter and Nginx recovery snapshot are in `/var/backups/alorferi-deploy/reader-seo-52c32d2.j3rz6i`. Keep these private on the host.

Passed 89 web tests, lint, locale parity, production build and 65 isolated browser checks with zero console errors/warnings. The backend passed 524 SQLite tests (12,812 assertions), type checking and its production build. Origin and public HTTP checks verified the homepage, directory, profiles, pagination, permanent library redirects, real 404s, search/account noindex, robots, sitemap XML and HTTP/www canonicalization. The sitemap contained 218 unique URLs: homepage, directory and 216 visible libraries. Six live read-only Chrome scenarios checked metadata after Vue mount, anonymous bootstrap reuse, directory/profile navigation, login dialog behavior, search noindex and content with JavaScript disabled.

Nginx sitemap regex quantifiers must be quoted. The first validation rejected an unquoted regex and the release automatically restored the previous reader configuration. The corrected include passed a standalone Nginx configuration test and the full server test before reload. Android association/app-ads checksums, backend environment, existing Composer customization and web/mail services remained intact. Search Console submission and URL inspection are pending because no Search Console connection was available.


For the book-selector UI run `tests/bookCatalogSelect.test.js` and `ALORFERI_BROWSER_ONLY=book-suggestions node scripts/toolchain.cjs browser http://127.0.0.1:8088 /tmp/alorferi-book-suggestions.json` against a `--mode browser-test --port 8088` server. The mocked browser flow checks English/Bengali dropdown layout at 1366/390/320px, empty/retry/paging, keyboard selection, explicit private save and focus return. No catalog or reading records are written to the real local database by this check.

## Reading shelves and book suggestions

Reader profiles expose a Reading shelves tab. Owners add catalog books with a Select2-style suggestion field: 300ms title search, cover/title/authors, keyboard selection, Bengali IME handling, clear, paging and retry. Selecting a book opens the status/review editor; new entries stay private until explicitly published. Existing reviews and visibility are loaded before editing. Other readers and guests see only explicitly published shelf entries and cannot add books. Library borrowing/returns remain separate.

Release the backend reader-books API and apply `2026_12_25_000002_create_reader_books.php` before the web client. This additive migration creates the curated reading table and matches referenced UUID collations; it does not backfill reading history. No new frontend dependency is required.

Run `tests/bookCatalogSelect.test.js` and the full reader checks. For mocked Chrome checks, start Vite with `--mode browser-test --port 8088`, then run `ALORFERI_BROWSER_ONLY=book-suggestions node scripts/toolchain.cjs browser http://127.0.0.1:8088 /tmp/alorferi-book-suggestions.json`. This covers English/Bengali at 1366/390/320px and selection, explicit private save, paging, retry and focus return without writing to the real database.


## My Libraries and All Libraries

`/libraries` opens a shared tabbed hub. Signed-in fresh entry defaults to My, guests to All. An explicit `tab=my` or `tab=all` wins; older public `term`/`page` links without a tab remain All. The legacy `/libraries/my-libraries` route redirects to `tab=my`, preserving filters and hash. Guest My offers login and returns to the selected tab after sign-in.

The in-memory Pinia directory store keeps independent search/page/results/scroll per tab and clears both panes when the user or token changes. Stale/cancelled requests cannot replace a later query or account. Browser Back restores the list and its scroll after layout settles; navigation's temporary scroll-to-top cannot overwrite saved state. Retry explicitly invalidates the anonymous reader-page cache. My metadata is protected/noindex and receives no private anonymous bootstrap; All keeps public SSR and crawlable pagination. Create Library and empty-My browse actions remain available.

Verified 183 unit tests, lint/production build and 12 mocked Chrome scenarios in English/Bengali at 1366/390/320px. Run `node scripts/toolchain.cjs vite --mode browser-test --port 8081`, then `ALORFERI_BROWSER_ONLY=libraries-hub node scripts/toolchain.cjs browser http://127.0.0.1:8081 /tmp/alorferi-libraries-browser.json`. The suite covers login return, tab/search/page state, library/back scroll restoration, legacy URLs, retry and empty membership actions without real database writes. The ordinary local page runs at `http://127.0.0.1:8080/libraries` against the local API on 8000.


## Optional GPS library discovery

Both library tabs offer Use current location. The button requests a single browser location, then sends coordinates in the POST body to the public or current-user nearby endpoint. It defaults to 10 km with 25/50 km options, combines the current name term and displays localized distances nearest first. Each tab retains its own location/radius in memory across library/back navigation. Search without location clears that tab's coordinates and restores ordinary search. Logout/account changes clear all location state.

Permission denial, unsupported geolocation, unavailable location and timeout show inline guidance while normal name search remains available. Late callbacks after tab changes/unmount/session changes are ignored. Nearby URLs contain only nearby=1/radius/term/page, never coordinates; cold reload asks for another explicit location action and never automatically opens a permission prompt. HTTPS is required in production; localhost supports browser location testing.

The backend nearby API must be released before the clients; no migration or dependency is needed. Run the 190-test suite, lint/build, the existing libraries-hub browser scenario and `ALORFERI_BROWSER_ONLY=libraries-gps node scripts/toolchain.cjs browser http://127.0.0.1:8081 /tmp/alorferi-gps-browser.json` against browser-test Vite. GPS browser tests use synthetic locations and mock both public/My APIs, covering English/Bengali at 1366/390/320px, radius/name/empty/retry, denied/unavailable/timeout, stale callbacks and scoped per-tab state.
