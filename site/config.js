// App Hub settings. This is the only file to edit for sign-in.
window.APP_HUB_CONFIG = {
  // Google OAuth client ID (type "Web application") from the Simplex Google Cloud project.
  // Authorized JavaScript origin: https://roymi87.github.io  (see README, "Sign-in setup").
  // Leave empty and the page shows "sign-in not set up yet" instead of the apps.
  googleClientId: "",

  // Only Google accounts of this domain get in.
  allowedDomain: "simplex3d.com",

  // How many days a sign-in is remembered on the same browser.
  sessionDays: 7,

  // false = no sign-in screen. For hosting behind a server login (AWS, Cloudflare Access).
  // Off for now: the GitHub Pages version is for the design only; sign-in will be done by the company server.
  requireSignIn: false,
};
