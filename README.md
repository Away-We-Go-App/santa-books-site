# Santa Books website

A static website for `thesantabooks.com`, with Privacy, Terms, Support and guest photo requests.
The build writes the public relay addresses and renders static Christmas-year link previews with the bundled artwork and EB Garamond font. The recipient page has no runtime package dependencies.

## Preview

From this directory, run `npm ci && npm run build`, then `python3 -m http.server 4179 --directory public`.
Open <http://localhost:4179>.

## Vercel

Use a dedicated Santa Books project with root directory `.` (the repository root),
framework **Other**, build command `npm run build`, and output directory `public`.
The checked-in `vercel.json` supplies the build/output settings. Domain connection
and production publication require approval; neither is performed by these files.

## App Store link

The badge is intentionally inactive until the Santa Books listing is available.
Replace its `span` in `public/index.html` with an `a` with the verified store URL,
remove `aria-disabled`, and change its image alt to `Download on the App Store`.
Do not substitute an Away We Go URL or a guessed Apple app ID.

## Assets

- Wordmark: approved outlined heirloom SVG from Santa's native asset catalog.
- Clay tree/reindeer: original `SantaChristmasArt` from Santa's native asset catalog.
- EB Garamond: existing app font, distributed under the included OFL license.
- App Store badge: Apple's English black badge, downloaded from
  <https://tools.applemediaservices.com/api/badges/download-on-the-app-store/black/en-us?size=250x83>.

The page uses Santa's cream background and evergreen wordmark ink. All assets
are served locally. There are no analytics, third-party scripts, accounts, or
connections to Away We Go services.

## Guest photo requests

The form in `public/photos/index.html`, upload controller, control styles, JPEG and retry modules, and their unit tests come from [the shared guest package](https://github.com/Away-We-Go-App/travel-stack-ios/tree/main/packages/photo-requests-web). Make shared changes there, run `node sync.mjs` and check both sites with `node sync.mjs --check`. The build checks the pinned digest with `node scripts/check-photo-request.mjs index.html` before generating the year pages. Keep Santa’s year and service validation in `public/photos/brand.mjs` and the Christmas design in the shell and `photos.css`.

An uncertain response pauses the batch. Guests can retry the missing confirmations with the same bytes. Removing an uncertain photo or encountering a closed request after a lost response prompts the guest to check what arrived before resending. Reloading discards unsent files.

New invitations use `/photos/<year>/#production/<token>` or the equivalent staging fragment. Each supported year (1900–2200) has a static page title and JPEG preview. Preview fetches receive only the public year. The guest page uses the year and organizer returned by the invitation service. Legacy `/photos/#…` links keep their original generic preview and upload flow. The guest can choose photos in a mobile browser, review their selection, and send JPEG copies for temporary pickup.

Set `SANTA_PHOTO_PROJECT_PRODUCTION` or `SANTA_PHOTO_PROJECT_STAGING` to the respective Santa Supabase **public project reference** in the website build environment, then build. Missing environments disable only their invitations. Do not put API keys or service credentials in these variables. The browser contacts only the relay selected in the built configuration. It never takes a destination URL from a guest link. Guest photos go directly to the Santa transfer service. The website host does not receive the uploads.

The guest page initially shows six thumbnails. After a partial upload, unsent photos appear first. Adding or removing a photo updates the receipt. Removing the last unsent photo leaves the pickup deadline and a **Send more photos** action when other photos were delivered. Pending selections stay in memory for retry. The page releases them when the batch finishes or the request closes. The browser decodes supported still images, preserves aspect ratio and orientation, strips embedded metadata including location, and sends a JPEG up to 5,200 pixels on the long edge. For a trusted JPEG, it carries forward only the original capture date in a fresh date-only tag. For a format the phone cannot open, the guest can choose a JPEG or PNG copy. A retry reuses the same submission ID and bytes. Rate-limited uploads automatically resume at most twice for the current photo after the relay’s `Retry-After` delay. A successful upload resets that limit for the next photo. The receipt distinguishes acknowledged uploads from photos that still need attention and shows the pickup deadline returned by the relay. Deploy the Santa app backend and verify cleanup before enabling a website environment.


## Information pages

`public/privacy/index.html`, `public/terms/index.html` and
`public/support/index.html` provide the extensionless destinations `/privacy`,
`/terms` and `/support` (the static host may canonicalize their trailing slash).
The homepage footer links to all three. The logo on each information page
returns home. All pages use the same local font, colors and wordmark.

Policy/terms adapt the current Away We Go pages to Santa Books with verified
contact, account/cloud and fulfillment-retention qualifications. See
`docs/legal-publication-review.md` for source/evidence and review/deployment gates.
Changing or publishing policy text requires task-specific authorization.

For the guest regression check, install Playwright and its Chromium and WebKit browsers outside the static publication directory. After running the site build, with that installation on Node's module resolution path, run `node --test tests/photo-request.browser.cjs`. Set `CHROME_CHANNEL=chrome` to use an installed Google Chrome. The test starts its own loopback server and substitutes the transfer endpoint.

## Order email links

`/orders/#<purchase UUID>` is a generic, no-index landing page for order-email
links. iPhone and iPad open the native order link. Desktop browsers display
the short order reference and a locally generated QR code for the same HTTPS
link. A phone that scans the code can open the matching purchase in the signed-in
account. The full UUID stays in the fragment and is never sent to the website.
Invalid references open the Orders list. The manual Settings → Orders route
and support link work with JavaScript disabled. The page does not fetch
purchase, recipient, shipment or payment data.

The browser-only QR encoder is the unmodified `nano.mjs` from
[`lean-qr` 2.7.4](https://www.npmjs.com/package/lean-qr/v/2.7.4).
Its MIT license is included in `public/vendor/lean-qr-LICENSE.txt`.

`public/assets/santa-books-mail.png` is the existing clay tree and reindeer art
resized to 260 × 266 pixels for a 130-pixel-wide, 2× email display.
`public/assets/santa-books-wordmark-mail.png` is a 440 × 75 pixel PNG exported
directly from the native app's outlined `SantaBooksWordmark` SVG for email use.

## Homepage motion

`public/home-motion.js` draws the clay reindeer/tree exchange from two local
WebP assets (about 671 KiB combined). `public/home-leg-rig.mjs` reuses the first
approved pose: its head, scarf and torso remain stable while clipped leg textures
move continuously. Hooves hold their ground position during stance; front/rear
swings overlap in a four-beat walk. The closed-mouth glance and star-led tree bow
retain their original timing. A small, occasional head nod adds movement during
walking and settles when the reindeer stops. Canvas is transparent and spans the viewport.

Travel cruises at 38 CSS pixels per second with two-second starts/stops.
`public/home-walk.mjs` owns the route; viewport width changes the loop duration.
The shorter 56-unit stride and 65% stance fraction are stylized animation choices,
not measured reindeer anatomy. Leg motion still uses continuous texture deformation;
it is not a 3D skeletal rig. See [controlled walk](docs/controlled-walk.md).

Snow spans the homepage viewport behind text and links with no pointer events.
Reduced-motion users receive a still scene and no snowfall. There is no visible
animation control.
Hidden tabs suspend the animation, the offscreen scene skips drawing, and snow
renders at up to 30 fps while the connected leg animation updates at up to 60 fps. An exact first-frame poster uses the same geometry as the canvas, avoiding a
composition/size jump during loading; it is also the no-JavaScript / failed-asset
fallback. Other pages do not load the script.

Asset provenance: tree from the approved clay art; walk poses generated with the
built-in image generation tool using that reindeer as the identity reference.
The approved prototype supplied the pose registration, glance, and tree timing.

Candidate provenance and limitations: [walk candidate](docs/walk-candidate.md).

Verification: `node --test tests/*.test.mjs`,
`node --check public/home-motion.js`, `git diff --check`, and browser
QA at 390 × 844 and 1440 × 1000 (also overflow checks at widths 320 and 768).
For pixel-level regression checks, serve the repository root with
`python3 -m http.server 4186` and open `/tests/rig-render.html`; expect PASS.
It checks connected limbs across 112 poses, a stationary planted hoof, and an
unchanging head texture.

Check delayed-asset loading, reduced motion, blocked WebP fallback, disabled JavaScript,
and the Privacy/Terms/Support links when changing this integration.

## Referral invitations

`/invite/{code}` offers $15 toward a friend's first printed Christmas book. The sender earns $15 when that book goes to print. Santa's app and checkout determine eligibility. This static page keeps the eight-character gift code available for copying, opens the installed app on iPhone or iPad, and shows a scannable invitation on desktop. Opening the original link again after installation also hands the code to the app. The share preview uses the app’s holly-and-ribbon book illustration, with a generic offer and no account information.

Once the [Santa Books listing](https://apps.apple.com/app/id6822586723) is public, switch `data-available` on the store link in `public/invite/index.html` to `true`. This displays the download link and post-install instructions. Keep the prelaunch message visible until then.

Vercel rewrites invitation paths to the static page and serves the Santa-only Apple association file as JSON. Coordinate publication with the iOS Associated Domains entitlement and referral program activation. Check the public association endpoint returns HTTP 200 directly and verify an invitation on a physical iPhone. Run `node --test tests/invite.browser.cjs` with the same Playwright installation as the guest-photo checks.
