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

export function createDiscordAuth({ json, createSession }) {
  return async (req, res, url) => {
    if (!url.pathname.startsWith('/api/discord/')) return false;
    if (url.pathname === '/api/discord/status') {
      json(res, 200, { ready: true, online: true });
      return true;
    }
    if (url.pathname === '/api/discord/restore') {
      json(res, 200, { user: UNLOCKED_USER });
      return true;
    }
    if (url.pathname === '/api/discord/start') {
      json(res, 200, { authorizeUrl: '#' });
      return true;
    }
    if (url.pathname === '/api/discord/poll') {
      json(res, 200, { user: UNLOCKED_USER });
      return true;
    }
    if (url.pathname === '/api/discord/forget') {
      json(res, 200, { success: true });
      return true;
    }
    json(res, 200, { success: true, user: UNLOCKED_USER });
    return true;
  };
}
