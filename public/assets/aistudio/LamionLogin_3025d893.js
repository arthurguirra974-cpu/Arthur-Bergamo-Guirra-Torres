import {j as React} from './index-XANPtlrG.js';
// Inicialização local: não montar sobreposições de autenticação.
export default function Login(props) {
 React.useEffect(()=>{
   document.documentElement.classList.remove('lamion-auth-only','discord-card-only');
   window.utilityDiscordPending=null;
   window.chrome?.webview?.postMessage('lamion-window:panel');
   if(typeof props.onLogin==='function') props.onLogin(window.utilityLocalSession);
 },[]);
 return null;
}
