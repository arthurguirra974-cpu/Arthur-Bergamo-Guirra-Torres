const callbacks=new Map();let next=1;
window.__TAURI_INTERNALS__={transformCallback(fn,once=false){const id=next++;callbacks.set(id,{fn,once});return id;},async invoke(command,args={}){
 if(command==='plugin:event|listen')return next++;
 if(command==='plugin:event|unlisten')return;
 if(command==='open_external'){window.utilityOpenExternal?.(args.url);return;}
 if(command==='ipc_send'){const controls={'window-minimize':'Minimizar','window-toggle-maximize':'Maximizar','window-close':'Fechar'};if(controls[args.channel])window.chrome?.webview?.postMessage(controls[args.channel]);return;}
 if(command!=='ipc_invoke')throw Error('Comando não disponível.');
 const response=await fetch('/api/native',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({channel:args.channel,payload:args.payload||{}})});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Falha na comunicação com o Windows.');if(data.result?.success===false&&['create-restore-point','create-maxify-restore-point','restore-restore-point','delete-all-restore-points'].includes(args.channel))throw Error(data.result.error);return data.result;
}};
