const API_URL="https://tarenai-backend.onrender.com/api/chat/stream";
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
  const chat={id:Date.now()+Math.random(),title:"Chat nuevo",messages:[]};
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
  chats.forEach(chat=>{
    const button=document.createElement("button");
    button.className="recent-chat";
    button.textContent=chat.title;
    button.title=chat.title;
    button.addEventListener("click",()=>openChat(chat));
    recentList.append(button);
  });
}
function openChat(chat){
  currentChat=chat;
  welcome.hidden=true;
  conversation.hidden=false;
  messages.replaceChildren();
  chat.messages.forEach(item=>addMessage(item.role,item.text,false));
}
function addMessage(role,text,save=true){
  const wrap=document.createElement("article");
  wrap.className="message "+role;
  const body=document.createElement("div");
  body.className="message-body";
  body.textContent=text;
  wrap.append(body);
  if(role==="assistant" && text){
    const actions=document.createElement("div");
    actions.className="message-actions";
    const read=document.createElement("button");
    read.className="read-aloud";
    read.textContent="🔊 Leer en voz alta";
    read.addEventListener("click",()=>speak(text));
    actions.append(read);
    wrap.append(actions);
  }
  messages.append(wrap);
  messages.scrollTop=messages.scrollHeight;
  if(save && currentChat) currentChat.messages.push({role,text});
  return {wrap,body};
}
function speak(text){
  if(!("speechSynthesis" in window)){notify("La lectura en voz alta no está disponible en este navegador.");return;}
  window.speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang="es-ES";
  utterance.rate=1;
  utterance.onstart=()=>speechActive=true;
  utterance.onend=()=>speechActive=false;
  utterance.onerror=()=>speechActive=false;
  window.speechSynthesis.speak(utterance);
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
async function sendMessage(input){
  if(sending) return;
  const text=input.value.trim();
  if(!text) return;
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
  addMessage("user",text);
  const assistant=addMessage("assistant","");
  let answer="";
  sending=true;
  document.querySelectorAll(".send-button").forEach(x=>x.disabled=true);
  try{
    const history=chat.messages.slice(0,-2).map(m=>({role:m.role,text:m.text}));
    await readStream(await fetch(API_URL,{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({message:text,history})
    }),piece=>{
      answer+=piece;
      assistant.body.textContent=answer;
      messages.scrollTop=messages.scrollHeight;
    });
    if(!answer.trim()) throw new Error("Taren no devolvió texto.");
    chat.messages[chat.messages.length-1].text=answer;
    lastAnswer=answer;
    const actions=assistant.wrap.querySelector(".message-actions");
    if(actions) actions.querySelector("button").onclick=()=>speak(answer);
  }catch(error){
    answer="No pude completar la respuesta. "+error.message;
    assistant.body.textContent=answer;
    if(chat.messages.length) chat.messages[chat.messages.length-1].text=answer;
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
document.getElementById("collapseButton").addEventListener("click",()=>sidebar.classList.toggle("collapsed"));
document.getElementById("mobileMenu").addEventListener("click",()=>sidebar.classList.toggle("mobile-hidden"));
document.getElementById("searchButton").addEventListener("click",()=>notify("El buscador se agregará más adelante."));
document.querySelectorAll("[data-placeholder]").forEach(button=>button.addEventListener("click",()=>notify(button.dataset.placeholder+" estará disponible más adelante.")));
document.getElementById("voiceButton").addEventListener("click",()=>lastAnswer?speak(lastAnswer):notify("Primero pídele algo a Taren."));
document.getElementById("voiceButtonBottom").addEventListener("click",()=>lastAnswer?speak(lastAnswer):notify("Primero pídele algo a Taren."));
document.getElementById("plusButton").addEventListener("click",()=>notify("Las herramientas se agregarán más adelante."));
document.querySelectorAll(".plus-button").forEach(button=>{if(button.id!=="plusButton")button.addEventListener("click",()=>notify("Las herramientas se agregarán más adelante."));});
bindForm("chatForm","messageInput");
bindForm("chatFormBottom","messageInputBottom");
renderRecent();