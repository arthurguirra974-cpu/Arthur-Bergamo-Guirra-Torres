import {isCpuForcingCommand} from './cpu-policy.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID,randomBytes} from 'node:crypto';
import {createInterface} from 'node:readline';
const exec=promisify(execFile),jobs=new Map();
const sourceRoot=new URL('./native-inputs/',import.meta.url);
const root=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'Lamion','runs');
const cmd=path.join(process.env.SystemRoot||'C:\\Windows','System32','cmd.exe');
const profiles=['Basic','Medium','Ultimate'];
export function describeCommand(command){
 const line=command.trim(),name=/\/v\s+(?:"([^"]+)"|(\S+))/i.exec(line),value=/\/d\s+(?:"([^"]*)"|(\S+))/i.exec(line);
 if(/^reg(?:\.exe)?\s+export/i.test(line))return 'Salvando backup do Registro';
 if(/^reg(?:\.exe)?\s+import/i.test(line))return 'Importando os valores do arquivo REG';
 if(/^reg(?:\.exe)?\s+delete/i.test(line))return 'Removendo '+(name?.[1]||name?.[2]||'a chave indicada')+' do Registro';
 if(/^reg(?:\.exe)?\s+add/i.test(line))return 'Definindo '+(name?.[1]||name?.[2]||'a chave do Registro')+(value?' = '+(value[1]??value[2]):'');
 if(/^sc\s+config/i.test(line))return (/start\s*=\s*disabled/i.test(line)?'Desativando serviço ': 'Configurando serviço ')+line.split(/\s+/)[2];
 if(/^sc\s+stop/i.test(line))return 'Parando serviço '+line.split(/\s+/)[2];
 if(/^bcdedit/i.test(line))return 'Alterando configuração de inicialização do Windows';
 if(/^powercfg/i.test(line))return /getactive/i.test(line)?'Consultando plano de energia atual':'Alterando configuração de energia';
 if(/^netsh/i.test(line))return 'Alterando configuração de rede ou firewall';
 if(/^powershell.*Disable-MMAgent/i.test(line))return 'Desativando compressão de memória';
 if(/^fsutil/i.test(line))return 'Consultando ou ajustando comportamento do sistema de arquivos';
 if(/^wmic/i.test(line))return 'Consultando ou ajustando dispositivo pelo WMI';
 if(/^taskkill/i.test(line))return 'Encerrando o processo indicado';
 if(/^del\b/i.test(line))return 'Removendo os arquivos indicados';
 return 'Executando comando do arquivo fornecido';
}
export function prepareBatch(source,{ultimate=false}={}){
 // Adapt only the interactive shell flow; keep every original file separately.
 source=source.replace(/piolho/gi,'Equipe Lamion');
 if(!ultimate)source=source.split(/^:RESTORE\s*$/im)[0];
 const lines=source.split(/\r?\n/),steps=[],output=['@echo off','chcp 65001 >nul'];
 const marker='LAMION_'+randomBytes(12).toString('hex');
 for(let i=0;i<lines.length;i++){
  let line=lines[i],trim=line.trim().replace(/^@/,'');
  if(!trim||/^(rem\b|::|:)/i.test(trim)){output.push(line);continue;}
  if(/^choice\b/i.test(trim)){output.push('cmd /d /c exit 0');continue;}
  line=line.replace(/\bpause\b/gi,'ver >nul').replace(/^net session\s*>nul 2>&1/i,'fltmc >nul 2>&1');
  const cpuForced=isCpuForcingCommand(trim);
  const orphan=/goto\s+:?main\b/i.test(line);
  const unsafeDelete=/^(?:rd|rmdir|deltree|del|\/s)\b/i.test(trim);
  const actionable=/^(reg(?:\.exe)?|sc|powercfg|netsh|bcdedit|fsutil|setx|powershell|wmic|taskkill|cleanmgr|del|rd|rmdir|deltree|\/s)\b/i.test(trim);
  if(cpuForced||orphan||unsafeDelete){const index=steps.length;steps.push({index,line:i+1,command:lines[i],description:cpuForced?'Ignorado: ajuste de CPU removido':orphan?'Ignorado: salto para menu inexistente':'Ignorado: limpeza recursiva antiga; use a aba Limpeza',skipped:true});output.push('echo '+marker+':SKIP:'+index);continue;}
  if(actionable){const index=steps.length;steps.push({index,line:i+1,command:lines[i],description:describeCommand(trim),backup:/^reg(?:\.exe)?\s+export/i.test(trim)});output.push('echo '+marker+':START:'+index);output.push(line);output.push('echo '+marker+':END:'+index+':%errorlevel%');}
  else output.push(line);
 }
 output.push('exit /b 0');
 return {marker,steps,script:output.join('\r\n')+'\r\n'};
}
async function input(kind,value){if(kind==='cmd'&&profiles.includes(value))return {name:value,source:await readFile(new URL(value+'.cmd',sourceRoot),'utf8')};if(kind==='ram'&&[4,6,8,12,16,32].includes(Number(value))){const bytes=await readFile(new URL(value+'GB Ram.reg',sourceRoot));return {name:value+'GB',source:bytes[0]===255&&bytes[1]===254?bytes.toString('utf16le').replace(/^\uFEFF/,''):bytes.toString('utf8')};}throw Error('Arquivo não autorizado.');}
export function normalizeRam(source){return source.replace(/^.*\r?\n/,'Windows Registry Editor Version 5.00\r\n; Equipe Lamion - formato corrigido, valores originais preservados\r\n');}
const quote=s=>"'"+s.replaceAll("'","''")+"'";
async function backupRegistry(job,source){
 const keys=new Set();for(const line of source.split(/\r?\n/)){const m=/^\s*reg(?:\.exe)?\s+(?:add|delete)\s+(?:"([^"]+)"|(\S+))/i.exec(line);if(m)keys.add(m[1]||m[2]);const svc=/^\s*sc\s+(?:config|stop)\s+"?([\w-]+)/i.exec(line);if(svc)keys.add('HKLM\\SYSTEM\\CurrentControlSet\\Services\\'+svc[1]);}
 for(const m of source.matchAll(/^\[(HKEY_[^\]]+)\]/gm))keys.add(m[1]);
 const backup=path.join(job.dir,'backup');await mkdir(backup,{recursive:true});
 const list=[...keys].map((key,index)=>({key,file:String(index).padStart(4,'0')+'.reg'}));await writeFile(path.join(backup,'keys.json'),JSON.stringify(list,null,2));
 // Arguments are application-created paths. No script text comes from IPC.
 const ps=`$items=Get-Content -LiteralPath ${quote(path.join(backup,'keys.json'))} -Raw|ConvertFrom-Json;foreach($i in $items){& reg.exe export $i.key (Join-Path ${quote(backup)} $i.file) /y 2>$null|Out-Null}; & bcdedit.exe /export ${quote(path.join(backup,'boot.bcd'))} 2>$null|Out-Null`;
 await exec(path.join(process.env.SystemRoot||'C:\\Windows','System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(ps,'utf16le').toString('base64')],{windowsHide:true,timeout:180000,maxBuffer:1024*1024});
}
function log(job,type,text,details={}){job.logs.push({sequence:job.logs.length+1,type,text,time:Date.now(),...details});}
export function consumeLine(job,line){const pattern=new RegExp('^'+job.marker+':(START|END|SKIP):(\\d+)(?::(-?\\d+))?$');const match=pattern.exec(line.trim());if(!match){if(line.trim())log(job,'output',line.slice(0,4000));return;}const step=job.steps[Number(match[2])];if(!step)return;if(match[1]==='START'){log(job,'info',step.description,{sourceLine:step.line,command:step.command});}else{job.completed++;if(match[1]==='SKIP'){job.skipped++;log(job,'warning',step.description,{sourceLine:step.line,command:step.command});}else{const code=Number(match[3]);if(code!==0&&!step.backup)job.failed++;log(job,code===0?'success':step.backup?'warning':'error',code===0?'Comando concluído.':step.backup?'Chave ausente ou backup indisponível; consulte a pasta de backup.':'O comando retornou erro '+code+'.',{sourceLine:step.line,exitCode:code});}}}
async function execute(job,source){try{
 await mkdir(job.dir,{recursive:true});log(job,'info','Criando backup das chaves encontradas no arquivo.');await backupRegistry(job,source);log(job,'info','Backups disponíveis em '+path.join(job.dir,'backup'));
 let script;
 if(job.kind==='ram'){const reg=path.join(job.dir,'memory.reg');await writeFile(reg,Buffer.from('\uFEFF'+normalizeRam(source),'utf16le'));const plan=prepareBatch('reg import "memory.reg"');Object.assign(job,{steps:plan.steps,marker:plan.marker});script=plan.script;}
 else{const plan=prepareBatch(source,{ultimate:job.name==='Ultimate'});Object.assign(job,{steps:plan.steps,marker:plan.marker});script=plan.script;}
 await writeFile(path.join(job.dir,'run.cmd'),script,'utf8');job.total=job.steps.length;job.state='running';
 const child=spawn(cmd,['/d','/q','/c','run.cmd'],{cwd:job.dir,windowsHide:true,stdio:['ignore','pipe','pipe']});job.child=child;
 let timedOut=false;const timeout=setTimeout(()=>{timedOut=true;exec(path.join(process.env.SystemRoot||'C:\\Windows','System32/taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{windowsHide:true}).catch(()=>{});},30*60*1000);timeout.unref();
 const streams=[createInterface({input:child.stdout}),createInterface({input:child.stderr})];for(const stream of streams)stream.on('line',line=>consumeLine(job,line));
 const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);});clearTimeout(timeout);for(const stream of streams)stream.close();job.child=null;
 if(timedOut)throw Error('Execução interrompida por limite de 30 minutos. Alterações anteriores podem ter sido aplicadas.');
 job.state=code===0&&job.failed===0?'success':'error';log(job,job.state==='success'?'success':'error',job.state==='success'?'Execução concluída. Reinicie o Windows manualmente quando estiver pronto.':'Execução terminou com falhas. Confira os comandos e códigos de erro no console.');
 }catch(error){job.state='error';log(job,'error',error.message);}finally{job.endedAt=Date.now();await writeFile(path.join(job.dir,'logs.json'),JSON.stringify(job.logs,null,2)).catch(()=>{});}}
export async function profileCommand(channel,payload,owner){
 if(!owner)throw Error('Sessão autenticada necessária.');
 if(channel==='profiles:preview'){const file=await input(payload.kind,payload.value);const plan=payload.kind==='ram'?null:prepareBatch(file.source,{ultimate:file.name==='Ultimate'});return {success:true,name:file.name,commands:plan?.steps||[],registry:payload.kind==='ram'?normalizeRam(file.source):null,warning:file.name==='Ultimate'?'O arquivo inclui alterações de boot, rede e serviços e comandos que desativam Defender e UAC. Contém ajustes repetidos e comandos antigos que podem falhar. Limpezas recursivas antigas e o salto para menu inexistente serão ignorados e registrados.':null};}
 if(channel==='profiles:status'){const job=jobs.get(payload.jobId);if(!job||job.owner!==owner)throw Error('Execução não encontrada nesta conta.');return {success:true,job:{id:job.id,name:job.name,state:job.state,total:job.total,completed:job.completed,failed:job.failed,skipped:job.skipped,logs:job.logs.filter(x=>x.sequence>Number(payload.after||0))}};}
 if(channel!=='profiles:start')throw Error('Operação não reconhecida.');
 for(const j of jobs.values())if(['preparing','running'].includes(j.state))throw Error('Já existe uma execução em andamento. Aguarde a conclusão.');
 const file=await input(payload.kind,payload.value);if(file.name==='Ultimate'&&payload.acknowledgeUltimate!==true)throw Error('Revise e confirme as alterações do Ultimate antes de executar.');
 try{await exec(path.join(process.env.SystemRoot||'C:\\Windows','System32/fltmc.exe'),[],{windowsHide:true,timeout:10000});}catch{throw Error('Feche o painel e execute Lâmion.exe como administrador para aplicar estes arquivos.');}
 const id=randomUUID(),job={id,owner,name:file.name,kind:payload.kind,dir:path.join(root,id),state:'preparing',logs:[],steps:[],total:0,completed:0,failed:0,skipped:0};jobs.set(id,job);log(job,'info','Equipe Lamion · iniciando '+file.name);void execute(job,file.source);for(const [id,j] of jobs)if(j.endedAt&&Date.now()-j.endedAt>86400000)jobs.delete(id);return {success:true,jobId:id};
}
