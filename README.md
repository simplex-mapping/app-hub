# Simplex App Hub

One page with links to every app the team uses at Simplex3D, for `@simplex3d.com` accounts.

**Address:** https://simplex-app-hub.simplex3d.com (sign in with your `@simplex3d.com` Google account)

- The home page shows the general links (for every department) and a folder per department:
  שיווק, תפעול, REALS, פיתוח, מכירות, כספים.
- תפעול has sub-folders: מבצעים, עיבוד, פענוח, IT.
- A folder with no links shows: "כרגע עוד אין לכם אפליקציה, מוזמנים לגשת לרועי עם הלינקים הרלוונטיים להוספה".
- Search (press `/`) finds apps and folders by name, description, platform or address.
- Every folder has its own address (for example `#/operations/missions`) that can be sent to a team.

## Add or change a link

Everything on the page comes from **`site/data/apps.json`**. Edit it on a branch, open a pull request, and
merge it; the page updates about a minute after the merge. The workflow checks the file on the pull request
and again before publishing, so a typo can't publish a broken page. To check it yourself: `python tools/check_apps.py`.

An app:
```json
{
  "name": "Simplex AutoPlan",
  "url": "https://simplex3d-autoplan.web.app/",
  "description": "תכנון קווי טיסה",
  "platform": "Base44"
}
```
| Field | Required | Shown as |
|---|---|---|
| `name` | yes | card title |
| `url` | yes | opens in a new tab |
| `description` | no | line under the title (the site's address is shown when empty) |
| `platform` | no | small tag, e.g. `monday`, `Base44`, `Odoo` (hidden when the name already says it) |
| `icon` | no | the square on the right, see below |
| `logo` | no | an app's full logo (white, transparent background) shown on dark instead of the square and the name, e.g. `"assets/logos/simplex4me.png"` |
| `short` | no | letters in the square when there is no icon (default: first letter of the name) |

**Icons.** The square shows, in this order:
1. `"icon": "simplex"` → Simplex logo on dark (our own sites: website, Simplex4Me, Assets).
2. `"icon": "icon-map-check"` → a Simplex brand icon on mint (our own tools). Any file name from
   `site/simplex-brand/elements/mischka/`.
3. `"icon": "example.com"` → that site's logo; `"icon": "https://.../logo.png"` → any image.
4. No `icon`, but `platform` is one of monday, Odoo, Mailchimp, PostHog, Priority, WordPress,
   WooCommerce, Base44, Slack → that platform's logo, automatically. Add more in `PLATFORM_SITES` in `site/app.js`.
5. Otherwise the first letter of the name.

Site logos are loaded from Google's favicon service when the page opens; if one can't load, the letter is shown.

- **General link** (all departments): add it to `"general"`.
- **Department link**: add it to that folder's `"apps"`.
- **New folder**: add to `"folders"` (or to a folder's `"folders"` for a sub-folder):
  ```json
  { "id": "hr", "name": "משאבי אנוש", "icon": "icon-users", "apps": [] }
  ```
  `id` is the page address: English letters, digits, `-`. `icon` is a file name (without `.png`) from
  `site/simplex-brand/elements/mischka/`. To use another official icon, copy it there from the simplex-brand package.

## Hosting and sign-in

`site/` is served from the company AWS (S3 + CloudFront, Reals account), behind Google sign-in that lets in
only `@simplex3d.com` accounts. The server checks every file, `data/apps.json` included, so nothing is
visible before signing in. A sign-in lasts 7 days; then Google is asked again (no click when you are
still signed in to Google). The infrastructure is the `Internal-Sites` Terraform root in
`simplex-mapping/NextDimInfra`.

The page's own Google sign-in (Google Identity Services in `site/app.js`) stays off with
`requireSignIn: false` in `site/config.js`, so people sign in once, at the server.

**Publishing:** `.github/workflows/deploy.yml` runs `tools/check_apps.py` on every pull request. On `main`
it signs in to AWS without stored keys (GitHub OIDC), uploads `site/`, refreshes CloudFront, and checks that
the address still asks for sign-in. It reads the repository secrets `AWS_ROLE_ARN`, `S3_BUCKET` and
`CF_DISTRIBUTION_ID` (Terraform output `github_secrets`) and the repository variables `AWS_REGION` and `SITE_URL`
(Terraform output `github_variables`).

## Run it on your computer

```
python -m http.server 8000 --directory site
```
Open http://localhost:8000. Without a client ID in `config.js`, localhost opens without Google
(a green "development mode" bar shows it); add `?login` to the address to see the sign-in screen.

## Files

```
site/index.html          page
site/app.css             layout and look (brand tokens only, no hex colors)
site/app.js              folders, search, page transitions, sign-in
site/city.js             header scene: survey flight over a wireframe city (canvas, brand colors only)
site/config.js           Google client ID, allowed domain, session length
site/data/apps.json      all links and folders
site/simplex-brand/      copy of the simplex-brand tokens, logos and icons (v1.0.0) - don't edit
tools/check_apps.py      checks apps.json (also runs before every publish)
.github/workflows/deploy.yml  checks pull requests; publishes site/ to AWS on every push to main
```

## Brand

Built with the simplex-brand skill: Assistant for Hebrew, Poppins for English, the official palette from
`simplex-brand/tokens/simplex-tokens.css`, white logo on the Bunker app bar, isometric Mischka icons for folders.
