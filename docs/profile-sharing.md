# Public profile links and social sharing

The Vue site can show guest previews directly. The Cloudflare Worker adds sharing metadata to the HTML for direct visits, including crawlers that never run JavaScript. Both use the same restricted public API. The Worker ignores visitor cookies, credentials and query parameters when resolving a profile. It keeps the Vue shell usable on a missing profile, a lookup failure or a 2.5 second timeout.

## Sharing on plssrv

This host can serve the initial tags directly via PHP-FPM. It uses the same public Laravel API through an in-process anonymous request. Install `deploy/profile-shell.php` and `deploy/profile-shell.nginx` under `/opt/alorferi-reader/` (root-owned, readable by the web server). The backend directory must be named `alorferibackend` next to the reader document root. The built index must contain `<title>Alor Feri</title>`.

Back up the existing web root and the alorferi.com Nginx configuration. Perform steps 1–3 below. Inside the HTTPS server block, include `/opt/alorferi-reader/profile-shell.nginx` and use `try_files $uri $uri/ @alorferi_profile;` inside `location /`. Test with `nginx -t`, reload and verify both profile routes and an unrelated SPA route. Keep the existing assets during the switch and publish the new index last. The named location falls back to the static shell on FastCGI errors.

The origin configuration replaces steps 4–5. To switch to Cloudflare later, restore the static `/index.html?$query_string` fallback and remove the include to avoid running two lookups.

## Release order

1. Deploy the Laravel changes on `dash.alorferi.com`. Set `APP_URL=https://dash.alorferi.com`, `LIBRARY_PUBLIC_BASE_URL=https://alorferi.com` and `READER_WEB_BASE_URL=https://alorferi.com`. Refresh any cached configuration and routes through the normal release process. Back up the database and pause username writes before switching releases. Run `php artisan migrate --force` against the intended database before serving the new API. The migration imports existing eligible names, giving libraries priority. It cannot recover earlier names that were never stored. Resume writes once all application instances use the updated code.
   Run `php artisan profiles:refresh-qr --dry-run` to inspect the scope, then `php artisan profiles:refresh-qr`. Named libraries use generated SVGs keyed by URL. Existing custom images stay on disk.
2. Confirm that the API accepts the reader site’s origin. Check both library URLs below without a session. The public JSON must have the same `data.attributes.canonical_url` and `image_url` for both, and the image must return a PNG without a login challenge.
3. Build with `VITE_API_BASE_URL=https://dash.alorferi.com` using `npm run build`. Publish `dist/` with the existing SPA history fallback. Preserve the public `/.well-known/assetlinks.json` for Android App Links and verify the signed app on a device.
4. Use a Cloudflare account with access to the proxied `alorferi.com` zone. Review the `alorferi.com/*` route in `worker/wrangler.toml` against existing routes. If another Worker owns it, integrate the handler into that Worker before publishing. Keep the API subdomain outside this route.
5. From the web project root, check the package and then deploy the Worker with the authorized account.

```sh
npx wrangler@4 deploy --dry-run --config worker/wrangler.toml
npx wrangler@4 deploy --config worker/wrangler.toml
```

## Verification

Deploy the public profile settings migration before the reader frontend. Under Public Profile Settings in the dashboard, the owner or an authorized admin can publish individual contact fields and library posts. New book cards are enabled by default. Use a demo library to verify that hiding a value removes it from the guest response, editing a published item requires another review, and the latest three cards load in one anonymous feed request. Contact links open directly. Book details, full posts and reactions require sign-in.

```sh
curl -fsS https://dash.alorferi.com/api/public/libraries/4911b1c0-13b2-4bf5-b452-cac734ef55c1
curl -fsS https://dash.alorferi.com/api/public/profiles/alorferipathagar
curl -fsS https://alorferi.com/alorferipathagar | grep -E 'og:|twitter:|canonical|<title>'
curl -fsS https://alorferi.com/libraries/4911b1c0-13b2-4bf5-b452-cac734ef55c1 | grep -E 'og:|twitter:|canonical|<title>'
```

- Repeat on a reader ID and handle. Check one title, the correct HTTPS image and one canonical URL using the current public name or the ID when no public name exists. Rename a test profile twice and open its original link with a tab selected. Verify the new address, the selected tab, the QR destination and rejection of the old name on a different account. Missing and private profiles must show only site branding. Verify that login, assets, and library creation still work.
- Open a guest link on mobile, select Find books and authenticate in the dialog. The same profile should open with `?tab=books` and focus on the search field. Test a title, numeric code and empty result. Follow and Join library still need explicit actions.
- Check the library as a visitor, pending applicant, member and editor. Only an editor with `library_edit` on this library should see the edit and image upload controls. Check another reader and your own profile for the corresponding follow and edit controls.
- Check the QR code, copied link and native sharing where available. The share link uses the current site origin and the ID path, regardless of the selected section or alias.
- Request a fresh scrape in Facebook Sharing Debugger and check a link in WhatsApp and Messenger. External caches can retain older images. Monitor Worker errors, lookup latency and API rate-limit responses after release.

## Rollback and maintenance

Restore the prior Worker version or detach its route to return to static HTML. Restore the previous frontend build before reverting the backend API. Retain the profile username history table and pause username writes if reverting to a release without reservation support. Keep the reserved names in `worker/index.js` aligned with new top-level Vue routes. Run `npm test` and the browser suite in the README when changing the profile contract.
