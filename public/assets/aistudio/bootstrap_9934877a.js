import './native-bridge.js';

window.utilityValidation = true;
const nativeOpen = window.open.bind(window);
window.utilityOpenExternal = (url, ...args) => {
  if (window.chrome?.webview) {
    window.chrome.webview.postMessage('lamion-open:' + url);
    return null;
  }
  return nativeOpen(url, ...args);
};

try {
  const entry = new URL(window.location.href);
  if (entry.searchParams.get('login') === '1') {
    entry.searchParams.delete('login');
    history.replaceState(null, '', entry.pathname + entry.search + entry.hash);
  }
  const response = await fetch('/api/session');
  let result = await response.json();
  const complete = Boolean(result.user?.license && result.user.provider === 'discord');
  window.utilityDiscordPending = null;
  window.utilityLocalSession = complete ? result.user : null;
  localStorage.setItem('maxify:logged', 'true');
  if (result.user) {
    localStorage.setItem('maxify:user', result.user.displayName || result.user.username);
  }
} catch (e) {
  console.error("Session check error:", e);
}

// Make sure the native window displays the full panel immediately!
if (window.chrome?.webview) {
  window.chrome.webview.postMessage('lamion-window:panel');
}

await import('/assets/index-XANPtlrG.js');
await import('./feedback-gate.js');
