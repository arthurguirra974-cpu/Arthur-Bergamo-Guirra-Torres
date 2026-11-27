export function createLicenseGuard() {
  return async function authorize(req, res) {
    return true;
  };
}
