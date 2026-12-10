"""Check site/data/apps.json before it is published (also runs in the GitHub workflow).

Run:  python tools/check_apps.py
"""
import json
import pathlib
import sys
from urllib.parse import urlparse

# ---- settings ----
APPS_FILE = pathlib.Path(__file__).resolve().parent.parent / "site" / "data" / "apps.json"
ICONS_DIR = APPS_FILE.parent.parent / "simplex-brand" / "elements" / "mischka"
# ------------------

errors = []


def check_app(app, where):
    if not isinstance(app, dict):
        errors.append(f"{where}: each app must be an object {{...}}")
        return
    if not str(app.get("name", "")).strip():
        errors.append(f"{where}: app without a \"name\"")
    url = urlparse(str(app.get("url", "")))
    if url.scheme not in ("http", "https") or not url.netloc:
        errors.append(f"{where} / {app.get('name', '?')}: \"url\" must start with https://")
    unknown = set(app) - {"name", "url", "description", "platform", "icon", "logo", "short"}
    if unknown:
        errors.append(f"{where} / {app.get('name', '?')}: unknown fields {sorted(unknown)}")
    logo = str(app.get("logo", "")).strip()
    if logo and not logo.startswith(("http://", "https://")) and not (APPS_FILE.parent.parent / logo).exists():
        errors.append(f"{where} / {app.get('name', '?')}: logo file \"{logo}\" not found in site/")
    icon = str(app.get("icon", "")).strip()
    if icon.startswith("icon-") and not (ICONS_DIR / f"{icon}.png").exists():
        errors.append(f"{where} / {app.get('name', '?')}: icon \"{icon}\" not found in site/simplex-brand/elements/mischka/")


def check_folders(folders, where):
    ids = set()
    for f in folders:
        name = f.get("name", "?")
        path = f"{where} / {name}" if where else name
        fid = str(f.get("id", ""))
        if not fid or not all(c.isalnum() or c in "-_" for c in fid):
            errors.append(f"{path}: \"id\" must be English letters, digits, - or _ (it is the page address)")
        if fid in ids:
            errors.append(f"{path}: \"id\" \"{fid}\" is used twice in the same folder")
        ids.add(fid)
        if not str(name).strip() or name == "?":
            errors.append(f"{path}: folder without a \"name\"")
        icon = f.get("icon")
        if icon and not (ICONS_DIR / f"{icon}.png").exists():
            errors.append(f"{path}: icon \"{icon}\" not found in site/simplex-brand/elements/mischka/")
        for app in f.get("apps", []):
            check_app(app, path)
        check_folders(f.get("folders", []), path)


try:
    data = json.loads(APPS_FILE.read_text(encoding="utf-8"))
except json.JSONDecodeError as e:
    sys.exit(f"apps.json is not valid JSON: line {e.lineno}, column {e.colno}: {e.msg}")

if not str(data.get("emptyMessage", "")).strip():
    errors.append("\"emptyMessage\" is missing")
for app in data.get("general", []):
    check_app(app, "general")
check_folders(data.get("folders", []), "")

if errors:
    print("apps.json has problems:")
    print("\n".join(f"  - {e}" for e in errors))
    sys.exit(1)
print("apps.json OK")
