// App Hub settings. This is the only file to edit for sign-in.
window.APP_HUB_CONFIG = {
  // Google OAuth client ID (type "Web application") from the Simplex Google Cloud project.
  // Not used while requireSignIn is false (the server in front of the page signs people in).
  // Leave empty and the page shows "sign-in not set up yet" instead of the apps.
  googleClientId: "",

  // Only Google accounts of this domain get in.
  allowedDomain: "simplex3d.com",

  // How many days a sign-in is remembered on the same browser.
  sessionDays: 7,

  // false = no sign-in screen: the site is served behind the company Google sign-in (AWS CloudFront).
  requireSignIn: false,
};
