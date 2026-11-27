export function createFeedbackService({ json } = {}) {
  return {
    async handle(req, res, url) {
      if (!url.pathname.startsWith('/api/feedback/')) return false;
      json(res, 200, { enabled: false, required: false, completed: true, releaseRemainingMs: 0 });
      return true;
    },
    async guard(req, res) {
      return false;
    },
    async state() {
      return { enabled: false, required: false, completed: true };
    }
  };
}
