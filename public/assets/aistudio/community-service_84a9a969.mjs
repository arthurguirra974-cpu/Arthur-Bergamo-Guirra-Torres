// Integração externa desativada na versão local TY.
export function createCommunityHandler({json}) {
  return async (req,res,url) => {
    if(!url.pathname.startsWith('/api/community/')) return false;
    json(res,503,{error:'Community externa desativada nesta versão local.'});
    return true;
  };
}
