import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash,randomUUID} from 'node:crypto';
export const feedbackChannel='https://discord.com/channels/1417992587645554821/1436390147452047370';
export function createLocalFeedback({directory=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'Lamion','feedback'),now=Date.now}={}){
 let queue=Promise.resolve();
 function access(user,action='status'){const task=queue.then(async()=>{if(!/^\d{15,22}$/.test(user.id||''))throw Error('Conta Discord inválida.');await fs.mkdir(directory,{recursive:true});const file=path.join(directory,createHash('sha256').update(user.id).digest('hex')+'.json');let record;try{record=JSON.parse(await fs.readFile(file,'utf8'));}catch(error){if(error.code!=='ENOENT')throw Error('Não foi possível ler o prazo salvo.');record={firstEnteredAt:now(),deadlineAt:now()+1800000};}
 if(action==='open'&&now()>=record.deadlineAt&&!record.completedAt&&!record.releaseAt)record.releaseAt=now()+30000;
 if(record.releaseAt&&now()>=record.releaseAt&&!record.completedAt)record.completedAt=now();
 const temporary=file+'.'+randomUUID()+'.tmp';await fs.writeFile(temporary,JSON.stringify(record));await fs.rename(temporary,file);
 return {enabled:true,configured:true,channelUrl:feedbackChannel,completed:Boolean(record.completedAt),required:!record.completedAt&&now()>=record.deadlineAt,remainingMs:Math.max(0,record.deadlineAt-now()),releaseRemainingMs:record.releaseAt?Math.max(0,record.releaseAt-now()):null};});queue=task.catch(()=>{});return task;}
 return {access};
}
