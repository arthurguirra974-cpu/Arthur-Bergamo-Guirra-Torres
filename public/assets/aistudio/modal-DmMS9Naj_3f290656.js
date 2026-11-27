import{j as r,l as i}from"./index-XANPtlrG.js";function c({open:e,onClose:a,children:s}){return r.useEffect(()=>{const t=n=>{n.key==="Escape"&&a()};return e&&window.addEventListener("keydown",t),()=>window.removeEventListener("keydown",t)},[e,a]),i.jsx("div",{onClick:a,className:`
        fixed inset-0 flex justify-center items-center z-50 transition-all
        ${e?"visible bg-black/60 backdrop-blur-xs":"invisible bg-black/0"}
      `,children:i.jsx("div",{onClick:t=>t.stopPropagation(),className:`
          transform transition-all
          duration-300 ease-out
          ${e?"opacity-100 scale-100 translate-y-0":"opacity-0 scale-95 translate-y-4"}
        `,children:s})})}export{c as M};
