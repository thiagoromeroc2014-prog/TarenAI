
/* =================================
   TAREN AI 1.6
   STREAMING + MEMORIA + CHATS
   TITULOS AUTOMATICOS
   ELIMINAR CONVERSACIONES
   MARKDOWN + CODIGO + COPIAR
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
                await navigator.clipboard.writeText(code.textContent);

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


// =================================
// ESTILOS MARKDOWN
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
    `;

    document.head.appendChild(style);
}


// =================================
// MEMORIA LOCAL
// =================================

function loadConversations() {
    try {
        const saved = JSON.parse(
            localStorage.getItem(STORAGE_KEY)
        );

        if (!saved || !Array.isArray(saved.conversations)) {
            return {
                conversations: [],
                currentId: null
            };
        }

        return {
            conversations: saved.conversations,
            currentId: saved.currentId
        };

    } catch (error) {
        console.error("Error cargando chats:", error);

        return {
            conversations: [],
            currentId: null
        };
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
    if (!text || !text.trim()) {
        return "Nueva conversación";
    }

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

        if (lastSpace > 20) {
            title = title.slice(0, lastSpace);
        }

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

    const newTitle = generateConversationTitle(
        firstUserMessage.text
    );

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
    const current =
        localStorage.getItem("taren-theme") || "dark";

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


function renderHistory() {
    history.replaceChildren();

    if (conversations.length === 0) {
        const empty = document.createElement("p");

        empty.className = "empty-history";
        empty.textContent =
            "Tus conversaciones aparecerán aquí.";

        history.appendChild(empty);

        return;
    }

    conversations.forEach(conversation => {
        const row = document.createElement("div");

        row.className = "history-row";
        row.style.display = "flex";
        row.style.alignItems = "stretch";
        row.style.gap = "6px";
        row.style.width = "100%";

        const button = document.createElement("button");

        button.className = "history-item";
        button.style.flex = "1";
        button.style.minWidth = "0";

        if (
            currentConversation &&
            conversation.id === currentConversation.id
        ) {
            button.classList.add("active");
        }

        button.textContent = conversation.title;

        button.addEventListener("click", () => {
            currentConversation = conversation;

            saveConversations();

            renderMessages();
            renderHistory();

            sidebar.classList.remove("open");
        });


        const deleteButton = document.createElement("button");

        deleteButton.type = "button";
        deleteButton.className = "delete-chat-button";
        deleteButton.textContent = "×";
        deleteButton.title = "Eliminar conversación";

        deleteButton.setAttribute(
            "aria-label",
            "Eliminar conversación: " + conversation.title
        );

        deleteButton.style.flex = "0 0 34px";
        deleteButton.style.width = "34px";
        deleteButton.style.border =
            "1px solid rgba(239, 68, 68, 0.35)";
        deleteButton.style.borderRadius = "8px";
        deleteButton.style.background = "transparent";
        deleteButton.style.color = "#ef4444";
        deleteButton.style.cursor = "pointer";
        deleteButton.style.fontSize = "21px";
        deleteButton.style.lineHeight = "1";

        deleteButton.addEventListener("click", () => {
            deleteConversation(conversation.id);
        });

        row.append(button, deleteButton);

        history.appendChild(row);
    });
}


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
// MOSTRAR MENSAJES
// =================================

function renderMessages() {
    chatMessages.replaceChildren();

    const hasMessages =
        currentConversation &&
        currentConversation.messages.length > 0;

    welcome.style.display = hasMessages ? "none" : "block";

    chatMessages.classList.toggle("visible", hasMessages);

    if (!hasMessages) return;

    currentConversation.messages.forEach(message => {
        addMessageToScreen(message.role, message.text);
    });

    chatMessages.scrollTop = chatMessages.scrollHeight;
}


function addMessageToScreen(role, text) {
    const message = document.createElement("div");

    message.className = "message";

    const avatar = document.createElement("div");

    avatar.className = "message-avatar";
    avatar.textContent = "T";

    const content = document.createElement("div");

    content.className = "message-content";

    const name = document.createElement("div");

    name.className = "message-role";
    name.textContent = role === "user" ? "Tú" : "Taren AI";

    const paragraph = document.createElement("div");

    paragraph.className = "message-markdown";

    if (role === "user") {
        paragraph.textContent = text;
    } else {
        renderMarkdown(paragraph, text);
    }

    content.append(name, paragraph);
    message.append(avatar, content);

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

        if (data.error) {
            throw new Error(data.error);
        }

        if (data.text) {
            onText(data.text);
        }

        if (data.done) {
            finished = true;
        }
    }


    while (true) {
        const { value, done } = await reader.read();

        if (value) {
            buffer += decoder.decode(value, {
                stream: !done
            });
        }

        let separator;

        while ((separator = buffer.indexOf("\n\n")) !== -1) {
            const block = buffer.slice(0, separator);

            buffer = buffer.slice(separator + 2);

            processBlock(block);
        }

        if (done) break;
    }

    if (buffer.trim()) {
        processBlock(buffer);
    }

    if (!finished) {
        throw new Error(
            "La respuesta terminó inesperadamente."
        );
    }
}


// =================================
// ENVIAR MENSAJES
// =================================

async function sendMessage() {
    if (isSending) return;

    const text = messageInput.value.trim();

    if (!text && !selectedFile) return;

    if (!currentConversation) {
        createConversation();
    }

    const conversation = currentConversation;

    let fullMessage = text;

    if (selectedFile) {
        fullMessage +=
            (fullMessage ? "\n" : "") +
            "[Archivo adjunto: " + selectedFile.name + "]";
    }


    conversation.messages.push({
        role: "user",
        text: fullMessage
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
        text: "Taren está pensando…"
    };

    conversation.messages.push(assistantMessage);

    const assistantParagraph = addMessageToScreen(
        "assistant",
        assistantMessage.text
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

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                message: fullMessage,
                history: historyToSend
            })
        });


        await readStreamingResponse(response, piece => {
            if (!receivedFirstText) {
                assistantMessage.text = "";
                assistantParagraph.replaceChildren();
                receivedFirstText = true;
            }

            assistantMessage.text += piece;

            renderMarkdown(
                assistantParagraph,
                assistantMessage.text
            );

            chatMessages.scrollTop =
                chatMessages.scrollHeight;
        });


        if (!receivedFirstText) {
            throw new Error(
                "Taren no recibió texto de Gemini."
            );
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

        renderMarkdown(
            assistantParagraph,
            assistantMessage.text
        );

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
    "Taren AI 1.6: streaming, memoria, chats, títulos automáticos, eliminación y Markdown activados."
);
