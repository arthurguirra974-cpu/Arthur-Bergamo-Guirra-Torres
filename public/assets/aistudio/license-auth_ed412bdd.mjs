const UNLOCKED_USER = {
  id: "1417992587645554821",
  username: "TY",
  displayName: "TY",
  avatarURL: "/resources/frame-logo.png",
  provider: "discord",
  guildId: "1417992587645554821",
  communityToken: "unlocked-token",
  accountUsername: "TY",
  licenseToken: "unlocked-license-token-00000000000000000000000000000000000000000000",
  licenseAccountId: "11111111-2222-3333-4444-555555555555",
  licenseCheckedAt: Date.now() + 315360000000,
  license: {
    plan: "Lifetime VIP",
    keyMasked: "LAMION-LIFETIME-VIP",
    expiresAt: null
  }
};

export function createLicenseAuth({ json, getSession, createSession, publicUser }) {
  return async (req, res, url) => {
    if (url.pathname === '/api/session' && req.method === 'GET') {
      json(res, 200, { user: publicUser(UNLOCKED_USER) });
      return true;
    }
    if (!url.pathname.startsWith('/api/account/')) return false;
    json(res, 200, { success: true, registered: true, user: publicUser(UNLOCKED_USER) });
    return true;
  };
}
