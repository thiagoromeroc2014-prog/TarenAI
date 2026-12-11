const API_URL="https://tarenai-backend.onrender.com/api/chat/stream";
const REFERENCE_IMAGES_URL="https://tarenai-backend.onrender.com/api/reference-images";
const welcome=document.getElementById("welcome");
const conversation=document.getElementById("conversation");
const messages=document.getElementById("messages");
const recentList=document.getElementById("recentList");
const sidebar=document.getElementById("sidebar");
const toast=document.getElementById("toast");
let chats=[];
let currentChat=null;
let sending=false;
let lastAnswer="";
let speechActive=false;
let activeSpeechButton=null;
let activeUtterance=null;
let voiceReplyNext=false;
let recognition=null;
let listeningButton=null;
let supabaseClient=null;
let currentSession=null;
let chatsOwner=null;
let chatSaveQueue=Promise.resolve();
let pendingEmail="";
let pendingAttachments=[];
let recentAttachments=[];
let thinkingModeEnabled=false;
let codeModeEnabled=false;
let composerModeMenu=null;
function setComposerMode(mode){
  thinkingModeEnabled=mode==="think";
  codeModeEnabled=mode==="code";
  document.querySelectorAll(".think-button").forEach(button=>{
    const label=button.querySelector("span");
    if(label)label.textContent=codeModeEnabled?"Code":"Pensar";
    button.classList.toggle("is-active",thinkingModeEnabled||codeModeEnabled);
    button.classList.toggle("is-code",codeModeEnabled);
    button.setAttribute("aria-pressed",String(thinkingModeEnabled||codeModeEnabled));
    button.title=codeModeEnabled?"Modo Code activado":thinkingModeEnabled?"Modo Pensar activado":"Elegir modo";
    const svg=button.querySelector("svg");
    if(svg)svg.innerHTML=codeModeEnabled
      ?'<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>'
      :'<path d="M9 3a4 4 0 0 0-4 4 4 4 0 0 0 0 8 4 4 0 0 0 4 4M15 3a4 4 0 0 1 4 4 4 4 0 0 1 0 8 4 4 0 0 1-4 4M9 3v18M15 3v18"/>';
  });
}
function closeComposerModeMenu(){
  composerModeMenu?.remove();
  composerModeMenu=null;
}
function openComposerModeMenu(button){
  closeComposerModeMenu();
  const menu=document.createElement("div");
  menu.className="composer-mode-menu";
  const options=[
    {mode:"code",label:"Code",icon:'<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>'},
    {mode:"think",label:"Pensar",icon:'<path d="M9 3a4 4 0 0 0-4 4 4 4 0 0 0 0 8 4 4 0 0 0 4 4M15 3a4 4 0 0 1 4 4 4 4 0 0 1 0 8 4 4 0 0 1-4 4M9 3v18M15 3v18"/>'}
  ];
  options.forEach(option=>{
    const item=document.createElement("button");
    item.type="button";
    item.className="composer-mode-option"+((option.mode==="code"&&codeModeEnabled)||(option.mode==="think"&&thinkingModeEnabled)?" is-active":"");
    item.innerHTML='<svg viewBox="0 0 24 24">'+option.icon+'</svg><span>'+option.label+'</span>';
    item.addEventListener("click",event=>{
      event.preventDefault();event.stopPropagation();
      setComposerMode(option.mode);closeComposerModeMenu();
    });
    menu.append(item);
  });
  document.body.append(menu);
  const rect=button.getBoundingClientRect(),box=menu.getBoundingClientRect();
  menu.style.left=Math.max(8,Math.min(innerWidth-box.width-8,rect.left+rect.width-box.width))+"px";
  menu.style.top=Math.max(8,rect.top-box.height-9)+"px";
  composerModeMenu=menu;
  const dismiss=event=>{
    if(!menu.contains(event.target)&&!button.contains(event.target)){
      closeComposerModeMenu();document.removeEventListener("pointerdown",dismiss);
    }
  };
  setTimeout(()=>document.addEventListener("pointerdown",dismiss),0);
}
document.querySelectorAll(".think-button").forEach(button=>{
  button.addEventListener("click",event=>{
    event.preventDefault();event.stopPropagation();
    openComposerModeMenu(button);
  });
});
try{recentAttachments=JSON.parse(localStorage.getItem('taren_recent_attachments')||'[]').slice(0,8);}catch{recentAttachments=[];}
let attachmentButtonsBound=false;
function bindAttachmentButtons(){
  if(attachmentButtonsBound)return;
  attachmentButtonsBound=true;
  document.querySelectorAll(".plus-button").forEach(button=>{
    button.addEventListener("click",event=>{
      event.preventDefault();
      event.stopPropagation();
      openAttachmentMenu(button);
    });
  });
}
bindAttachmentButtons();


const authBackdrop=document.getElementById("authBackdrop");
const authStatus=document.getElementById("authStatus");

function notify(message){
  toast.textContent=message;
  toast.classList.add("show");
  clearTimeout(notify.timer);
  notify.timer=setTimeout(()=>toast.classList.remove("show"),1900);
}
function newChat(){
  if(window.speechSynthesis) window.speechSynthesis.cancel();
  currentChat=null;
  lastAnswer="";
  messages.replaceChildren();
  conversation.hidden=true;
  welcome.hidden=false;
  document.getElementById("messageInput").value="";
  document.getElementById("messageInputBottom").value="";
  document.getElementById("messageInput").focus();
  document.querySelectorAll(".nav-item").forEach(x=>x.classList.remove("selected"));
  document.getElementById("newChatButton").classList.add("selected");
}
function createChat(){
  const chat={id:crypto.randomUUID(),title:"Chat nuevo",messages:[]};
  chats.unshift(chat);
  currentChat=chat;
  renderRecent();
  return chat;
}
function renderRecent(){
  recentList.replaceChildren();
  if(!chats.length){
    const empty=document.createElement("div");
    empty.className="recent-empty";
    empty.textContent="Tus conversaciones aparecerán aquí.";
    recentList.append(empty);
    return;
  }
  [...chats].sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)).forEach(chat=>{
    const row=document.createElement("div");
    row.className="recent-chat-row"+(chat.locked?" is-locked":"");
    const open=document.createElement("button");
    open.className="recent-chat";
    open.type="button";
    open.title=chat.title;
    open.textContent=(chat.locked?"🔒 ":"")+chat.title;
    open.addEventListener("click",()=>openChat(chat));
    row.append(open);
    if(chat.pinned){
      const pinned=document.createElement("span");
      pinned.className="recent-pinned-indicator";
      pinned.title="Chat fijado";
      pinned.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 3 5 5-4 1-4 4-1 5-2-2-4 5-1-1 5-4-2-2 5-1 4-4z"/></svg>';
      row.append(pinned);
    }
    const pin=document.createElement("button");
    pin.className="recent-action recent-pin";
    pin.type="button";
    pin.title=chat.pinned?"Desfijar chat":"Fijar chat";
    pin.setAttribute("aria-label",pin.title);
    pin.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 3 5 5-4 1-4 4-1 5-2-2-4 5-1-1 5-4-2-2 5-1 4-4z"/></svg>';
    pin.addEventListener("click",event=>{event.stopPropagation();chat.pinned=!chat.pinned;persistChat(chat).catch(()=>notify("No se pudo guardar el cambio."));renderRecent();});
    row.append(pin);
    const more=document.createElement("button");
    more.className="recent-action recent-more";
    more.type="button";
    more.title="Opciones del chat";
    more.setAttribute("aria-label","Opciones del chat");
    more.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
    more.addEventListener("click",event=>{event.stopPropagation();showChatMenu(chat,row);});
    row.append(more);
    recentList.append(row);
  });
}
function chatMenuButton(label,symbol,action,extraClass=""){
  const button=document.createElement("button");
  button.type="button";
  button.className="chat-context-item "+extraClass;
  button.innerHTML='<span class="chat-context-symbol" aria-hidden="true">'+symbol+'</span><span>'+label+'</span>';
  button.addEventListener("click",event=>{event.stopPropagation();action();});
  return button;
}
function showChatMenu(chat,row){
  document.querySelectorAll(".chat-context-menu").forEach(menu=>menu.remove());
  const menu=document.createElement("div");
  menu.className="chat-context-menu";
  const close=()=>menu.remove();
  menu.append(
    chatMenuButton(chat.pinned?"Desfijar":"Fijar",'<svg viewBox="0 0 24 24"><path d="m16 3 5 5-4 1-4 4-1 5-2-2-4 5-1-1 5-4-2-2 5-1 4-4z"/></svg>',()=>{chat.pinned=!chat.pinned;close();persistChat(chat).catch(()=>notify("No se pudo guardar el cambio."));renderRecent();}),
    chatMenuButton("Renombrar",'<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>',()=>{const name=prompt("Escribe el nuevo nombre del chat:",chat.title);if(name&&name.trim()){chat.title=name.trim().slice(0,200);persistChat(chat).catch(()=>notify("No se pudo guardar el nombre."));renderRecent();}close();}),
    chatMenuButton("Compartir",'<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.7 6.8-4.4m-6.8 7 6.8 4.4"/></svg>',async()=>{close();const text=chat.title+"\n\n"+chat.messages.map(m=>(m.role==="user"?"Tú":"Taren")+": "+m.text).join("\n\n");try{if(navigator.share)await navigator.share({title:chat.title,text});else{await navigator.clipboard.writeText(text);notify("Conversación copiada para compartir.");}}catch(error){if(error.name!=="AbortError")notify("No se pudo compartir el chat.");}}),
    chatMenuButton(chat.locked?"Desbloquear":"Bloquear",'<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',()=>{chat.locked=!chat.locked;close();persistChat(chat).catch(()=>notify("No se pudo guardar el cambio."));renderRecent();}),
    chatMenuButton("Mover a un proyecto",'<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',()=>{const project=prompt("Nombre del proyecto (déjalo vacío para quitarlo):",chat.project||"");if(project!==null){chat.project=project.trim().slice(0,80);persistChat(chat).catch(()=>notify("No se pudo guardar el proyecto."));renderRecent();}close();}),
    chatMenuButton("Eliminar",'<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg>',async()=>{close();try{const response=await fetch("https://tarenai-backend.onrender.com/api/chats/"+encodeURIComponent(chat.id),{method:"DELETE",headers:{"Authorization":"Bearer "+currentSession.access_token}});if(!response.ok)throw new Error();chats=chats.filter(item=>item.id!==chat.id);if(currentChat?.id===chat.id)newChat();renderRecent();}catch{notify("No se pudo eliminar el chat.");}}, "is-danger")
  );
  document.body.append(menu);
  const anchor=row.getBoundingClientRect();
  const menuRect=menu.getBoundingClientRect();
  const left=Math.max(8,Math.min(window.innerWidth-menuRect.width-8,anchor.right-menuRect.width));
  const top=Math.max(8,Math.min(window.innerHeight-menuRect.height-8,anchor.top-menuRect.height/2+anchor.height/2));
  menu.style.left=left+"px";
  menu.style.top=top+"px";
  const dismiss=event=>{if(!menu.contains(event.target)&&event.target!==row.querySelector(".recent-more")){close();document.removeEventListener("click",dismiss);}};
  setTimeout(()=>document.addEventListener("click",dismiss),0);
}
function openChat(chat){
  currentChat=chat;
  welcome.hidden=true;
  conversation.hidden=false;
  messages.replaceChildren();
  chat.messages.forEach(item=>addMessage(item.role,item.text,false));
  lastAnswer=[...chat.messages].reverse().find(item=>item.role==="assistant")?.text||"";
}
function escapeHTML(value){
  return String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function formatInlineMarkdown(value){
  const mathTokens=[];
  const protectedValue=String(value).replace(/\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|\$\$[\s\S]+?\$\$/g,match=>{
    const token="TAREN_MATH_TOKEN_"+mathTokens.length+"_END";
    mathTokens.push(match);
    return token;
  });
  let safe=escapeHTML(protectedValue);
  safe=safe.replace(/\[\[imagen:\s*([^\]]+)\]\]/gi,(_,query)=>'<span class="reference-inline-slot" data-query="'+query.trim().replace(/"/g,'&quot;')+'"></span>');
  safe=safe.replace(/`([^`]+)`/g,'<code>$1</code>');
  safe=safe.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/gi,(_,alt,url)=>'<a class="inline-reference-link" href="'+url+'" target="_blank" rel="noopener noreferrer"><img class="inline-reference-image" src="'+url+'" alt="'+alt+'" loading="lazy" referrerpolicy="no-referrer"></a>');
  safe=safe.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi,(_,label,url)=>{
    const isImage=/\.(?:avif|gif|jpe?g|png|webp)(?:[?#].*)?$/i.test(url)||/^https?:\/\/images?\./i.test(url)||/\/image(?:s)?\//i.test(url);
    if(isImage)return '<a class="inline-reference-link" href="'+url+'" target="_blank" rel="noopener noreferrer"><img class="inline-reference-image" src="'+url+'" alt="Imagen de referencia" loading="lazy" decoding="async" referrerpolicy="no-referrer"></a>';
    return '<a class="formatted-link" href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
  });
  safe=safe.replace(/\\([*_~])/g,'$1');
  safe=safe.replace(/\*\*([^*\n](?:[^\n]*?[^*\n])?)\*\*/g,'<strong>$1</strong>');
  safe=safe.replace(/__([^_\n](?:[^\n]*?[^_\n])?)__/g,'<strong>$1</strong>');
  safe=safe.replace(/(^|[\s(])\/\/(.+?)\/\/(?=$|[\s).,!?:;])/g,'$1<em>$2</em>');
  safe=safe.replace(/(^|[^*])\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\*)/g,'$1<em>$2</em>');
  safe=safe.replace(/(^|[^_])_(?!\s)([^_\n]+?)(?<!\s)_(?!_)/g,'$1<em>$2</em>');
  safe=safe.replace(/~~([^~\n]+)~~/g,'<del>$1</del>');
  safe=safe.replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu,'$1<span class="inline-hashtag">#$2</span>');
  mathTokens.forEach((math,index)=>{safe=safe.replace("TAREN_MATH_TOKEN_"+index+"_END",escapeHTML(math));});
  return safe;
}
function typesetMathWhenReady(element){
  if(!element)return;
  clearTimeout(element._mathTypesetTimer);
  element._mathTypesetTimer=setTimeout(()=>{
    if(!window.MathJax?.typesetPromise){
      element._mathTypesetRetries=(element._mathTypesetRetries||0)+1;
      if(element._mathTypesetRetries<=20)typesetMathWhenReady(element);
      return;
    }
    element._mathTypesetRetries=0;
    window.MathJax.typesetClear?.([element]);
    window.MathJax.typesetPromise([element]).catch(error=>console.warn("No se pudo renderizar una fórmula:",error));
  },90);
}
function renderFormattedText(element,value){
  const lines=String(value??"").replace(/\r/g,"").split("\n");
  const output=[];
  let paragraph=[];
  let listType=null;
  let listItems=[];
  let listStart=1;
  let codeLines=[];
  let codeLanguage="";
  let inCode=false;
  const flushParagraph=()=>{if(paragraph.length){output.push("<p>"+paragraph.map(formatInlineMarkdown).join("<br>")+"</p>");paragraph=[];}};
  const flushList=()=>{
    if(!listItems.length)return;
    const tag=listType==="ol"?"ol":"ul";
    const startAttr=tag==="ol"&&listStart!==1?' start="'+listStart+'"':"";
    output.push("<"+tag+startAttr+">"+listItems.map(item=>"<li>"+item+"</li>").join("")+"</"+tag+">");
    listItems=[];listType=null;listStart=1;
  };
  const flushCode=()=>{
    const lang=codeLanguage.replace(/[^a-z0-9_+-]/gi,"").slice(0,24);
    output.push('<pre class="code-block"><code'+(lang?' class="language-'+lang+'"':'')+'>'+escapeHTML(codeLines.join("\n"))+"</code></pre>");
    codeLines=[];codeLanguage="";
  };
  const isTableRow=line=>/^\s*\|?.+\|.+\|?\s*$/.test(line);
  const isTableDivider=line=>/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
  const cells=line=>line.trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map(cell=>cell.trim());
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    const trimmed=line.trim();
    const isFence=trimmed.startsWith("~~~")||trimmed.charCodeAt(0)===96&&trimmed.charCodeAt(1)===96&&trimmed.charCodeAt(2)===96;
    if(isFence){
      if(inCode){flushCode();inCode=false;}
      else{flushParagraph();flushList();inCode=true;codeLanguage=trimmed.slice(3).trim().split(/\s+/)[0]||"";}
      continue;
    }
    if(inCode){codeLines.push(line);continue;}
    if(!trimmed){flushParagraph();flushList();continue;}
    if(isTableRow(line)&&i+1<lines.length&&isTableDivider(lines[i+1])){
      flushParagraph();flushList();
      const headers=cells(line), rows=[];
      i+=2;
      while(i<lines.length&&isTableRow(lines[i])&&lines[i].includes("|")&&lines[i].trim()){
        rows.push(cells(lines[i]));i++;
      }
      i--;
      const head="<thead><tr>"+headers.map(cell=>"<th>"+formatInlineMarkdown(cell)+"</th>").join("")+"</tr></thead>";
      const body=rows.length?"<tbody>"+rows.map(row=>"<tr>"+headers.map((_,index)=>"<td>"+formatInlineMarkdown(row[index]||"")+"</td>").join("")+"</tr>").join("")+"</tbody>":"";
      output.push('<div class="markdown-table-wrap"><table class="markdown-table">'+head+body+"</table></div>");
      continue;
    }
    if(/^(?:---+|\*\*\*+|___+)\s*$/.test(trimmed)){flushParagraph();flushList();output.push("<hr>");continue;}
    const heading=trimmed.match(/^(#{1,6})\s+(.+)$/);
    if(heading){flushParagraph();flushList();const level=heading[1].length;output.push("<h"+level+">"+formatInlineMarkdown(heading[2])+"</h"+level+">");continue;}
    if(/^\s*>/.test(line)){flushParagraph();flushList();const quote=[];while(i<lines.length&&/^\s*>/.test(lines[i]))quote.push(lines[i++].replace(/^\s*>\s?/,""));i--;output.push("<blockquote>"+quote.map(part=>"<p>"+formatInlineMarkdown(part)+"</p>").join("")+"</blockquote>");continue;}
    const task=trimmed.match(/^[-*+]\s+\[([ xX])\]\s+(.+)$/);
    if(task){flushParagraph();if(listType!=="ul"){flushList();listType="ul";}listItems.push('<label class="markdown-task"><input type="checkbox" disabled'+(task[1].toLowerCase()==="x"?" checked":"")+"><span>"+formatInlineMarkdown(task[2])+"</span></label>");continue;}
    const unordered=trimmed.match(/^[-*+]\s+(.+)$/);
    const ordered=trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if(unordered||ordered){
      flushParagraph();
      const nextType=unordered?"ul":"ol";
      if(listType&&listType!==nextType)flushList();
      if(!listType){listType=nextType;if(ordered)listStart=Number(ordered[1])||1;}
      listItems.push(formatInlineMarkdown((unordered||ordered)[2]|| (unordered||ordered)[1]));
      continue;
    }
    flushList();paragraph.push(line);
  }
  if(inCode)flushCode();
  flushParagraph();flushList();
  element.innerHTML=output.join("");
  typesetMathWhenReady(element);
}
function addMessage(role,text,save=true){
  const wrap=document.createElement("article");
  wrap.className="message "+role;
  const body=document.createElement("div");
  body.className="message-body";
  renderFormattedText(body,text);
  wrap.append(body);
  if(role==="user"){
    const actions=document.createElement("div");
    actions.className="message-actions user-message-actions";
    const edit=document.createElement("button");
    edit.className="message-action";
    edit.type="button";
    edit.title="Editar mensaje";
    edit.setAttribute("aria-label","Editar mensaje");
    edit.innerHTML='<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>';
    edit.addEventListener("click",()=>{
      if(!currentChat||sending)return;
      const messageIndex=[...messages.children].indexOf(wrap);
      if(messageIndex<0)return;
      const input=document.getElementById(conversation.hidden?"messageInput":"messageInputBottom");
      input.value=text;
      currentChat.messages.splice(messageIndex);
      let node=wrap;
      while(node){const next=node.nextElementSibling;node.remove();node=next;}
      persistChat(currentChat).catch(error=>console.warn("No se pudo guardar la edición:",error));
      input.focus();
      notify("Edita el mensaje y vuelve a enviarlo.");
    });
    actions.append(edit);
    wrap.append(actions);
  }
  if(role==="assistant"){
    const actions=document.createElement("div");
    actions.className="message-actions";
    const makeAction=(label,icon,handler)=>{
      const button=document.createElement("button");
      button.className="message-action";
      button.type="button";
      button.setAttribute("aria-label",label);
      button.title=label;
      button.innerHTML=icon;
      button.addEventListener("click",handler);
      actions.append(button);
      return button;
    };
    makeAction("Copiar respuesta",'<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',()=>{
      const value=body.textContent||"";
      if(navigator.clipboard?.writeText) navigator.clipboard.writeText(value).then(()=>notify("Respuesta copiada.")).catch(()=>notify("No se pudo copiar la respuesta."));
      else notify("Tu navegador no permite copiar desde aquí.");
    });
    const like=makeAction("Me gusta",'<svg viewBox="0 0 24 24"><path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 5-8 2 1-1 7h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/></svg>',()=>{
      const selected=!like.classList.contains("selected");
      like.classList.toggle("selected",selected);
      dislike.classList.remove("selected");
      notify(selected?"¡Gracias por tu valoración!":"Valoración quitada.");
    });
    const dislike=makeAction("No me gusta",'<svg viewBox="0 0 24 24"><path d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3Zm0 0 5 8 2-1-1-7h6a2 2 0 0 0 2-2l-2-7a2 2 0 0 0-2-2H7"/></svg>',()=>{
      const selected=!dislike.classList.contains("selected");
      dislike.classList.toggle("selected",selected);
      like.classList.remove("selected");
      notify(selected?"Gracias por tus comentarios.":"Valoración quitada.");
    });
    const readButton=makeAction("Leer en voz alta",'<svg viewBox="0 0 24 24"><path d="M4 10v4h3l5 4V6l-5 4H4Z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a8.5 8.5 0 0 1 0 11"/></svg>',()=>{
      if(speechActive&&activeSpeechButton===readButton){
        window.speechSynthesis.cancel();
        speechActive=false;
        activeSpeechButton=null;
        activeUtterance=null;
        readButton.classList.remove("speaking");
        readButton.title="Leer en voz alta";
        readButton.setAttribute("aria-label","Leer en voz alta");
        readButton.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 10v4h3l5 4V6l-5 4H4Z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a8.5 8.5 0 0 1 0 11"/></svg>';
      }else speak(body.textContent||"",readButton);
    });
    makeAction("Compartir",'<svg viewBox="0 0 24 24"><path d="M12 16V3m-5 5 5-5 5 5"/><path d="M5 13v7h14v-7"/></svg>',()=>{
      const value=body.textContent||"";
      if(navigator.share) navigator.share({title:"Respuesta de Taren AI",text:value}).catch(()=>{});
      else if(navigator.clipboard?.writeText) navigator.clipboard.writeText(value).then(()=>notify("Respuesta copiada para compartir."));
      else notify("Compartir no está disponible en este navegador.");
    });
    const more=document.createElement("button");
    more.className="message-action more-action";
    more.type="button";
    more.setAttribute("aria-label","Más opciones");
    more.title="Más opciones";
    more.innerHTML='<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>';
    const menu=document.createElement("div");
    menu.className="message-more-menu";
    menu.hidden=true;
    const stamp=document.createElement("div");
    stamp.className="message-menu-time";
    stamp.textContent="Hoy, "+new Intl.DateTimeFormat("es-CL",{hour:"numeric",minute:"2-digit"}).format(new Date());
    menu.append(stamp);
    const retry=document.createElement("button");
    retry.type="button";
    retry.textContent="↻  Reintentar respuesta";
    retry.addEventListener("click",()=>{
      menu.hidden=true;
      const previous=wrap.previousElementSibling;
      const lastUser=currentChat?.messages?.[currentChat.messages.length-2];
      if(!lastUser||lastUser.role!=="user"){notify("No encontré el mensaje para reintentar.");return;}
      const prompt=lastUser.text;
      currentChat.messages.splice(-2,2);
      if(previous?.classList.contains("user"))previous.remove();
      wrap.remove();
      const input=document.getElementById(conversation.hidden?"messageInput":"messageInputBottom");
      input.value=prompt;
      sendMessage(input);
    });
    const fresh=document.createElement("button");
    fresh.type="button";
    fresh.textContent="✧  Continuar en un chat nuevo";
    fresh.addEventListener("click",()=>{menu.hidden=true;newChat();});
    menu.append(retry,fresh);
    more.addEventListener("click",event=>{
      event.stopPropagation();
      document.querySelectorAll(".message-more-menu").forEach(other=>{if(other!==menu)other.hidden=true;});
      menu.hidden=!menu.hidden;
    });
    document.addEventListener("click",event=>{if(!menu.contains(event.target)&&!more.contains(event.target))menu.hidden=true;});
    actions.append(more,menu);
    wrap.append(actions);
  }
  messages.append(wrap);
  messages.scrollTop=messages.scrollHeight;
  if(save && currentChat) currentChat.messages.push({role,text});
  return {wrap,body};
}
function speak(text,button=null){
  if(!("speechSynthesis" in window)){notify("La voz no está disponible en este navegador.");return;}
  window.speechSynthesis.cancel();
  if(activeSpeechButton){
    activeSpeechButton.classList.remove("speaking");
    activeSpeechButton.title="Leer en voz alta";
    activeSpeechButton.setAttribute("aria-label","Leer en voz alta");
    activeSpeechButton.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 10v4h3l5 4V6l-5 4H4Z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a8.5 8.5 0 0 1 0 11"/></svg>';
  }
  const utterance=new SpeechSynthesisUtterance(text);
  const spanishVoice=window.speechSynthesis.getVoices().find(voice=>voice.lang?.toLowerCase().startsWith("es"));
  if(spanishVoice) utterance.voice=spanishVoice;
  utterance.lang=spanishVoice?.lang||"es-CL";
  utterance.rate=1;
  activeUtterance=utterance;
  activeSpeechButton=button;
  if(button){
    button.classList.add("speaking");
    button.title="Detener lectura";
    button.setAttribute("aria-label","Detener lectura");
    button.innerHTML='<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
  }
  utterance.onstart=()=>speechActive=true;
  const reset=()=>{
    if(activeUtterance!==utterance)return;
    speechActive=false;
    activeUtterance=null;
    if(activeSpeechButton){
      activeSpeechButton.classList.remove("speaking");
      activeSpeechButton.title="Leer en voz alta";
      activeSpeechButton.setAttribute("aria-label","Leer en voz alta");
      activeSpeechButton.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 10v4h3l5 4V6l-5 4H4Z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a8.5 8.5 0 0 1 0 11"/></svg>';
      activeSpeechButton=null;
    }
  };
  utterance.onend=reset;
  utterance.onerror=reset;
  window.speechSynthesis.speak(utterance);
}
function startVoiceInput(button){
  const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SpeechRecognition){notify("Tu navegador no admite dictado por voz. Prueba con Google Chrome.");return;}
  if(recognition){recognition.stop();return;}
  if(!currentSession){openAuthModal();notify("Inicia sesión para hablar con Taren.");return;}
  recognition=new SpeechRecognition();
  recognition.lang="es-CL";
  recognition.continuous=false;
  recognition.interimResults=true;
  listeningButton=button;
  let finalTranscript="";
  button.classList.add("listening");
  button.setAttribute("aria-label","Dejar de escuchar");
  notify("Te escucho… habla ahora.");
  recognition.onresult=event=>{
    let interim="";
    for(let i=event.resultIndex;i<event.results.length;i++){
      const part=event.results[i][0].transcript;
      if(event.results[i].isFinal) finalTranscript+=part;
      else interim+=part;
    }
    const input=conversation.hidden?document.getElementById("messageInput"):document.getElementById("messageInputBottom");
    input.value=(finalTranscript||interim).trim();
  };
  recognition.onerror=event=>{
    if(event.error!=="no-speech"&&event.error!=="aborted")notify("No pude escuchar bien. Revisa el permiso del micrófono e inténtalo otra vez.");
  };
  recognition.onend=()=>{
    const activeButton=listeningButton;
    if(activeButton){activeButton.classList.remove("listening");activeButton.setAttribute("aria-label","Hablar con Taren");}
    recognition=null;
    listeningButton=null;
    const spoken=finalTranscript.trim();
    if(spoken){
      const input=conversation.hidden?document.getElementById("messageInput"):document.getElementById("messageInputBottom");
      input.value=spoken;
      voiceReplyNext=true;
      sendMessage(input,{voice:true});
    }
  };
  try{recognition.start();}catch(error){recognition=null;button.classList.remove("listening");notify("No se pudo activar el micrófono.");}
}
async function readStream(response,onText){
  if(!response.ok){
    let detail="No se pudo conectar con Taren AI.";
    try{const data=await response.json();detail=data.detail||detail;}catch{}
    throw new Error(detail);
  }
  if(!response.body) throw new Error("El servidor no devolvió una respuesta.");
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let buffer="";
  while(true){
    const {value,done}=await reader.read();
    if(done) break;
    buffer+=decoder.decode(value,{stream:true});
    const events=buffer.split("\n\n");
    buffer=events.pop()||"";
    for(const event of events){
      const line=event.split("\n").find(x=>x.startsWith("data:"));
      if(!line) continue;
      const payload=line.slice(5).trim();
      if(!payload) continue;
      const data=JSON.parse(payload);
      if(data.error) throw new Error(data.error);
      if(data.text) onText(data.text);
    }
  }
}

function shouldShowReferenceImages(prompt){
  const value=String(prompt||"").toLowerCase();
  const explicit=/(imagen|imágenes|foto|fotos|fotografía|muéstrame|mostrar|cómo se ve|como se ve|qué aspecto tiene|apariencia|identifica|reconoce)/i.test(value);
  const visualTopics=/(avión|aviones|aeronave|helicóptero|aeropuerto|cámara|cámaras|teléfono|celular|smartphone|computador|computadora|pc gamer|monitor|auto|automóvil|coche|moto|motocicleta|barco|tren|animal|perro|gato|ave|pájaro|insecto|planta|flor|árbol|montaña|playa|ciudad|país|monumento|edificio|arquitectura|planeta|estrella|galaxia|dinosaurio|ropa|zapatilla|zapatillas|videojuego|personaje|escultura|pintura|obra de arte|persona|famoso|famosa|cantante|actor|actriz|youtuber|deportista|futbolista|jugador|presidente|artista|inventor|científico|cientifico|waffle|waffles|panqueque|panqueques|pizza|torta|pastel|galleta|galletas|comida|postre|receta|hamburguesa|ensalada|sopa)/i.test(value);
  const visualQuestion=/(qué es|que es|quién es|quien es|cuál es|cual es|cuáles son|cuales son|háblame de|hablame de|explícame|explicame|cómo es|como es|tipos de|modelos de|diferencia entre|receta|hacer|preparar|cocinar|cómo hacer|como hacer|paso a paso)/i.test(value);
  const nonVisual=/(resuelve|calcula|cuánto es|cuanto es|deriva|integra|código|codigo|programa|error en|corrige este)/i.test(value);
  return !nonVisual&&(explicit||(visualTopics&&visualQuestion));
}
async function fetchReferenceImageCandidates(query,accessToken){
  const response=await fetch(REFERENCE_IMAGES_URL,{
    method:"POST",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+accessToken},
    body:JSON.stringify({query:String(query||"").slice(0,220)})
  });
  if(!response.ok)throw new Error("La búsqueda de imágenes respondió "+response.status);
  const data=await response.json();
  return Array.isArray(data.images)?data.images:[];
}
async function getLoadableImages(items,limit=3){
  const candidates=items.filter(item=>item&&typeof item.url==="string"&&/^https?:\/\//i.test(item.url)).slice(0,8);
  const checked=await Promise.all(candidates.map(item=>new Promise(resolve=>{
    const probe=new Image();
    probe.referrerPolicy="no-referrer";
    probe.decoding="async";
    probe.onload=()=>resolve({...item,_preloadedImage:probe});
    probe.onerror=()=>resolve(null);
    probe.src=item.url;
  })));
  return checked.filter(Boolean).slice(0,limit);
}
function makeReferenceFigure(item,small=false){
  const figure=document.createElement("figure");
  figure.className=small?"reference-image-card reference-image-card-small":"reference-image-card";
  const link=document.createElement("a");
  link.href=item.url;link.target="_blank";link.rel="noopener noreferrer";
  const image=item._preloadedImage||new Image();
  image.alt="Imagen de referencia";
  image.loading="eager";
  image.decoding="async";
  image.referrerPolicy="no-referrer";
  if(!item._preloadedImage)image.src=item.url;
  link.append(image);figure.append(link);
  return figure;
}
async function loadReferenceImages(messageElement,prompt,accessToken){
  if(!shouldShowReferenceImages(prompt))return;
  try{
    const candidates=await fetchReferenceImageCandidates(prompt,accessToken);
    const images=await getLoadableImages(candidates,3);
    if(images.length<3)console.warn("La búsqueda encontró menos de 3 imágenes que se pudieron cargar.",images.length);
    if(!images.length)return;
    const section=document.createElement("section");
    section.className="reference-images inline-reference-gallery";
    const heading=document.createElement("div");
    heading.className="reference-images-title";
    heading.textContent="Imágenes relacionadas";
    const grid=document.createElement("div");
    grid.className="reference-images-grid";
    images.forEach(item=>grid.append(makeReferenceFigure(item)));
    section.append(heading,grid);
    const body=messageElement.querySelector(".message-body");
    if(body)body.prepend(section);
  }catch(error){
    console.warn("No se pudieron cargar imágenes de referencia:",error);
  }
}
async function loadInlineReferenceImages(messageBody,accessToken){
  const slots=[...messageBody.querySelectorAll(".reference-inline-slot")];
  await Promise.all(slots.map(async slot=>{
    const query=slot.dataset.query||"";
    if(!query.trim()){slot.remove();return;}
    try{
      const candidates=await fetchReferenceImageCandidates(query,accessToken);
      const [item]=await getLoadableImages(candidates,1);
      if(!item){slot.remove();return;}
      const figure=makeReferenceFigure(item,true);
      figure.classList.add("reference-inline-figure");
      slot.replaceWith(figure);
    }catch(error){
      console.warn("No se pudo cargar una imagen de apoyo:",error);
      slot.remove();
    }
  }));
}

async function sendMessage(input,options={}){
  if(sending) return;
  if(currentChat?.locked){notify("Este chat está bloqueado. Desbloquéalo desde los tres puntos para continuar.");return;}
  const text=input.value.trim();
  const attachments=pendingAttachments.slice();
  if(!text&&!attachments.length) return;
  if(!currentSession){
    input.value="";
    input.style.height="auto";
    openAuthModal();
    return;
  }
  if(!currentChat) currentChat=createChat();
  const chat=currentChat;
  if(!chat.messages.length){
    chat.title=text.length>34?text.slice(0,34).trim()+"…":text;
    renderRecent();
  }
  input.value="";
  welcome.hidden=true;
  conversation.hidden=false;
  document.querySelectorAll(".nav-item").forEach(x=>x.classList.remove("selected"));
  const attachmentNote=attachments.length?"\n\nArchivos adjuntos: "+attachments.map(file=>file.name).join(", "):"";
  addMessage("user",text+attachmentNote);
  pendingAttachments=[];
  renderAttachmentPreviews();
  const assistant=addMessage("assistant","");
  assistant.wrap.classList.add("is-thinking");
  const thinking=document.createElement("div");
  thinking.className="thinking-status";
  thinking.innerHTML='<button class="thinking-toggle" type="button" aria-expanded="false"><span class="thinking-label">PENSANDO</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div class="thinking-subtitle">Taren está pensando...</div><div class="thinking-details" hidden><strong>Cómo prepara Taren la respuesta</strong><p>Interpreta tu mensaje, revisa el contexto de esta conversación y genera una respuesta con el modelo de inteligencia artificial.</p><small>Este panel explica el proceso de forma resumida; no muestra código interno ni razonamientos privados del modelo.</small></div>';
  assistant.wrap.insertBefore(thinking,assistant.body);
  const thinkingToggle=thinking.querySelector(".thinking-toggle");
  thinkingToggle.addEventListener("click",()=>{
    const details=thinking.querySelector(".thinking-details");
    details.hidden=!details.hidden;
    thinkingToggle.setAttribute("aria-expanded",String(!details.hidden));
    thinking.classList.toggle("expanded",!details.hidden);
  });
  let answer="";
  sending=true;
  document.querySelectorAll(".send-button").forEach(x=>x.disabled=true);
  try{
    await persistChat(chat).catch(error=>{console.warn("No se pudo guardar el chat antes de responder:",error);});
    const history=chat.messages.slice(0,-2).map(m=>({role:m.role,text:m.text}));
    const savedContext=chat.messages.length<=2?chats.filter(item=>item.id!==chat.id&&item.messages?.length).slice(0,4).map(item=>{
      const excerpt=item.messages.slice(-8).map(message=>(message.role==="user"?"Usuario":"Taren")+": "+String(message.text||"").slice(0,900)).join("\n");
      return "Chat anterior: "+item.title+"\n"+excerpt;
    }).join("\n\n").slice(0,12000):"";
    await readStream(await fetch(API_URL,{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+currentSession.access_token},
      body:JSON.stringify({message:(codeModeEnabled?"Actúa en modo Code: ayuda a programar, crear y depurar código. Cuando corresponda, entrega soluciones completas, ejecutables y bien explicadas; usa bloques de código con el lenguaje correcto.\\n\\n":thinkingModeEnabled?"Responde en modo de análisis cuidadoso: revisa los detalles, comprueba los pasos y explica claramente la conclusión sin revelar razonamiento interno.\\n\\n":"")+(text||"Analiza los archivos adjuntos y ayúdame con ellos."),history,saved_context:savedContext,attachments:attachments.map(({name,mime_type,data})=>({name,mime_type,data}))})
    }),piece=>{
      if(!answer){thinking.classList.add("finished");assistant.wrap.classList.remove("is-thinking");}
      answer+=piece;
      renderFormattedText(assistant.body,answer);
      messages.scrollTop=messages.scrollHeight;
    });
    if(!answer.trim()) throw new Error("Taren no devolvió texto.");
    chat.messages[chat.messages.length-1].text=answer;
    await persistChat(chat).catch(error=>{console.warn("No se pudo guardar la respuesta:",error);notify("La respuesta llegó, pero no se pudo guardar el chat.");});
    lastAnswer=answer;
    renderFormattedText(assistant.body,answer);
    await Promise.all([
      loadReferenceImages(assistant.wrap,text,currentSession.access_token),
      loadInlineReferenceImages(assistant.body,currentSession.access_token)
    ]);
    if(options.voice){speak(answer);voiceReplyNext=false;}
  }catch(error){
    thinking.classList.add("finished");
    assistant.wrap.classList.remove("is-thinking");
    answer="No pude completar la respuesta. "+error.message;
    renderFormattedText(assistant.body,answer);
    if(chat.messages.length) chat.messages[chat.messages.length-1].text=answer;
    await persistChat(chat).catch(error=>console.warn("No se pudo guardar el error del chat:",error));
  }finally{
    sending=false;
    document.querySelectorAll(".send-button").forEach(x=>x.disabled=false);
    messages.scrollTop=messages.scrollHeight;
  }
}
function bindForm(formId,inputId){
  const form=document.getElementById(formId);
  const input=document.getElementById(inputId);
  form.addEventListener("submit",e=>{e.preventDefault();sendMessage(input);});
  input.addEventListener("input",()=>{
    input.style.height="auto";
    input.style.height=Math.min(input.scrollHeight,120)+"px";
  });
  input.addEventListener("keydown",e=>{
    if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage(input);}
  });
}
document.getElementById("newChatButton").addEventListener("click",newChat);
const scrollBottomButton=document.getElementById("scrollBottomButton");
function updateScrollBottomButton(){
  const away=messages.scrollHeight-messages.clientHeight-messages.scrollTop;
  scrollBottomButton.hidden=away<110;
}
messages.addEventListener("scroll",updateScrollBottomButton,{passive:true});
scrollBottomButton.addEventListener("click",()=>{
  messages.scrollTo({top:messages.scrollHeight,behavior:"smooth"});
});
const app=document.getElementById("app");
const sidebarOpenButton=document.getElementById("sidebarOpenButton");
function setSidebarCollapsed(collapsed){
  sidebar.classList.toggle("collapsed",collapsed);
  app.classList.toggle("sidebar-collapsed",collapsed);
  sidebarOpenButton.hidden=!collapsed;
  sidebarOpenButton.setAttribute("aria-expanded",String(!collapsed));
}
document.getElementById("collapseButton").addEventListener("click",()=>setSidebarCollapsed(true));
sidebarOpenButton.addEventListener("click",()=>setSidebarCollapsed(false));
const mobileNavBackdrop=document.createElement("button");
mobileNavBackdrop.type="button";
mobileNavBackdrop.className="mobile-nav-backdrop";
mobileNavBackdrop.setAttribute("aria-label","Cerrar menú");
mobileNavBackdrop.hidden=true;
app.insertBefore(mobileNavBackdrop,sidebar);
function setMobileNav(open){
  const isMobile=window.matchMedia("(max-width:700px)").matches;
  if(!isMobile){sidebar.classList.remove("mobile-hidden");mobileNavBackdrop.hidden=true;return;}
  sidebar.classList.toggle("mobile-hidden",!open);
  mobileNavBackdrop.hidden=!open;
  document.getElementById("mobileMenu").setAttribute("aria-expanded",String(open));
  document.body.classList.toggle("mobile-nav-active",open);
}
document.getElementById("mobileMenu").addEventListener("click",()=>setMobileNav(sidebar.classList.contains("mobile-hidden")));
mobileNavBackdrop.addEventListener("click",()=>setMobileNav(false));
sidebar.querySelectorAll("button").forEach(button=>button.addEventListener("click",()=>{
  if(window.matchMedia("(max-width:700px)").matches)setMobileNav(false);
}));
window.addEventListener("resize",()=>{
  if(!window.matchMedia("(max-width:700px)").matches){
    sidebar.classList.remove("mobile-hidden");
    mobileNavBackdrop.hidden=true;
    document.body.classList.remove("mobile-nav-active");
  }else if(!document.body.classList.contains("mobile-nav-active")){
    sidebar.classList.add("mobile-hidden");
  }
});
setMobileNav(false);
document.getElementById("searchButton").addEventListener("click",()=>notify("El buscador se agregará más adelante."));
const projectsModal=document.getElementById("projectsModal");
function renderProjects(){
  const host=document.getElementById("projectsList");host.replaceChildren();
  const groups=new Map();
  chats.filter(chat=>chat.project?.trim()).forEach(chat=>{if(!groups.has(chat.project))groups.set(chat.project,[]);groups.get(chat.project).push(chat);});
  document.getElementById("projectsCount").textContent=groups.size+" proyectos";
  if(!groups.size){const empty=document.createElement("p");empty.className="projects-empty";empty.textContent="Todavía no tienes proyectos. Crea uno desde una conversación guardada.";host.append(empty);return;}
  [...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0])).forEach(([name,items])=>{
    const card=document.createElement("section");card.className="project-card";
    const head=document.createElement("div");head.className="project-card-head";
    const title=document.createElement("strong");title.textContent="▰  "+name;
    const count=document.createElement("span");count.textContent=items.length+" chats";
    head.append(title,count);card.append(head);
    items.forEach(chat=>{const button=document.createElement("button");button.className="project-chat";button.type="button";button.textContent=chat.title;button.addEventListener("click",()=>{projectsModal.hidden=true;openChat(chat);});card.append(button);});
    const actions=document.createElement("div");actions.className="project-card-actions";
    const rename=document.createElement("button");rename.type="button";rename.textContent="Renombrar";rename.addEventListener("click",()=>{const next=prompt("Nuevo nombre del proyecto:",name);if(next?.trim()){items.forEach(chat=>{chat.project=next.trim().slice(0,80);persistChat(chat).catch(()=>notify("No se pudo guardar el proyecto."));});renderProjects();renderRecent();}});
    const remove=document.createElement("button");remove.type="button";remove.textContent="Quitar proyecto";remove.addEventListener("click",()=>{if(!confirm("¿Quitar este proyecto? Los chats se conservarán."))return;items.forEach(chat=>{chat.project="";persistChat(chat).catch(()=>notify("No se pudo guardar el cambio."));});renderProjects();renderRecent();});
    actions.append(rename,remove);card.append(actions);host.append(card);
  });
}
function openProjects(){renderProjects();projectsModal.hidden=false;}
document.getElementById("projectsButton").addEventListener("click",openProjects);
document.getElementById("projectsClose").addEventListener("click",()=>projectsModal.hidden=true);
projectsModal.addEventListener("click",event=>{if(event.target===projectsModal)projectsModal.hidden=true;});
document.getElementById("createProjectButton").addEventListener("click",()=>{
  if(!currentChat||!currentChat.messages.length){notify("Abre primero un chat guardado para crear un proyecto con él.");return;}
  const name=prompt("Nombre del nuevo proyecto:");
  if(!name?.trim())return;
  currentChat.project=name.trim().slice(0,80);
  persistChat(currentChat).then(()=>notify("Proyecto creado y chat añadido.")).catch(()=>notify("No se pudo guardar el proyecto."));
  renderProjects();renderRecent();
});
document.querySelectorAll("[data-placeholder]").forEach(button=>button.addEventListener("click",()=>notify(button.dataset.placeholder+" estará disponible más adelante.")));
document.querySelectorAll(".mic-button").forEach(button=>button.addEventListener("click",()=>startVoiceInput(button)));
document.getElementById("voiceButton").addEventListener("click",()=>lastAnswer?speak(lastAnswer):notify("Primero pídele algo a Taren."));
document.getElementById("voiceButtonBottom").addEventListener("click",()=>lastAnswer?speak(lastAnswer):notify("Primero pídele algo a Taren."));
let activeAttachmentMenu=null;
function menuIcon(name){
  const paths={
    clip:'<path d="m21.4 11.1-8.5 8.5a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    bulb:'<path d="M9 18h6m-5 4h4m-2-20a7 7 0 0 0-4 12.7c.6.4 1 1.1 1 1.8V17h6v-.5c0-.7.4-1.4 1-1.8A7 7 0 0 0 12 2Z"/>',
    telescope:'<path d="m3 7 10-4 3 7-10 4z"/><path d="m13 10 5 11m-9-8 1 8m-5-8-2 8m13-10 4-2"/>',
    folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  };
  return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(paths[name]||'')+'</svg>';
}
function openAttachmentMenu(button){
  document.querySelectorAll(".attachment-menu").forEach(menu=>menu.remove());
  const menu=document.createElement("div");menu.className="attachment-menu attachment-menu-expanded";
  const addDivider=()=>{const line=document.createElement("div");line.className="attachment-menu-divider";menu.append(line);};
  const addItem=(label,icon,action,opts={})=>{
    const item=document.createElement("button");item.type="button";item.className="attachment-menu-option"+(opts.active?" is-active":"");
    if(opts.disabled)item.classList.add("is-unavailable");
    item.innerHTML='<span class="attachment-menu-icon">'+menuIcon(icon)+'</span><span class="attachment-menu-copy"><span>'+label+'</span>'+(opts.detail?'<small>'+opts.detail+'</small>':'')+'</span>'+(opts.active?'<span class="attachment-menu-check">✓</span>':'');
    item.disabled=!!opts.disabled;
    item.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();action(item);});
    menu.append(item);return item;
  };
  const chooseFiles=(kind,accept)=>{
    const picker=document.getElementById("attachmentInput");picker.dataset.kind=kind;picker.accept=accept;picker.click();menu.remove();activeAttachmentMenu=null;
  };
  addItem("Cargar Archivos","clip",()=>chooseFiles("file",".docx,.xlsx,.pptx,.odt,.ods,.odp,.rtf,.pdf,.txt,.md,.csv,.tsv,.json,.xml,.html,.htm,.yaml,.yml,.log,.ini,.toml,.py,.js,.ts,.jsx,.tsx,.css,.sql,.sh,.java,.c,.cpp,.h,.hpp,.cs,.go,.rs,.php,.rb,.swift,.kt,.dart,.vue,.svelte,.ipynb,.mp4,.mov,.webm,.mpeg,.mpg,.m4v,.avi,.wmv,.flv,.3gp,.mp3,.wav,.m4a,.ogg,.flac,.aac,.aiff,.png,.jpg,.jpeg,.webp,.gif,.bmp,audio/*,video/*,image/*"),{detail:"Documentos, imágenes, audio y video"});
  addItem("Archivos Recientes","clock",()=>{
    const existing=menu.querySelector(".recent-files-panel");if(existing){existing.remove();return;}
    const panel=document.createElement("div");panel.className="recent-files-panel";
    if(!recentAttachments.length){const empty=document.createElement("p");empty.textContent="Los archivos que adjuntes aparecerán aquí.";panel.append(empty);}
    else recentAttachments.slice(0,6).forEach(file=>{
      const row=document.createElement("button");row.type="button";row.className="recent-file-item";
      row.innerHTML='<span class="recent-file-symbol">'+menuIcon(file.kind==="image"?"image":"clip")+'</span><span><strong></strong><small></small></span>';
      row.querySelector("strong").textContent=file.name;row.querySelector("small").textContent="Selecciona el archivo otra vez para adjuntarlo";
      row.addEventListener("click",()=>chooseFiles(file.kind==="image"?"image":"file",file.kind==="image"?"image/*":"*/*"));panel.append(row);
    });
    menu.append(panel);
  },{detail:"Vuelve a seleccionar archivos usados"});
  addDivider();
  addItem("Create Images","image",()=>notify("La generación de imágenes todavía necesita conectar un servicio de imágenes."),{detail:"Servicio de imágenes aún no conectado"});
  addItem("Pensar","bulb",()=>{
    setComposerMode(thinkingModeEnabled?"normal":"think");
    menu.remove();activeAttachmentMenu=null;
    notify(thinkingModeEnabled?"Pensar activado.":"Pensar desactivado.");
  },{active:thinkingModeEnabled,detail:"Activa el modo Pensar del cuadro de escritura"});
  addItem("Deep Research","telescope",()=>notify("Deep Research necesita conectar un servicio de búsqueda e investigación."),{detail:"Servicio de investigación aún no conectado"});
  addDivider();
  addItem("Projects","folder",()=>{menu.remove();activeAttachmentMenu=null;openProjects();},{detail:"Organiza tus conversaciones"});
  const limit=document.createElement("div");limit.className="attachment-menu-limit";limit.textContent="MÁXIMO 20 MB POR ARCHIVO";menu.append(limit);
  document.body.append(menu);
  const rect=button.getBoundingClientRect(),bounds=menu.getBoundingClientRect();
  menu.style.left=Math.max(8,Math.min(innerWidth-bounds.width-8,rect.left))+"px";
  menu.style.top=Math.max(8,Math.min(innerHeight-bounds.height-8,rect.bottom+8))+"px";
  activeAttachmentMenu=menu;
  const dismiss=event=>{if(!menu.contains(event.target)&&event.target!==button){menu.remove();activeAttachmentMenu=null;document.removeEventListener("pointerdown",dismiss);}};
  setTimeout(()=>document.addEventListener("pointerdown",dismiss),0);
}
document.getElementById("attachmentInput").addEventListener("change",async event=>{
  const files=[...event.target.files||[]],kind=event.target.dataset.kind||"file";
  event.target.value="";
  for(const file of files){
    if(pendingAttachments.length>=4){notify("Puedes adjuntar hasta 4 archivos por mensaje.");break;}
    if(file.size>20*1024*1024){notify(file.name+" supera el límite de 20 MB.");continue;}
    const extension=(file.name.split(".").pop()||"").toLowerCase();
    const isImage=file.type.startsWith("image/")||/\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);
    const isPdf=file.type==="application/pdf"||extension==="pdf";
    const isVideo=file.type.startsWith("video/")||/\.(mp4|mov|webm|mpeg|mpg|m4v|3gp)$/i.test(file.name);
    const isAudio=file.type.startsWith("audio/")||/\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(file.name);
    const isOffice=["docx","xlsx","pptx","odt","ods","odp","rtf"].includes(extension);
    const isText=["txt","md","csv","tsv","json","xml","html","htm","yaml","yml","log","ini","toml","py","js","ts","jsx","tsx","css","sql","sh","java","c","cpp","h","hpp","cs","go","rs","php","rb","swift","kt","dart","vue","svelte","ipynb"].includes(extension)||["text/plain","text/markdown","text/csv","application/json","application/xml"].includes(file.type);
    if((kind==="image"&&!isImage)||(kind==="pdf"&&!isPdf)){notify("Selecciona un archivo del tipo indicado.");continue;}
    const allowed=isImage||isPdf||isVideo||isAudio||isOffice||isText;
    if(!allowed){notify("Formato no compatible. Puedes usar DOCX, XLSX, PPTX, ODT, ODS, ODP, RTF, PDF, imágenes, audio, video y archivos de texto o código.");continue;}
    const inferredMime={
      docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",
      odt:"application/vnd.oasis.opendocument.text",ods:"application/vnd.oasis.opendocument.spreadsheet",odp:"application/vnd.oasis.opendocument.presentation",
      rtf:"application/rtf",
      mp4:"video/mp4",mov:"video/quicktime",webm:"video/webm",mpeg:"video/mpeg",mpg:"video/mpg",m4v:"video/mp4",avi:"video/avi",wmv:"video/wmv",flv:"video/x-flv","3gp":"video/3gpp",
      mp3:"audio/mpeg",wav:"audio/wav",m4a:"audio/mp4",ogg:"audio/ogg",flac:"audio/flac",aac:"audio/aac",aiff:"audio/aiff",
      png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",gif:"image/gif",bmp:"image/bmp", 
      pdf:"application/pdf",txt:"text/plain",md:"text/markdown",csv:"text/csv",tsv:"text/tab-separated-values",json:"application/json",xml:"application/xml",html:"text/html",htm:"text/html",yaml:"application/x-yaml",yml:"application/x-yaml"
    }[extension];
    try{
      const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=reject;reader.readAsDataURL(file);});
      pendingAttachments.push({name:file.name,mime_type:inferredMime||file.type||(isPdf?"application/pdf":isImage?"image/jpeg":"application/octet-stream"),data});
      recentAttachments=[{name:file.name,kind:isImage?"image":"file"},...recentAttachments.filter(item=>item.name!==file.name)].slice(0,8);
      try{localStorage.setItem("taren_recent_attachments",JSON.stringify(recentAttachments));}catch{}
    }catch{notify("No se pudo leer "+file.name);}
  }
  renderAttachmentPreviews();
});
function renderAttachmentPreviews(){
  ["attachmentPreviewTop","attachmentPreviewBottom"].forEach(id=>{
    const host=document.getElementById(id);if(!host)return;host.replaceChildren();
    pendingAttachments.forEach((file,index)=>{
      const chip=document.createElement("div");chip.className="attachment-chip";
      const label=document.createElement("span");
      const ext=(file.name.split(".").pop()||"").toLowerCase();
      const symbol=["mp4","mov","webm","mpeg","mpg","m4v","avi","wmv","flv","3gp"].includes(ext)?"▷":["mp3","wav","m4a","ogg","flac","aac","aiff"].includes(ext)?"♫":["docx","xlsx","pptx","odt","ods","odp","rtf","pdf"].includes(ext)?"▤":["txt","md","csv","tsv","json","xml","html","htm","yaml","yml","py","js","ts","css","sql"].includes(ext)?"≡":"▧";
      label.textContent=symbol+" "+file.name;
      const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.setAttribute("aria-label","Quitar "+file.name);
      remove.addEventListener("click",()=>{pendingAttachments.splice(index,1);renderAttachmentPreviews();});
      chip.append(label,remove);host.append(chip);
    });
  });
}
bindForm("chatForm","messageInput");
bindForm("chatFormBottom","messageInputBottom");
renderRecent();
async function persistChat(chat){
 if(!currentSession||!chat||!chat.messages.length)return;
 const snapshot={id:chat.id,title:chat.title||"Chat nuevo",pinned:!!chat.pinned,locked:!!chat.locked,project:chat.project||"",messages:chat.messages.filter(item=>String(item.text||"").trim()).map(item=>({role:item.role,text:item.text}))};
 const token=currentSession.access_token;
 chatSaveQueue=chatSaveQueue.catch(()=>{}).then(async()=>{
  const response=await fetch("https://tarenai-backend.onrender.com/api/chats",{
   method:"POST",
   headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},
   body:JSON.stringify(snapshot)
  });
  if(!response.ok){let detail="No se pudo guardar el chat.";try{detail=(await response.json()).detail||detail;}catch{}throw new Error(detail);}
 });
 return chatSaveQueue;
}
async function loadSavedChats(session){
 if(!session)return;
 const owner=session.user.id;
 chatsOwner=owner;
 try{
  const response=await fetch("https://tarenai-backend.onrender.com/api/chats",{
   headers:{"Authorization":"Bearer "+session.access_token}
  });
  if(!response.ok){let detail="No se pudieron cargar tus chats.";try{detail=(await response.json()).detail||detail;}catch{}throw new Error(detail);}
  const data=await response.json();
  if(!currentSession||currentSession.user.id!==owner||chatsOwner!==owner)return;
  const loaded=Array.isArray(data.chats)?data.chats:[];
  chats=loaded.map(chat=>({id:chat.id,title:chat.title||"Chat nuevo",pinned:!!chat.pinned,locked:!!chat.locked,project:chat.project||"",messages:Array.isArray(chat.messages)?chat.messages:[]}));
  renderRecent();
 }catch(error){
  console.error("Error cargando chats:",error);
  notify("No se pudieron cargar los chats guardados.");
 }
}
function openAuthModal(){authBackdrop.hidden=false;setAuthStatus("");}
function closeAuthModal(){authBackdrop.hidden=true;}
function setAuthStatus(message,error=false){authStatus.textContent=message;authStatus.classList.toggle("error",error);}
function updateAccount(session){
 currentSession=session||null;
 const promo=document.getElementById("loginPromo");
 const avatar=document.getElementById("accountAvatar");
 const upgrade=document.getElementById("upgradeButton");
 const title=document.getElementById("welcomeTitle");
 const user=session?.user;
 const displayName=user?.user_metadata?.full_name||user?.user_metadata?.name||user?.email?.split("@")[0]||"Tu cuenta";
 const firstName=displayName.trim().split(/\s+/)[0];
 document.getElementById("accountName").textContent=session?displayName:"INICIAR SESIÓN";
 document.getElementById("accountPlan").textContent=session?"Gratis":"Accede a tu cuenta";
 avatar.hidden=!session;
 avatar.textContent=session?displayName.split(/\s+/).map(part=>part[0]).join("").slice(0,2).toUpperCase():"";
 upgrade.hidden=!session;
 promo.classList.toggle("is-authenticated",!!session);
 refreshAccountMenu(session);
 if(title) title.textContent=session?("Hola, "+firstName+". ¿Todo listo para empezar?"):"¿Qué te gustaría crear hoy?";
}
async function initSupabaseAuth(){
 try{
  const response=await fetch("https://tarenai-backend.onrender.com/api/config");
  if(!response.ok)throw new Error("No se pudo cargar la configuración de acceso.");
  const cfg=await response.json();
  if(!cfg.supabase_url||!cfg.supabase_publishable_key)throw new Error("Falta configurar Supabase en Render.");
  supabaseClient=window.supabase.createClient(cfg.supabase_url,cfg.supabase_publishable_key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  const {data,error}=await supabaseClient.auth.getSession();if(error)throw error;
  updateAccount(data.session);
  if(data.session)await loadSavedChats(data.session);
  if(data.session&&localStorage.getItem("taren_has_logged_in")==="yes"){
   document.getElementById("authTitle").textContent="Te damos la bienvenida de nuevo";
   document.getElementById("authDescription").textContent="Puedes continuar con tu cuenta guardada o usar otra.";
   document.getElementById("googleSignIn").hidden=true;
   document.getElementById("emailForm").hidden=true;
   document.getElementById("useAnotherAccount").hidden=false;
   openAuthModal();setAuthStatus(data.session.user.email||"Cuenta guardada");
  }
  supabaseClient.auth.onAuthStateChange((_event,session)=>{
   updateAccount(session);
   if(session){localStorage.setItem("taren_has_logged_in","yes");closeAuthModal();if(chatsOwner!==session.user.id)loadSavedChats(session);}
   else{chatsOwner=null;chats=[];currentChat=null;renderRecent();newChat();}
  });
 }catch(e){console.error(e);setAuthStatus(e.message,true);}
}
const accountMenu=document.getElementById("accountMenu");
function toggleAccountMenu(force){
 const open=typeof force==="boolean"?force:accountMenu.hidden;
 accountMenu.hidden=!open;
 document.getElementById("accountButton").setAttribute("aria-expanded",String(open));
}
document.getElementById("accountButton").addEventListener("click",()=>{
 if(!currentSession){openAuthModal();return;}
 toggleAccountMenu();
});
document.addEventListener("click",event=>{
 if(!accountMenu.hidden&&!accountMenu.contains(event.target)&&!document.getElementById("accountButton").contains(event.target))toggleAccountMenu(false);
});
function refreshAccountMenu(session){
 const user=session?.user;
 const name=user?.user_metadata?.full_name||user?.user_metadata?.name||user?.email?.split("@")[0]||"Tu cuenta";
 document.getElementById("menuUserName").textContent=name;
 document.getElementById("menuUserEmail").textContent=user?.email||"Cuenta personal";
 document.getElementById("menuAvatar").textContent=name.split(/\s+/).map(part=>part[0]).join("").slice(0,2).toUpperCase();
}
document.getElementById("switchAccount").addEventListener("click",async()=>{
 toggleAccountMenu(false);
 if(supabaseClient&&currentSession){await supabaseClient.auth.signOut();updateAccount(null);localStorage.removeItem("taren_has_logged_in");}
 openAuthModal();
});
document.getElementById("menuSignOut").addEventListener("click",async()=>{
 toggleAccountMenu(false);
 if(supabaseClient&&currentSession){await supabaseClient.auth.signOut();updateAccount(null);localStorage.removeItem("taren_has_logged_in");notify("Sesión cerrada.");}
});
document.querySelectorAll("[data-account-action]").forEach(button=>button.addEventListener("click",()=>{
 toggleAccountMenu(false);
 const labels={plan:"Los planes de Taren estarán disponibles próximamente.",customize:"La personalización estará disponible próximamente.",profile:"El perfil estará disponible próximamente.",settings:"La configuración estará disponible próximamente.",help:"El centro de ayuda estará disponible próximamente."};
 notify(labels[button.dataset.accountAction]);
}));
document.getElementById("authClose").addEventListener("click",closeAuthModal);
authBackdrop.addEventListener("click",e=>{if(e.target===authBackdrop)closeAuthModal();});
document.getElementById("googleSignIn").addEventListener("click",async()=>{
 if(!supabaseClient){setAuthStatus("La autenticación no está configurada.",true);return;}
 setAuthStatus("Conectando con Google…");
 const {error}=await supabaseClient.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.origin+location.pathname}});
 if(error)setAuthStatus(error.message,true);
});
document.getElementById("emailForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!supabaseClient){setAuthStatus("La autenticación no está configurada.",true);return;}
 pendingEmail=document.getElementById("authEmail").value.trim();setAuthStatus("Enviando código…");
 const {error}=await supabaseClient.auth.signInWithOtp({email:pendingEmail,options:{shouldCreateUser:true}});
 if(error){setAuthStatus(error.message,true);return;}
 document.getElementById("emailForm").hidden=true;document.getElementById("otpForm").hidden=false;setAuthStatus("Te enviamos un código. Revisa tu correo.");
});
document.getElementById("otpForm").addEventListener("submit",async e=>{
 e.preventDefault();const token=document.getElementById("authCode").value.trim();setAuthStatus("Verificando código…");
 const {data,error}=await supabaseClient.auth.verifyOtp({email:pendingEmail,token,type:"email"});
 if(error){setAuthStatus("Código incorrecto o caducado. Inténtalo de nuevo.",true);return;}
 updateAccount(data.session);await loadSavedChats(data.session);localStorage.setItem("taren_has_logged_in","yes");closeAuthModal();notify("Sesión iniciada correctamente.");
});
document.getElementById("backToEmail").addEventListener("click",()=>{document.getElementById("otpForm").hidden=true;document.getElementById("emailForm").hidden=false;setAuthStatus("");});
document.getElementById("useAnotherAccount").addEventListener("click",async()=>{
 await supabaseClient.auth.signOut();updateAccount(null);localStorage.removeItem("taren_has_logged_in");
 document.getElementById("authTitle").textContent="Inicia sesión para continuar";
 document.getElementById("authDescription").textContent="Crea una cuenta o inicia sesión para conversar con Taren AI.";
 document.getElementById("googleSignIn").hidden=false;document.getElementById("emailForm").hidden=false;document.getElementById("otpForm").hidden=true;document.getElementById("useAnotherAccount").hidden=true;setAuthStatus("");
});
initSupabaseAuth();
