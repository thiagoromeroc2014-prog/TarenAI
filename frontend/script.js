
/* =================================
   TAREN AI 2.2
   MENSAJES A IZQUIERDA Y DERECHA
   STREAMING + MEMORIA + CHATS
   TITULOS AUTOMATICOS + ELIMINAR
   MARKDOWN + CODIGO + COPIAR
   ICONOS SVG PROFESIONALES
   ACCIONES DE RESPUESTA MEJORADAS
   MENUS REDISEÑADOS
   LECTURA EN VOZ ALTA CON DETENER
   ANIMACION DE LUZ AL PENSAR
   RESPLANDOR AZUL-VIOLETA EN EL TEXTO
================================= */

const API_URL = "https://tarenai-backend.onrender.com/api/chat/stream";
const STORAGE_KEY = "taren-conversations";

const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const chatMessages = document.getElementById("chatMessages");
const welcome = document.getElementById("welcome");
const history = document.getElementById("history");

const newChatButton = document.getElementById("newChat");
const themeButton = document.getElementById("themeButton");

const settingsButton = document.getElementById("settingsButton");
const settingsModal = document.getElementById("settingsModal");
const closeSettings = document.getElementById("closeSettings");

const fileInput = document.getElementById("fileInput");
const attachButton = document.getElementById("attachButton");

const menuButton = document.getElementById("menuButton");
const closeSidebar = document.getElementById("closeSidebar");
const sidebar = document.getElementById("sidebar");


// =================================
// ICONOS SVG
// =================================

const ICONS = {
    copy: `
        <rect x="8" y="8" width="13" height="13" rx="2"/>
        <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>
    `,

    check: `
        <path d="m5 12 4 4L19 6"/>
    `,

    like: `
        <path d="M7 10v12"/>
        <path d="M15 5.5 14 10h6a2 2 0 0 1 2 2l-2 8a2 2 0 0 1-2 2H7V10l4-7a2 2 0 0 1 4 2.5Z"/>
        <path d="M3 10h4v12H3z"/>
    `,

    dislike: `
        <path d="M7 14V2"/>
        <path d="m15 18 1-4H10a2 2 0 0 1-2-2l2-8a2 2 0 0 1 2-2h11v12l-4 7a2 2 0 0 1-4-3Z"/>
        <path d="M21 14h-4V2h4z"/>
    `,

    share: `
        <circle cx="18" cy="5" r="3"/>
        <circle cx="6" cy="12" r="3"/>
        <circle cx="18" cy="19" r="3"/>
        <path d="m8.7 10.7 6.6-4.4"/>
        <path d="m8.7 13.3 6.6 4.4"/>
    `,

    volume: `
        <path d="M11 5 6 9H3v6h3l5 4V5Z"/>
        <path d="M15.5 8.5a5 5 0 0 1 0 7"/>
        <path d="M19 5a10 10 0 0 1 0 14"/>
    `,

    stop: `
        <rect x="5" y="5" width="14" height="14" rx="2"/>
    `,

    more: `
        <circle cx="5" cy="12" r="1"/>
        <circle cx="12" cy="12" r="1"/>
        <circle cx="19" cy="12" r="1"/>
    `,

    trash: `
        <path d="M3 6h18"/>
        <path d="M8 6V4h8v2"/>
        <path d="m19 6-1 14H6L5 6"/>
        <path d="M10 11v5"/>
        <path d="M14 11v5"/>
    `,

    refresh: `
        <path d="M20 7v5h-5"/>
        <path d="M4 17v-5h5"/>
        <path d="M5.6 9a7 7 0 0 1 11.5-2L20 12"/>
        <path d="M4 12l2.9 5a7 7 0 0 0 11.5-2"/>
    `,

    branch: `
        <circle cx="6" cy="6" r="3"/>
        <circle cx="18" cy="18" r="3"/>
        <path d="M6 9v3a6 6 0 0 0 6 6h3"/>
        <path d="M15 15l3 3-3 3"/>
    `
};


function createIcon(name, className = "") {
    const svg = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "svg"
    );

    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "18");
    svg.setAttribute("height", "18");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    if (className) {
        svg.classList.add(className);
    }

    svg.innerHTML = ICONS[name] || ICONS.more;

    return svg;
}


function setButtonIcon(button, iconName) {
    if (!button) return;
    button.replaceChildren(createIcon(iconName));
}


// =================================
// MARKDOWN
// =================================

function renderMarkdown(element, text) {
    if (!element) return;

    if (
        typeof marked === "undefined" ||
        typeof DOMPurify === "undefined"
    ) {
        element.textContent = text || "";
        return;
    }

    try {
        const html = marked.parse(String(text || ""), {
            breaks: true,
            gfm: true
        });

        element.innerHTML = DOMPurify.sanitize(html, {
            USE_PROFILES: {
                html: true
            }
        });

        addCodeCopyButtons(element);

    } catch (error) {
        console.error("Error Markdown:", error);
        element.textContent = text || "";
    }
}


// =================================
// COPIAR CODIGO
// =================================

function addCodeCopyButtons(container) {
    if (!container) return;

    container.querySelectorAll("pre").forEach(pre => {
        if (pre.querySelector(".copy-code-button")) return;

        const code = pre.querySelector("code");
        if (!code) return;

        const button = document.createElement("button");
        button.type = "button";
        button.className = "copy-code-button";
        button.textContent = "Copiar";

        button.addEventListener("click", async () => {
            try {
                await copyText(code.textContent);
                button.textContent = "¡Copiado!";

                setTimeout(() => {
                    button.textContent = "Copiar";
                }, 1800);

            } catch (error) {
                console.error(error);
                button.textContent = "Error";
            }
        });

        pre.appendChild(button);
    });
}


async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return;
    }

    const temporary = document.createElement("textarea");
    temporary.value = text;
    temporary.style.position = "fixed";
    temporary.style.opacity = "0";
    document.body.appendChild(temporary);
    temporary.select();

    const copied = document.execCommand("copy");
    temporary.remove();

    if (!copied) {
        throw new Error("No se pudo copiar el texto.");
    }
}


// =================================
// ESTILOS
// =================================

function installMarkdownStyles() {
    if (document.getElementById("taren-markdown-styles")) return;

    const style = document.createElement("style");
    style.id = "taren-markdown-styles";

    style.textContent = `
        .message-markdown {
            width: 100%;
            line-height: 1.65;
            overflow-wrap: anywhere;
        }

        .message-markdown p {
            margin: 0 0 12px;
        }

        .message-markdown p:last-child {
            margin-bottom: 0;
        }

        .message-markdown h1,
        .message-markdown h2,
        .message-markdown h3,
        .message-markdown h4 {
            font-weight: 700;
            line-height: 1.3;
            margin: 20px 0 10px;
        }

        .message-markdown h1 { font-size: 1.6em; }
        .message-markdown h2 { font-size: 1.4em; }
        .message-markdown h3 { font-size: 1.2em; }

        .message-markdown ul,
        .message-markdown ol {
            padding-left: 26px;
            margin: 10px 0 14px;
        }

        .message-markdown li {
            margin: 5px 0;
        }

        .message-markdown blockquote {
            border-left: 3px solid #888;
            padding: 5px 14px;
            margin: 12px 0;
            opacity: .85;
            background: rgba(128,128,128,.08);
            border-radius: 0 7px 7px 0;
        }

        .message-markdown pre {
            position: relative;
            overflow-x: auto;
            padding: 42px 14px 14px;
            margin: 14px 0;
            border-radius: 10px;
            background: #171717;
            color: #eee;
            border: 1px solid rgba(255,255,255,.12);
            white-space: pre;
        }

        .message-markdown pre code {
            background: transparent;
            padding: 0;
            color: inherit;
            font-family: Consolas, Monaco, monospace;
            font-size: 13px;
            line-height: 1.6;
        }

        .message-markdown code {
            font-family: Consolas, Monaco, monospace;
            background: rgba(128,128,128,.18);
            padding: 2px 5px;
            border-radius: 5px;
            font-size: .9em;
        }

        .message-markdown .copy-code-button {
            position: absolute;
            top: 8px;
            right: 8px;
            border: 1px solid rgba(255,255,255,.2);
            border-radius: 6px;
            padding: 5px 10px;
            background: #333;
            color: white;
            cursor: pointer;
            font-size: 12px;
        }

        .message-markdown .copy-code-button:hover {
            background: #505050;
        }

        .message-markdown table {
            border-collapse: collapse;
            display: block;
            overflow-x: auto;
            width: 100%;
            margin: 14px 0;
        }

        .message-markdown th,
        .message-markdown td {
            border: 1px solid rgba(128,128,128,.4);
            padding: 8px 12px;
            text-align: left;
        }

        .message-markdown th {
            font-weight: 700;
            background: rgba(128,128,128,.12);
        }

        .message-markdown a {
            color: #60a5fa;
            text-decoration: underline;
        }

        .message-markdown hr {
            border: none;
            border-top: 1px solid rgba(128,128,128,.35);
            margin: 18px 0;
        }

        /* =================================
           TAREN AI - ANIMACION DE PENSAMIENTO
        ================================= */

        .taren-thinking {
            position: relative;
            isolation: isolate;
            display: inline-flex;
            flex-direction: column;
            gap: 12px;
            min-width: 245px;
            max-width: 100%;
            padding: 15px 17px;
            margin: 4px 0;
            overflow: hidden;
            border: 1px solid rgba(111,140,255,.22);
            border-radius: 13px;

            background:
                linear-gradient(
                    120deg,
                    rgba(39,50,91,.18),
                    rgba(73,43,112,.16),
                    rgba(25,35,65,.20)
                );

            box-shadow:
                0 0 18px rgba(75,110,255,.09),
                inset 0 0 18px rgba(120,100,255,.04);

            animation: taren-glow 2.8s ease-in-out infinite;
        }

        /* Luz que atraviesa toda la tarjeta */

        .taren-thinking::after {
            content: "";
            position: absolute;
            z-index: 0;
            top: -30%;
            bottom: -30%;
            left: -55%;
            width: 42%;
            pointer-events: none;

            background: linear-gradient(
                90deg,
                transparent,
                rgba(96,165,250,.10),
                rgba(167,139,250,.28),
                rgba(191,219,254,.18),
                transparent
            );

            filter: blur(10px);
            transform: skewX(-18deg);
            animation: taren-card-light 2.5s ease-in-out infinite;
        }

        .taren-thinking-top {
            position: relative;
            z-index: 1;
            display: flex;
            align-items: center;
            gap: 10px;
        }

        /* Punto luminoso */

        .taren-thinking-orb {
            position: relative;
            width: 10px;
            height: 10px;
            flex: 0 0 10px;
            border-radius: 50%;
            background: #60a5fa;

            box-shadow:
                0 0 7px #60a5fa,
                0 0 16px rgba(96,165,250,.8),
                0 0 25px rgba(139,92,246,.35);

            animation: taren-orb 1.5s ease-in-out infinite;
        }

        .taren-thinking-orb::after {
            content: "";
            position: absolute;
            inset: -5px;
            border: 1px solid rgba(96,165,250,.6);
            border-radius: 50%;
            animation: taren-orb-ring 1.8s ease-out infinite;
        }

        /* TEXTO CON RESPLANDOR AZUL-VIOLETA */

        .taren-thinking-label {
            position: relative;
            display: inline-block;
            overflow: hidden;
            color: #dce6ff;
            font-size: 13px;
            font-weight: 600;
            letter-spacing: .15px;

            text-shadow:
                0 0 5px rgba(96,165,250,.28),
                0 0 10px rgba(139,92,246,.20),
                0 0 16px rgba(96,165,250,.10);
        }

        .taren-thinking-label::after {
            content: "";
            position: absolute;
            z-index: 2;
            top: -50%;
            bottom: -50%;
            left: -65%;
            width: 45%;
            pointer-events: none;

            transform: skewX(-20deg);

            background: linear-gradient(
                90deg,
                transparent,
                rgba(255,255,255,.85),
                rgba(125,160,255,.65),
                transparent
            );

            filter: blur(4px);
            animation: taren-text-light 2.2s ease-in-out infinite;
        }

        /* Tres puntos */

        .taren-thinking-dots {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            margin-left: 1px;
        }

        .taren-thinking-dots span {
            width: 4px;
            height: 4px;
            border-radius: 50%;
            background: #91a9ff;

            box-shadow:
                0 0 7px rgba(120,150,255,.8),
                0 0 12px rgba(139,92,246,.35);

            animation: taren-dot 1.2s ease-in-out infinite;
        }

        .taren-thinking-dots span:nth-child(2) {
            animation-delay: .18s;
        }

        .taren-thinking-dots span:nth-child(3) {
            animation-delay: .36s;
        }

        /* Barra de luz */

        .taren-thinking-track {
            position: relative;
            z-index: 1;
            height: 3px;
            overflow: hidden;
            border-radius: 20px;
            background: rgba(130,150,220,.15);
        }

        .taren-thinking-track::after {
            content: "";
            position: absolute;
            top: 0;
            bottom: 0;
            left: -35%;
            width: 35%;
            border-radius: inherit;

            background: linear-gradient(
                90deg,
                transparent,
                #60a5fa,
                #a78bfa,
                #c4b5fd,
                transparent
            );

            box-shadow:
                0 0 8px #818cf8,
                0 0 15px rgba(96,165,250,.6);

            animation: taren-track 1.8s ease-in-out infinite;
        }

        @keyframes taren-card-light {
            0% {
                left: -55%;
                opacity: 0;
            }

            15% {
                opacity: 1;
            }

            75% {
                opacity: .8;
            }

            100% {
                left: 125%;
                opacity: 0;
            }
        }

        @keyframes taren-text-light {
            0% {
                left: -65%;
            }

            65%, 100% {
                left: 130%;
            }
        }

        @keyframes taren-track {
            0% {
                left: -35%;
            }

            100% {
                left: 110%;
            }
        }

        @keyframes taren-dot {
            0%, 60%, 100% {
                opacity: .3;
                transform: translateY(0);
            }

            30% {
                opacity: 1;
                transform: translateY(-3px);
            }
        }

        @keyframes taren-orb {
            0%, 100% {
                opacity: .7;
                transform: scale(.9);
            }

            50% {
                opacity: 1;
                transform: scale(1.15);
            }
        }

        @keyframes taren-orb-ring {
            0% {
                transform: scale(.65);
                opacity: .8;
            }

            100% {
                transform: scale(1.8);
                opacity: 0;
            }
        }

        @keyframes taren-glow {
            0%, 100% {
                box-shadow:
                    0 0 14px rgba(75,110,255,.05),
                    inset 0 0 14px rgba(120,100,255,.025);
            }

            50% {
                box-shadow:
                    0 0 24px rgba(75,110,255,.15),
                    inset 0 0 20px rgba(120,100,255,.07);
            }
        }

        @media (prefers-reduced-motion: reduce) {
            .taren-thinking,
            .taren-thinking::after,
            .taren-thinking * {
                animation: none !important;
            }
        }

        /* =================================
           ACCIONES DE RESPUESTA
        ================================= */

        .assistant-actions {
            display: flex;
            align-items: center;
            gap: 5px;
            margin-top: 12px;
            flex-wrap: wrap;
        }

        .assistant-action-button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 34px;
            height: 34px;
            padding: 0;
            border: 1px solid transparent;
            border-radius: 9px;
            background: transparent;
            color: var(--muted, #999);
            cursor: pointer;
            opacity: .78;
            transition:
                background .18s ease,
                color .18s ease,
                opacity .18s ease,
                border-color .18s ease;
        }

        .assistant-action-button svg {
            width: 17px;
            height: 17px;
            pointer-events: none;
        }

        .assistant-action-button:hover {
            background: rgba(128,128,128,.14);
            color: var(--text, #fff);
            opacity: 1;
        }

        .assistant-action-button.active {
            background: rgba(59,130,246,.13);
            color: #60a5fa;
            border-color: rgba(59,130,246,.2);
            opacity: 1;
        }

        .assistant-action-button:focus-visible,
        .assistant-menu-item:focus-visible,
        .history-menu-button:focus-visible {
            outline: 2px solid #60a5fa;
            outline-offset: 2px;
        }

        .assistant-more-wrap {
            position: relative;
        }

        .assistant-more-menu {
            position: absolute;
            z-index: 100;
            left: 0;
            bottom: 42px;
            width: 245px;
            padding: 7px;
            border: 1px solid rgba(128,128,128,.22);
            border-radius: 13px;
            background: var(--menu-background, #252525);
            color: var(--menu-color, #fff);
            box-shadow: 0 12px 35px rgba(0,0,0,.3);
            animation: taren-menu-in .14s ease;
        }

        @keyframes taren-menu-in {
            from {
                opacity: 0;
                transform: translateY(5px);
            }

            to {
                opacity: 1;
                transform: translateY(0);
            }
        }

        .assistant-menu-date {
            padding: 9px 10px;
            color: inherit;
            opacity: .55;
            font-size: 11px;
            border-bottom: 1px solid rgba(128,128,128,.15);
            margin-bottom: 5px;
        }

        .assistant-menu-item {
            display: flex;
            align-items: center;
            gap: 11px;
            width: 100%;
            padding: 10px;
            border: 0;
            border-radius: 8px;
            background: transparent;
            color: inherit;
            text-align: left;
            cursor: pointer;
            font-size: 13px;
            transition: background .15s ease;
        }

        .assistant-menu-item svg {
            width: 16px;
            height: 16px;
            opacity: .75;
            flex-shrink: 0;
        }

        .assistant-menu-item:hover {
            background: rgba(128,128,128,.15);
        }

        .assistant-menu-item:disabled {
            opacity: .45;
            cursor: not-allowed;
        }

        .assistant-message-wrapper {
            min-width: 0;
            width: 100%;
        }

        /* =================================
           HISTORIAL
        ================================= */

        .history-row {
            display: flex;
            align-items: center;
            gap: 4px;
            width: 100%;
            margin-bottom: 3px;
            padding: 2px;
            border-radius: 10px;
            transition: background .15s ease;
        }

        .history-row:hover {
            background: var(--surface-hover);
        }

        .history-item {
            display: block;
            flex: 1;
            min-width: 0;
            width: 100%;
            padding: 10px 11px;
            border: none;
            border-radius: 8px;
            background: transparent;
            color: var(--muted);
            text-align: left;
            font-size: 13px;
            font-weight: 450;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: pointer;
            transition: color .15s ease, background .15s ease;
        }

        .history-item:hover,
        .history-item.active {
            background: rgba(128,128,128,.10);
            color: var(--text);
        }

        .history-item.active {
            font-weight: 600;
        }

        .history-menu-wrap {
            position: relative;
            flex: 0 0 32px;
        }

        .history-menu-button {
            display: grid;
            place-items: center;
            width: 32px;
            height: 32px;
            border: none;
            border-radius: 8px;
            background: transparent;
            color: var(--muted);
            cursor: pointer;
            opacity: 0;
            transition: opacity .15s, background .15s, color .15s;
        }

        .history-menu-button svg {
            width: 18px;
            height: 18px;
        }

        .history-row:hover .history-menu-button,
        .history-row:focus-within .history-menu-button {
            opacity: 1;
        }

        .history-menu-button:hover {
            background: rgba(128,128,128,.16);
            color: var(--text);
        }

        .history-context-menu {
            position: absolute;
            z-index: 100;
            top: 34px;
            right: 0;
            width: 190px;
            padding: 5px;
            border: 1px solid rgba(128,128,128,.25);
            border-radius: 10px;
            background: var(--menu-background, #252525);
            color: var(--menu-color, #fff);
            box-shadow: 0 8px 25px rgba(0,0,0,.25);
        }

        .history-context-item {
            display: flex;
            align-items: center;
            gap: 9px;
            width: 100%;
            padding: 9px 10px;
            border: none;
            border-radius: 7px;
            background: transparent;
            color: inherit;
            text-align: left;
            font-size: 13px;
            cursor: pointer;
        }

        .history-context-item svg {
            width: 15px;
            height: 15px;
        }

        .history-context-item:hover {
            background: rgba(128,128,128,.15);
        }

        .history-context-item.delete {
            color: #ef6464;
        }

        .empty-history {
            padding: 12px 10px;
            color: var(--muted);
            font-size: 12px;
            line-height: 1.6;
        }

        @media (hover: none) {
            .history-menu-button {
                opacity: .7;
            }
        }
    `;

    document.head.appendChild(style);
}


// =================================
// MEMORIA LOCAL
// =================================

function loadConversations() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));

        if (!saved || !Array.isArray(saved.conversations)) {
            return { conversations: [], currentId: null };
        }

        return {
            conversations: saved.conversations,
            currentId: saved.currentId
        };

    } catch (error) {
        console.error("Error cargando chats:", error);
        return { conversations: [], currentId: null };
    }
}


const savedData = loadConversations();
let conversations = savedData.conversations;

let currentConversation =
    conversations.find(
        conversation => conversation.id === savedData.currentId
    ) || null;

let selectedFile = null;
let isSending = false;


// =================================
// CONTROL DE LECTURA EN VOZ ALTA
// =================================

let activeSpeech = null;
let activeReadButton = null;


function stopSpeech() {
    if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
    }

    if (activeReadButton) {
        setButtonIcon(activeReadButton, "volume");
        activeReadButton.title = "Leer respuesta en voz alta";
        activeReadButton.setAttribute(
            "aria-label",
            "Leer respuesta en voz alta"
        );
        activeReadButton.classList.remove("active");
    }

    activeSpeech = null;
    activeReadButton = null;
}


// =================================
// GUARDAR CONVERSACIONES
// =================================

function saveConversations() {
    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
                conversations,
                currentId: currentConversation?.id || null
            })
        );

    } catch (error) {
        console.error("Error guardando chats:", error);
    }
}


// =================================
// GENERAR TITULOS AUTOMATICOS
// =================================

function generateConversationTitle(text) {
    if (!text || !text.trim()) return "Nueva conversación";

    let title = text
        .replace(/\[Archivo adjunto:.*?\]/gi, "")
        .replace(/\s+/g, " ")
        .trim();

    title = title.replace(
        /^(hola|holaa+|buenas|buenos días|buenas tardes|buenas noches)[,!. ]*/i,
        ""
    );

    title = title.replace(
        /^(quiero saber|me puedes explicar|puedes explicarme|necesito saber|quisiera saber)\s+/i,
        ""
    );

    title = title.trim();
    if (!title) title = text.trim();

    title = title.charAt(0).toUpperCase() + title.slice(1);

    if (title.length > 48) {
        title = title.slice(0, 45).trim();
        const lastSpace = title.lastIndexOf(" ");

        if (lastSpace > 20) title = title.slice(0, lastSpace);
        title += "...";
    }

    return title;
}


function updateConversationTitle(conversation) {
    if (!conversation || !conversation.messages.length) return;

    const firstUserMessage = conversation.messages.find(
        message => message.role === "user"
    );

    if (!firstUserMessage) return;

    const newTitle = generateConversationTitle(firstUserMessage.text);

    if (newTitle !== conversation.title) {
        conversation.title = newTitle;
        saveConversations();
        renderHistory();
    }
}


// =================================
// APARIENCIA
// =================================

function applyTheme(theme) {
    let actualTheme = theme;

    if (theme === "system") {
        actualTheme = window.matchMedia(
            "(prefers-color-scheme: dark)"
        ).matches ? "dark" : "light";
    }

    document.body.dataset.theme = actualTheme;
    localStorage.setItem("taren-theme", theme);

    document.querySelectorAll(".theme-option").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.theme === theme
        );
    });
}


let savedTheme = localStorage.getItem("taren-theme") || "dark";
applyTheme(savedTheme);

themeButton.addEventListener("click", () => {
    const current = localStorage.getItem("taren-theme") || "dark";
    applyTheme(current === "dark" ? "light" : "dark");
});

document.querySelectorAll(".theme-option").forEach(button => {
    button.addEventListener("click", () => {
        applyTheme(button.dataset.theme);
    });
});

window.matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
        if (localStorage.getItem("taren-theme") === "system") {
            applyTheme("system");
        }
    });


// =================================
// CONFIGURACIÓN
// =================================

settingsButton.addEventListener("click", () => {
    settingsModal.classList.add("open");
});

closeSettings.addEventListener("click", () => {
    settingsModal.classList.remove("open");
});

settingsModal.addEventListener("click", event => {
    if (event.target === settingsModal) {
        settingsModal.classList.remove("open");
    }
});


// =================================
// MENÚ LATERAL
// =================================

menuButton.addEventListener("click", () => {
    sidebar.classList.add("open");
});

closeSidebar.addEventListener("click", () => {
    sidebar.classList.remove("open");
});


// =================================
// CONVERSACIONES
// =================================

function createConversation() {
    stopSpeech();

    const conversation = {
        id: Date.now() + Math.random(),
        title: "Nueva conversación",
        messages: [],
        createdAt: new Date().toISOString()
    };

    conversations.unshift(conversation);
    currentConversation = conversation;

    saveConversations();
    renderHistory();
    renderMessages();

    sidebar.classList.remove("open");
}


// =================================
// CERRAR MENÚS DEL HISTORIAL
// =================================

function closeHistoryMenus(except = null) {
    history.querySelectorAll(".history-context-menu").forEach(menu => {
        if (menu !== except) menu.remove();
    });
}


// =================================
// HISTORIAL MEJORADO
// =================================

function renderHistory() {
    history.replaceChildren();

    if (conversations.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-history";
        empty.textContent = "Tus conversaciones aparecerán aquí.";
        history.appendChild(empty);
        return;
    }

    conversations.forEach(conversation => {
        const row = document.createElement("div");
        row.className = "history-row";

        const button = document.createElement("button");
        button.type = "button";
        button.className = "history-item";

        if (
            currentConversation &&
            conversation.id === currentConversation.id
        ) {
            button.classList.add("active");
        }

        button.textContent = conversation.title;
        button.title = conversation.title;

        button.addEventListener("click", () => {
            if (currentConversation?.id !== conversation.id) {
                stopSpeech();
            }

            currentConversation = conversation;
            saveConversations();
            renderMessages();
            renderHistory();
            sidebar.classList.remove("open");
        });

        const menuWrap = document.createElement("div");
        menuWrap.className = "history-menu-wrap";

        const menuButton = document.createElement("button");
        menuButton.type = "button";
        menuButton.className = "history-menu-button";
        menuButton.appendChild(createIcon("more"));
        menuButton.title = "Opciones de conversación";
        menuButton.setAttribute(
            "aria-label",
            "Opciones de conversación: " + conversation.title
        );

        menuButton.addEventListener("click", event => {
            event.stopPropagation();

            const existingMenu =
                menuWrap.querySelector(".history-context-menu");

            closeHistoryMenus();

            if (existingMenu) return;

            const menu = document.createElement("div");
            menu.className = "history-context-menu";

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className =
                "history-context-item delete";

            deleteButton.append(
                createIcon("trash"),
                document.createTextNode("Eliminar conversación")
            );

            deleteButton.addEventListener("click", event => {
                event.stopPropagation();
                menu.remove();
                deleteConversation(conversation.id);
            });

            menu.appendChild(deleteButton);
            menuWrap.appendChild(menu);
        });

        menuWrap.appendChild(menuButton);
        row.append(button, menuWrap);
        history.appendChild(row);
    });
}


document.addEventListener("click", event => {
    if (!history.contains(event.target)) {
        closeHistoryMenus();
    }
});


// =================================
// ELIMINAR CONVERSACIONES
// =================================

function deleteConversation(conversationId) {
    const conversation = conversations.find(
        item => item.id === conversationId
    );

    if (!conversation) return;

    const confirmed = window.confirm(
        '¿Eliminar la conversación "' +
        conversation.title +
        '"? Esta acción no se puede deshacer.'
    );

    if (!confirmed) return;

    const deletingCurrent =
        currentConversation &&
        currentConversation.id === conversationId;

    if (deletingCurrent) {
        stopSpeech();
    }

    conversations = conversations.filter(
        item => item.id !== conversationId
    );

    if (deletingCurrent) {
        currentConversation = null;

        if (conversations.length > 0) {
            currentConversation = conversations[0];
            saveConversations();
            renderHistory();
            renderMessages();
        } else {
            createConversation();
        }

        return;
    }

    saveConversations();
    renderHistory();
    renderMessages();
}


// =================================
// FECHA Y HORA
// =================================

function formatMessageDate(dateValue) {
    const date = dateValue ? new Date(dateValue) : new Date();

    if (Number.isNaN(date.getTime())) return "Fecha no disponible";

    const today = new Date();
    const isToday = date.toDateString() === today.toDateString();

    const dateText = isToday
        ? "Hoy"
        : date.toLocaleDateString("es-CL", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });

    const timeText = date.toLocaleTimeString("es-CL", {
        hour: "numeric",
        minute: "2-digit"
    });

    return dateText + ", " + timeText;
}


// =================================
// BOTONES DE ACCIONES
// =================================

function createActionButton(iconName, title, callback, extraClass = "") {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "assistant-action-button " + extraClass;
    button.appendChild(createIcon(iconName));
    button.title = title;
    button.setAttribute("aria-label", title);

    button.addEventListener("click", callback);

    return button;
}


function createMenuItem(iconName, label, callback, disabled = false) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "assistant-menu-item";
    button.disabled = disabled;

    const text = document.createElement("span");
    text.textContent = label;

    button.append(createIcon(iconName), text);

    if (callback) {
        button.addEventListener("click", callback);
    }

    return button;
}


// =================================
// ACCIONES DE RESPUESTA
// =================================

function createAssistantActions(messageObject, conversation) {
    const actions = document.createElement("div");
    actions.className = "assistant-actions";

    // COPIAR

    const copyButton = createActionButton(
        "copy",
        "Copiar respuesta",
        async () => {
            try {
                await copyText(messageObject.text || "");

                setButtonIcon(copyButton, "check");
                copyButton.title = "Copiado";
                copyButton.setAttribute("aria-label", "Copiado");

                setTimeout(() => {
                    setButtonIcon(copyButton, "copy");
                    copyButton.title = "Copiar respuesta";
                    copyButton.setAttribute(
                        "aria-label",
                        "Copiar respuesta"
                    );
                }, 1600);

            } catch (error) {
                console.error(error);
                copyButton.title = "No se pudo copiar";
            }
        }
    );


    // ME GUSTA

    const likeButton = createActionButton(
        "like",
        "Me gusta",
        () => {
            messageObject.feedback =
                messageObject.feedback === "like" ? null : "like";

            likeButton.classList.toggle(
                "active",
                messageObject.feedback === "like"
            );

            dislikeButton.classList.remove("active");

            saveConversations();
        }
    );


    // NO ME GUSTA

    const dislikeButton = createActionButton(
        "dislike",
        "No me gusta",
        () => {
            messageObject.feedback =
                messageObject.feedback === "dislike" ? null : "dislike";

            dislikeButton.classList.toggle(
                "active",
                messageObject.feedback === "dislike"
            );

            likeButton.classList.remove("active");

            saveConversations();
        }
    );


    if (messageObject.feedback === "like") {
        likeButton.classList.add("active");
    }

    if (messageObject.feedback === "dislike") {
        dislikeButton.classList.add("active");
    }


    // COMPARTIR

    const shareButton = createActionButton(
        "share",
        "Compartir respuesta",
        async () => {
            const shareData = {
                title: "Respuesta de Taren AI",
                text: messageObject.text || ""
            };

            try {
                if (navigator.share) {
                    await navigator.share(shareData);
                } else {
                    await copyText(messageObject.text || "");

                    setButtonIcon(shareButton, "check");
                    shareButton.title = "Texto copiado para compartir";

                    setTimeout(() => {
                        setButtonIcon(shareButton, "share");
                        shareButton.title = "Compartir respuesta";
                    }, 1800);
                }

            } catch (error) {
                if (error.name !== "AbortError") {
                    console.error("Error al compartir:", error);
                }
            }
        }
    );


    // LEER Y DETENER EN VOZ ALTA

    const readButton = createActionButton(
        "volume",
        "Leer respuesta en voz alta",
        () => {
            if (!("speechSynthesis" in window)) {
                alert("Tu navegador no admite lectura en voz alta.");
                return;
            }

            // Si este botón ya está leyendo, detener la voz.
            if (activeReadButton === readButton) {
                stopSpeech();
                return;
            }

            // Detener cualquier lectura anterior.
            stopSpeech();

            const textToRead = messageObject.text || "";

            if (!textToRead.trim()) return;

            const utterance = new SpeechSynthesisUtterance(textToRead);

            utterance.lang = "es-CL";

            activeSpeech = utterance;
            activeReadButton = readButton;

            setButtonIcon(readButton, "stop");
            readButton.title = "Detener lectura";
            readButton.setAttribute(
                "aria-label",
                "Detener lectura"
            );
            readButton.classList.add("active");

            utterance.onend = () => {
                if (activeSpeech === utterance) {
                    stopSpeech();
                }
            };

            utterance.onerror = () => {
                if (activeSpeech === utterance) {
                    stopSpeech();
                }
            };

            window.speechSynthesis.speak(utterance);
        }
    );


    // MENU DE TRES PUNTOS

    const moreWrap = document.createElement("div");
    moreWrap.className = "assistant-more-wrap";

    const moreButton = createActionButton(
        "more",
        "Más opciones",
        event => {
            event.stopPropagation();

            const existingMenu =
                moreWrap.querySelector(".assistant-more-menu");

            document.querySelectorAll(".assistant-more-menu").forEach(menu => {
                menu.remove();
            });

            if (existingMenu) return;

            const menu = document.createElement("div");
            menu.className = "assistant-more-menu";

            const date = document.createElement("div");
            date.className = "assistant-menu-date";
            date.textContent = formatMessageDate(messageObject.createdAt);

            const retryButton = createMenuItem(
                "refresh",
                "Regenerar respuesta",
                () => {
                    menu.remove();
                    retryAssistantMessage(conversation, messageObject);
                },
                isSending
            );

            const continueButton = createMenuItem(
                "branch",
                "Continuar en un chat nuevo",
                () => {
                    menu.remove();
                    continueInNewChat(conversation, messageObject);
                }
            );

            menu.append(
                date,
                retryButton,
                continueButton
            );

            moreWrap.appendChild(menu);
        }
    );

    moreWrap.appendChild(moreButton);


    actions.addEventListener("click", event => {
        if (!moreWrap.contains(event.target)) {
            const menu = moreWrap.querySelector(".assistant-more-menu");

            if (menu) menu.remove();
        }
    });


    actions.append(
        copyButton,
        likeButton,
        dislikeButton,
        shareButton,
        readButton,
        moreWrap
    );

    return actions;
}


// Cerrar menús de respuestas al hacer clic fuera.

document.addEventListener("click", event => {
    if (!event.target.closest(".assistant-more-wrap")) {
        document.querySelectorAll(".assistant-more-menu").forEach(menu => {
            menu.remove();
        });
    }
});


// =================================
// REINTENTAR RESPUESTA
// =================================

async function retryAssistantMessage(conversation, assistantMessage) {
    if (isSending) return;

    const assistantIndex = conversation.messages.indexOf(assistantMessage);
    if (assistantIndex < 0) return;

    let userIndex = assistantIndex - 1;

    while (
        userIndex >= 0 &&
        conversation.messages[userIndex].role !== "user"
    ) {
        userIndex--;
    }

    if (userIndex < 0) {
        alert("No se encontró el mensaje original para reintentar.");
        return;
    }

    const originalUserMessage = conversation.messages[userIndex].text;

    conversation.messages.splice(userIndex + 1);

    const replacementMessage = {
        role: "assistant",
        text: "Taren está pensando…",
        createdAt: new Date().toISOString()
    };

    conversation.messages.push(replacementMessage);

    saveConversations();

    if (currentConversation?.id === conversation.id) {
        renderMessages();
    }

    isSending = true;
    sendButton.disabled = true;

    try {
        const historyToSend = conversation.messages
            .slice(0, -1)
            .map(message => ({
                role: message.role,
                text: message.text
            }));

        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                message: originalUserMessage,
                history: historyToSend.slice(0, -1)
            })
        });

        let receivedText = false;

        await readStreamingResponse(response, piece => {
            if (!receivedText) {
                replacementMessage.text = "";
                receivedText = true;
            }

            replacementMessage.text += piece;
            saveConversations();

            if (currentConversation?.id === conversation.id) {
                renderMessages();
            }
        });

        if (!receivedText) {
            throw new Error("Taren no devolvió una respuesta.");
        }

    } catch (error) {
        console.error("Error al reintentar:", error);

        replacementMessage.text =
            "No se pudo reintentar la respuesta.\n\nDetalle: " + error.message;

    } finally {
        isSending = false;
        sendButton.disabled = false;
        saveConversations();

        if (currentConversation?.id === conversation.id) {
            renderMessages();
        }

        renderHistory();
    }
}


// =================================
// CONTINUAR EN UN CHAT NUEVO
// =================================

function continueInNewChat(sourceConversation, assistantMessage) {
    const assistantIndex = sourceConversation.messages.indexOf(assistantMessage);
    if (assistantIndex < 0) return;

    const copiedMessages = sourceConversation.messages
        .slice(0, assistantIndex + 1)
        .map(message => ({
            ...message
        }));

    const newConversation = {
        id: Date.now() + Math.random(),
        title: "Continuación: " + sourceConversation.title,
        messages: copiedMessages,
        createdAt: new Date().toISOString()
    };

    conversations.unshift(newConversation);
    currentConversation = newConversation;

    updateConversationTitleFromConversation(newConversation);
    saveConversations();
    renderHistory();
    renderMessages();

    sidebar.classList.remove("open");
    messageInput.focus();
}


function updateConversationTitleFromConversation(conversation) {
    const firstUserMessage = conversation.messages.find(
        message => message.role === "user"
    );

    if (firstUserMessage) {
        conversation.title = "Continuación: " +
            generateConversationTitle(firstUserMessage.text);
    }
}


// =================================
// ANIMACION DE PENSAMIENTO
// =================================

function createThinkingIndicator() {
    const indicator = document.createElement("div");
    indicator.className = "taren-thinking";

    const top = document.createElement("div");
    top.className = "taren-thinking-top";

    const orb = document.createElement("span");
    orb.className = "taren-thinking-orb";

    const label = document.createElement("span");
    label.className = "taren-thinking-label";
    label.textContent = "Taren está pensando";

    const dots = document.createElement("span");
    dots.className = "taren-thinking-dots";

    for (let i = 0; i < 3; i++) {
        const dot = document.createElement("span");
        dots.appendChild(dot);
    }

    top.append(orb, label, dots);

    const track = document.createElement("div");
    track.className = "taren-thinking-track";

    indicator.append(top, track);

    return indicator;
}


function isThinkingMessage(text) {
    return (
        text === "Taren está pensando…" ||
        text === "Taren está pensando..."
    );
}


// =================================
// MOSTRAR MENSAJES
// =================================

function renderMessages() {
    // Detener la voz antes de reconstruir los mensajes.
    stopSpeech();

    chatMessages.replaceChildren();

    const hasMessages =
        currentConversation &&
        currentConversation.messages.length > 0;

    welcome.style.display = hasMessages ? "none" : "block";
    chatMessages.classList.toggle("visible", hasMessages);

    if (!hasMessages) return;

    currentConversation.messages.forEach(message => {
        if (message.role === "assistant" && !message.createdAt) {
            message.createdAt = new Date().toISOString();
        }

        addMessageToScreen(
            message.role,
            message.text,
            message,
            true,
            currentConversation
        );
    });

    saveConversations();
    chatMessages.scrollTop = chatMessages.scrollHeight;
}


function addMessageToScreen(
    role,
    text,
    messageObject = null,
    showActions = true,
    conversation = currentConversation
) {
    const message = document.createElement("div");
    message.className = "message";

    message.classList.add(
        role === "user" ? "user-message" : "assistant-message"
    );

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "T";

    const content = document.createElement("div");
    content.className = "message-content";

    const name = document.createElement("div");
    name.className = "message-role";
    name.textContent = role === "user" ? "Tú" : "Taren AI";

    const wrapper = document.createElement("div");
    wrapper.className = "assistant-message-wrapper";

    const paragraph = document.createElement("div");
    paragraph.className = "message-markdown";

    if (role === "user") {
        paragraph.textContent = text;

    } else {
        // Si Taren está pensando, mostrar la animación.
        if (isThinkingMessage(text)) {
            paragraph.appendChild(createThinkingIndicator());

        } else {
            renderMarkdown(paragraph, text);
        }

        // No mostrar acciones mientras está pensando.
        if (
            showActions &&
            messageObject &&
            !isThinkingMessage(text)
        ) {
            wrapper.appendChild(
                createAssistantActions(messageObject, conversation)
            );
        }
    }

    wrapper.insertBefore(paragraph, wrapper.firstChild);
    content.append(name, wrapper);

    if (role === "user") {
        message.appendChild(content);
    } else {
        message.append(avatar, content);
    }

    chatMessages.appendChild(message);

    chatMessages.scrollTop = chatMessages.scrollHeight;

    return paragraph;
}


// =================================
// RESPUESTA EN STREAMING
// =================================

async function readStreamingResponse(response, onText) {
    if (!response.ok) {
        let detail = "Error HTTP " + response.status;

        try {
            const data = await response.json();
            detail = data.detail || detail;
        } catch {}

        throw new Error(detail);
    }

    if (!response.body) {
        throw new Error("El servidor no permite streaming.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";
    let finished = false;

    function processBlock(block) {
        const dataLine = block
            .split(/\r?\n/)
            .find(line => line.startsWith("data:"));

        if (!dataLine) return;

        const rawData = dataLine.slice(5).trim();
        if (!rawData) return;

        const data = JSON.parse(rawData);

        if (data.error) throw new Error(data.error);
        if (data.text) onText(data.text);
        if (data.done) finished = true;
    }

    while (true) {
        const { value, done } = await reader.read();

        if (value) {
            buffer += decoder.decode(value, { stream: !done });
        }

        let separator;

        while ((separator = buffer.indexOf("\n\n")) !== -1) {
            const block = buffer.slice(0, separator);
            buffer = buffer.slice(separator + 2);
            processBlock(block);
        }

        if (done) break;
    }

    if (buffer.trim()) processBlock(buffer);

    if (!finished) {
        throw new Error("La respuesta terminó inesperadamente.");
    }
}


// =================================
// ENVIAR MENSAJES
// =================================

async function sendMessage() {
    if (isSending) return;

    const text = messageInput.value.trim();
    if (!text && !selectedFile) return;

    if (!currentConversation) createConversation();

    const conversation = currentConversation;
    let fullMessage = text;

    if (selectedFile) {
        fullMessage +=
            (fullMessage ? "\n" : "") +
            "[Archivo adjunto: " + selectedFile.name + "]";
    }

    conversation.messages.push({
        role: "user",
        text: fullMessage,
        createdAt: new Date().toISOString()
    });

    saveConversations();
    renderMessages();
    renderHistory();

    messageInput.value = "";
    messageInput.style.height = "auto";

    selectedFile = null;
    fileInput.value = "";
    attachButton.textContent = "＋";

    isSending = true;
    sendButton.disabled = true;

    const assistantMessage = {
        role: "assistant",
        text: "Taren está pensando…",
        createdAt: new Date().toISOString()
    };

    conversation.messages.push(assistantMessage);

    const assistantParagraph = addMessageToScreen(
        "assistant",
        assistantMessage.text,
        assistantMessage,
        false,
        conversation
    );

    let receivedFirstText = false;

    try {
        const historyToSend = conversation.messages
            .filter(message => message !== assistantMessage)
            .map(message => ({
                role: message.role,
                text: message.text
            }));

        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                message: fullMessage,
                history: historyToSend
            })
        });

        await readStreamingResponse(response, piece => {
            if (!receivedFirstText) {
                // Quitar la animación cuando llega la respuesta.
                assistantMessage.text = "";
                assistantParagraph.replaceChildren();
                receivedFirstText = true;
            }

            assistantMessage.text += piece;

            renderMarkdown(
                assistantParagraph,
                assistantMessage.text
            );

            chatMessages.scrollTop = chatMessages.scrollHeight;
        });

        if (!receivedFirstText) {
            throw new Error("Taren no recibió texto de Gemini.");
        }

    } catch (error) {
        console.error("Taren AI:", error);

        if (receivedFirstText) {
            assistantMessage.text +=
                "\n\n[La respuesta se interrumpió: " +
                error.message + "]";
        } else {
            assistantMessage.text =
                "Taren no pudo completar la respuesta.\n\n" +
                "Detalle: " + error.message;
        }

        renderMarkdown(assistantParagraph, assistantMessage.text);

    } finally {
        isSending = false;
        sendButton.disabled = false;

        if (receivedFirstText) {
            updateConversationTitle(conversation);
        }

        saveConversations();

        if (
            currentConversation &&
            currentConversation.id === conversation.id
        ) {
            renderMessages();
        }

        renderHistory();
        messageInput.focus();
    }
}


// =================================
// EVENTOS DEL CHAT
// =================================

sendButton.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";
    messageInput.style.height =
        Math.min(messageInput.scrollHeight, 160) + "px";
});


// =================================
// NUEVO CHAT
// =================================

newChatButton.addEventListener("click", () => {
    stopSpeech();
    createConversation();
    messageInput.focus();
});


// =================================
// SUGERENCIAS
// =================================

document.querySelectorAll(".suggestion").forEach(button => {
    button.addEventListener("click", () => {
        messageInput.value = button.dataset.prompt;
        sendMessage();
    });
});


// =================================
// ARCHIVOS
// =================================

attachButton.addEventListener("click", () => {
    fileInput.click();
});

fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) return;

    selectedFile = file;
    attachButton.textContent = "✓";
});


// =================================
// INICIO
// =================================

installMarkdownStyles();
renderHistory();
renderMessages();

console.log(
    "Taren AI 2.2: resplandor azul-violeta, animación de pensamiento, lectura en voz alta con detener, iconos SVG, streaming, memoria y chats activados."
);
