import {lexer} from './marked.esm.js';
// Render tokens as text and React elements; never execute HTML supplied by the model.
export function renderMarkdown(source,e){
 const inline=tokens=>(tokens||[]).map((t,i)=>{
  const node=(tag,props,...children)=>e(tag,{key:i,...props},...children);
  const children=()=>inline(t.tokens);
  switch(t.type){
   case 'strong':return node('strong',{},...children());
   case 'em':return node('em',{},...children());
   case 'del':return node('del',{},...children());
   case 'codespan':return node('code',{},t.text);
   case 'br':return node('br',{});
   case 'link':{let url;try{url=new URL(t.href);}catch{}return url&&['https:','http:','mailto:'].includes(url.protocol)?node('a',{href:url.href,target:'_blank',rel:'noopener noreferrer'},...children()):node('span',{},...children());}
   case 'image':return t.text||'';
   case 'escape':return t.text;
   case 'html':return t.raw;
   default:return t.tokens?children():t.text||t.raw||'';
  }
 });
 const blocks=tokens=>(tokens||[]).map((t,i)=>{
  const node=(tag,props,...children)=>e(tag,{key:i,...props},...children);
  switch(t.type){
   case 'space':return null;
   case 'heading':return node('h'+Math.min(6,t.depth),{},...inline(t.tokens));
   case 'paragraph':return node('p',{},...inline(t.tokens));
   case 'text':return t.tokens?node('span',{},...inline(t.tokens)):t.text;
   case 'code':return node('pre',{},e('code',{},t.text));
   case 'blockquote':return node('blockquote',{},...blocks(t.tokens));
   case 'hr':return node('hr',{});
   case 'list':return node(t.ordered?'ol':'ul',t.ordered?{start:t.start}:{},...t.items.map((item,j)=>e('li',{key:j},item.task?(item.checked?'☑ ':'☐ '):null,...blocks(item.tokens))));
   case 'table':return node('div',{className:'ai-table-wrap'},e('table',{},e('thead',{},e('tr',{},...t.header.map((cell,j)=>e('th',{key:j},...inline(cell.tokens))))),e('tbody',{},...t.rows.map((row,j)=>e('tr',{key:j},...row.map((cell,k)=>e('td',{key:k},...inline(cell.tokens))))))));
   case 'html':return node('p',{},t.raw);
   default:return node('p',{},t.raw||t.text||'');
  }
 });
 return blocks(lexer(String(source),{gfm:true,breaks:true}));
}
