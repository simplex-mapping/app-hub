# Simplex App Hub

One page with links to every app the team uses at Simplex3D, for `@simplex3d.com` accounts.

**Address:** https://roymi87.github.io/app-hub/

- The home page shows the general links (for every department) and a folder per department:
  שיווק, תפעול, REALS, פיתוח, מכירות, כספים.
- תפעול has sub-folders: מבצעים, עיבוד, פענוח, IT.
- A folder with no links shows: "כרגע עוד אין לכם אפליקציה, מוזמנים לגשת לרועי עם הלינקים הרלוונטיים להוספה".
- Search (press `/`) finds apps and folders by name, description, platform or address.
- Every folder has its own address (for example `#/operations/missions`) that can be sent to a team.

## Add or change a link

Everything on the page comes from **`site/data/apps.json`**. Edit it on GitHub (pencil icon) and commit;
the page updates about a minute later. The workflow checks the file first and stops if something is wrong,
so a typo can't publish a broken page. To check it yourself: `python tools/check_apps.py`.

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

## Sign-in setup (one time)

> **Currently off** (`requireSignIn: false` in `site/config.js`): the GitHub Pages version is for
> working on the design, and sign-in will be handled by the company server when the hub moves there.
> The page opens for anyone with the address (search engines are asked not to index it).

The page lets in only Google accounts of `simplex3d.com` (set in `site/config.js`). It needs a Google
OAuth client ID, which is free and takes a few minutes:

1. Open https://console.cloud.google.com with your `@simplex3d.com` account and create a project
   (for example "Simplex App Hub").
2. **Google Auth Platform → Branding**: app name "Simplex App Hub", support email.
   **Audience**: user type **Internal**. With Internal, Google itself refuses anyone outside the
   Simplex Workspace.
3. **Clients → Create client** → type **Web application**.
   Authorized JavaScript origins: `https://roymi87.github.io` (add `http://localhost:8000` to test locally).
   No redirect URIs are needed.
4. Copy the Client ID (ends with `.apps.googleusercontent.com`) into `site/config.js` →
   `googleClientId`, and commit. A client ID is not a secret; it is fine in the repository.

Until the client ID is set, the page shows "sign-in not set up yet" instead of the apps.
A sign-in is remembered on the same browser for `sessionDays` (7 by default); "התנתקות" signs out.

## Who can see it

On GitHub Pages the sign-in screen keeps people out of the page, but it is checked in the browser,
not on a server. The repository is public (needed for free GitHub Pages), so the list of links in
`apps.json` can be read on GitHub by anyone who looks for it. Every linked app still asks for its own
login, so the list alone gives no access.

For real server-side enforcement, host `site/` behind a login: the company AWS, like
`interp.simplex3d.com` (planned for the projects map too), or Cloudflare Pages with Cloudflare Access
limited to `simplex3d.com`. The page moves as is; if the server already signs people in, set
`requireSignIn: false` in `config.js` so they don't sign in twice.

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
.github/workflows/pages.yml   publishes site/ to GitHub Pages on every push to main
```

## Brand

Built with the simplex-brand skill: Assistant for Hebrew, Poppins for English, the official palette from
`simplex-brand/tokens/simplex-tokens.css`, white logo on the Bunker app bar, isometric Mischka icons for folders.
