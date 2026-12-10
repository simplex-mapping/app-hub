# Simplex App Hub

One web page with links to every app used at Simplex3D, grouped in department folders.
Static site, no build step: `site/` is published to GitHub Pages by `.github/workflows/pages.yml`.

- Links and folders live only in `site/data/apps.json`. Run `python tools/check_apps.py` after editing it.
- UI is Hebrew, RTL (`<html lang="he" dir="rtl">`). English names get the `is-en` class (Poppins).
- Sign-in: Google Identity Services in `site/app.js`, domain and client ID in `site/config.js`.
  GitHub Pages cannot enforce it server-side; see README "Who can see it".
- `site/simplex-brand/` is a vendored copy of the simplex-brand package (v1.0.0). Do not edit it; copy new files over when the brand changes.

## Brand (Simplex3D)

This is a Simplex3D project. All UI, reports, charts and documents follow the **simplex-brand** skill.
- Import brand values from the `simplex_brand` package (Python) or `simplex-brand/tokens/simplex-tokens.css`
  (web). Never hardcode hex colors, font names, font files or logo files.
- Hebrew text: Assistant, RTL. In ReportLab/matplotlib use `para()` / `heb()` / `heb_mpl()`.
- English: Poppins (PP Formula ExtraBold for headlines in PDFs only).
- Before finishing UI or report work, run the "Done checklist" in the skill's `references/apps-and-reports.md`.
