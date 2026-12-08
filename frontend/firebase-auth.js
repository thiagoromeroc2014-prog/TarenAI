/* =========================================
   TAREN AI 2.4
   FIREBASE AUTHENTICATION
   CUENTA INTEGRADA EN SIDEBAR
   GOOGLE + TELEFONO + SMS
   FIREBASE SDK 12.6.0
========================================= */

import {
    initializeApp,
    getApps
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    signInWithPhoneNumber,
    RecaptchaVerifier,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";


// =========================================
// CONFIGURACIÓN DE FIREBASE
// =========================================

const firebaseConfig = {
    apiKey: "AIzaSyDzRs42MrMImXyze2qjjPhvB08BBOZ09z4",
    authDomain: "tarenai-oficial.firebaseapp.com",
    projectId: "tarenai-oficial",
    storageBucket: "tarenai-oficial.firebasestorage.app",
    messagingSenderId: "380492886921",
    appId: "1:380492886921:web:f6b3c115bb4534dedca758",
    measurementId: "G-JQCB1MXSJV"
};


// =========================================
// INICIALIZAR FIREBASE
// =========================================

const app = getApps().length
    ? getApps()[0]
    : initializeApp(firebaseConfig);

const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
    prompt: "select_account"
});


// =========================================
// ELEMENTOS DE LA INTERFAZ
// =========================================

const accountButton = document.getElementById("accountButton");
const accountAvatar = document.getElementById("accountAvatar");
const accountSubtitle = document.getElementById("accountSubtitle");

let currentUser = null;
let confirmationResult = null;
let recaptchaVerifier = null;


// =========================================
// ESTILOS DE AUTENTICACIÓN
// =========================================

const styles = document.createElement("style");

styles.textContent = `
    .taren-auth-overlay {
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: rgba(0,0,0,.72);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
        font-family: Inter, Arial, sans-serif;
    }

    .taren-auth-overlay[hidden] {
        display: none !important;
    }

    .taren-auth-card {
        width: 100%;
        max-width: 390px;
        max-height: 92vh;
        overflow-y: auto;
        background: #202020;
        color: #fff;
        border: 1px solid #383838;
        border-radius: 18px;
        padding: 30px;
        box-shadow: 0 20px 70px rgba(0,0,0,.4);
        position: relative;
    }

    .taren-auth-close {
        position: absolute;
        right: 15px;
        top: 12px;
        width: 34px;
        height: 34px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: #aaa;
        font-size: 25px;
        cursor: pointer;
    }

    .taren-auth-close:hover {
        background: #333;
        color: #fff;
    }

    .taren-auth-logo {
        width: 48px;
        height: 48px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 14px;
        background: #fff;
        color: #111;
        font-size: 27px;
        font-weight: 800;
        margin-bottom: 20px;
    }

    .taren-auth-card h2 {
        font-size: 23px;
        margin: 0 0 8px;
    }

    .taren-auth-description {
        color: #aaa;
        font-size: 13px;
        line-height: 1.5;
        margin-bottom: 23px;
    }

    .taren-auth-button {
        width: 100%;
        min-height: 45px;
        border-radius: 10px;
        border: 1px solid #444;
        background: #303030;
        color: white;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        margin-bottom: 11px;
    }

    .taren-auth-button:hover {
        background: #3b3b3b;
    }

    .taren-auth-button.primary {
        background: #fff;
        color: #111;
        border-color: #fff;
    }

    .taren-auth-button:disabled {
        opacity: .5;
        cursor: not-allowed;
    }

    .taren-auth-input {
        display: block;
        width: 100%;
        box-sizing: border-box;
        background: #151515;
        color: white;
        border: 1px solid #444;
        border-radius: 9px;
        padding: 13px;
        font-size: 14px;
        outline: none;
        margin-bottom: 12px;
    }

    .taren-auth-input:focus {
        border-color: #888;
    }

    .taren-auth-divider {
        display: flex;
        align-items: center;
        gap: 12px;
        color: #777;
        font-size: 12px;
        margin: 12px 0;
    }

    .taren-auth-divider::before,
    .taren-auth-divider::after {
        content: "";
        height: 1px;
        flex: 1;
        background: #444;
    }

    .taren-auth-status {
        font-size: 13px;
        line-height: 1.5;
        color: #bbb;
        min-height: 20px;
        margin-top: 8px;
        overflow-wrap: anywhere;
    }

    .taren-auth-status.error {
        color: #ff7777;
    }

    .taren-auth-status.success {
        color: #83d99a;
    }

    .taren-auth-footer {
        color: #777;
        font-size: 11px;
        text-align: center;
        margin-top: 17px;
        line-height: 1.5;
    }

    .taren-auth-account-menu {
        position: fixed;
        z-index: 99998;
        left: 14px;
        bottom: 86px;
        width: 240px;
        padding: 9px;
        border-radius: 12px;
        background: var(--menu-background, #242424);
        border: 1px solid var(--border, #444);
        color: var(--menu-color, white);
        box-shadow: 0 12px 35px rgba(0,0,0,.3);
        animation: taren-account-in .14s ease;
    }

    .taren-auth-account-menu[hidden] {
        display: none !important;
    }

    @keyframes taren-account-in {
        from {
            opacity: 0;
            transform: translateY(5px);
        }

        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .taren-auth-account-email {
        font-size: 11px;
        color: var(--muted, #aaa);
        padding: 8px 9px 10px;
        overflow-wrap: anywhere;
        border-bottom: 1px solid var(--border, #444);
        margin-bottom: 5px;
    }

    .taren-auth-menu-button {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        background: transparent;
        color: inherit;
        border: 0;
        text-align: left;
        padding: 11px 9px;
        border-radius: 8px;
        cursor: pointer;
        font-size: 13px;
    }

    .taren-auth-menu-button:hover {
        background: var(--surface-hover, #383838);
    }

    .taren-auth-menu-button.danger {
        color: #ef7777;
    }

    .taren-auth-menu-button svg {
        width: 17px;
        height: 17px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
        flex-shrink: 0;
    }

    @media (max-width: 700px) {
        .taren-auth-account-menu {
            left: 12px;
            bottom: 82px;
        }
    }

    @media (max-width: 500px) {
        .taren-auth-card {
            padding: 24px;
        }
    }
`;

document.head.appendChild(styles);


// =========================================
// MENÚ DE CUENTA
// =========================================

const accountMenu = document.createElement("div");

accountMenu.className = "taren-auth-account-menu";
accountMenu.hidden = true;

accountMenu.innerHTML = `
    <div class="taren-auth-account-email" id="tarenAccountEmail"></div>

    <div id="tarenSignedOutOptions">

        <button
            class="taren-auth-menu-button"
            id="tarenLoginOption"
            type="button"
        >
            <svg viewBox="0 0 24 24">
                <path d="M10 17l5-5-5-5"></path>
                <path d="M15 12H3"></path>
                <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"></path>
            </svg>

            Iniciar sesión
        </button>

    </div>

    <div id="tarenSignedInOptions" hidden>

        <button
            class="taren-auth-menu-button"
            id="tarenChangeAccount"
            type="button"
        >
            <svg viewBox="0 0 24 24">
                <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="10" cy="7" r="4"></circle>
                <path d="M19 8v6m-3-3h6"></path>
            </svg>

            Cambiar de cuenta
        </button>

        <button
            class="taren-auth-menu-button danger"
            id="tarenSignOut"
            type="button"
        >
            <svg viewBox="0 0 24 24">
                <path d="M10 17l5-5-5-5"></path>
                <path d="M15 12H3"></path>
                <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"></path>
            </svg>

            Cerrar sesión
        </button>

    </div>
`;

document.body.appendChild(accountMenu);


// =========================================
// VENTANA DE AUTENTICACIÓN
// =========================================

const overlay = document.createElement("div");

overlay.className = "taren-auth-overlay";
overlay.hidden = true;

overlay.innerHTML = `
    <div class="taren-auth-card">

        <button
            class="taren-auth-close"
            id="tarenAuthClose"
            type="button"
            aria-label="Cerrar"
        >
            ×
        </button>

        <div class="taren-auth-logo">T</div>

        <h2>Bienvenido a Taren AI</h2>

        <p class="taren-auth-description">
            Inicia sesión para acceder a tu cuenta de Taren AI.
        </p>

        <button
            class="taren-auth-button primary"
            id="tarenGoogleLogin"
            type="button"
        >
            Continuar con Google
        </button>

        <div class="taren-auth-divider">
            O continúa con tu teléfono
        </div>

        <div id="tarenPhoneSection">

            <input
                class="taren-auth-input"
                id="tarenPhone"
                type="tel"
                placeholder="+56912345678"
                autocomplete="tel"
            >

            <button
                class="taren-auth-button"
                id="tarenSendCode"
                type="button"
            >
                Enviar código SMS
            </button>

        </div>

        <div id="tarenCodeSection" hidden>

            <input
                class="taren-auth-input"
                id="tarenCode"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                placeholder="Código de verificación"
            >

            <button
                class="taren-auth-button primary"
                id="tarenVerifyCode"
                type="button"
            >
                Verificar código
            </button>

        </div>

        <div id="tarenRecaptcha"></div>

        <div class="taren-auth-status" id="tarenAuthStatus"></div>

        <div class="taren-auth-footer">
            Al continuar, utilizarás los servicios de autenticación de Firebase.
        </div>

    </div>
`;

document.body.appendChild(overlay);


// =========================================
// ELEMENTOS DEL MODAL
// =========================================

const googleButton = document.getElementById("tarenGoogleLogin");
const sendCodeButton = document.getElementById("tarenSendCode");
const verifyCodeButton = document.getElementById("tarenVerifyCode");

const phoneInput = document.getElementById("tarenPhone");
const codeInput = document.getElementById("tarenCode");

const phoneSection = document.getElementById("tarenPhoneSection");
const codeSection = document.getElementById("tarenCodeSection");

const statusElement = document.getElementById("tarenAuthStatus");
const closeButton = document.getElementById("tarenAuthClose");

const accountEmail = document.getElementById("tarenAccountEmail");

const signedOutOptions =
    document.getElementById("tarenSignedOutOptions");

const signedInOptions =
    document.getElementById("tarenSignedInOptions");


// =========================================
// FUNCIONES DE INTERFAZ
// =========================================

function openLogin() {
    accountMenu.hidden = true;
    overlay.hidden = false;
}

function closeLogin() {
    overlay.hidden = true;
}

function setStatus(message, type = "") {
    statusElement.textContent = message;
    statusElement.className = "taren-auth-status " + type;
}

function setLoading(button, loading, originalText) {
    button.disabled = loading;
    button.textContent = loading ? "Procesando..." : originalText;
}

function resetPhoneForm() {
    confirmationResult = null;

    phoneSection.hidden = false;
    codeSection.hidden = true;

    phoneInput.value = "";
    codeInput.value = "";
}


// =========================================
// MENÚ DE CUENTA
// =========================================

accountButton.addEventListener("click", event => {
    event.stopPropagation();

    accountMenu.hidden = !accountMenu.hidden;
});

document.addEventListener("click", event => {
    if (
        !accountMenu.contains(event.target) &&
        !accountButton.contains(event.target)
    ) {
        accountMenu.hidden = true;
    }
});


// =========================================
// INICIAR SESIÓN DESDE EL MENÚ
// =========================================

document.getElementById("tarenLoginOption")
    .addEventListener("click", () => {
        openLogin();
    });


// =========================================
// CERRAR MODAL
// =========================================

closeButton.addEventListener("click", () => {
    closeLogin();
});

overlay.addEventListener("click", event => {
    if (event.target === overlay) {
        closeLogin();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        accountMenu.hidden = true;
        closeLogin();
    }
});


// =========================================
// INICIAR SESIÓN CON GOOGLE
// =========================================

googleButton.addEventListener("click", async () => {
    setLoading(
        googleButton,
        true,
        "Continuar con Google"
    );

    setStatus("Abriendo Google...");

    try {
        await signInWithPopup(auth, googleProvider);

        setStatus(
            "Sesión iniciada correctamente.",
            "success"
        );

        closeLogin();

    } catch (error) {
        console.error("Error de Google:", error);

        setStatus(
            obtenerMensajeError(error),
            "error"
        );

    } finally {
        setLoading(
            googleButton,
            false,
            "Continuar con Google"
        );
    }
});


// =========================================
// CONFIGURAR RECAPTCHA
// =========================================

async function createRecaptcha() {
    if (recaptchaVerifier) {
        try {
            await recaptchaVerifier.clear();
        } catch (error) {
            console.warn(error);
        }

        recaptchaVerifier = null;
    }

    recaptchaVerifier = new RecaptchaVerifier(
        auth,
        "tarenRecaptcha",
        {
            size: "invisible",

            callback: () => {
                console.log("reCAPTCHA completado.");
            },

            "expired-callback": () => {
                setStatus(
                    "La verificación expiró. Inténtalo nuevamente.",
                    "error"
                );
            }
        }
    );

    await recaptchaVerifier.render();

    return recaptchaVerifier;
}


// =========================================
// ENVIAR CÓDIGO SMS
// =========================================

sendCodeButton.addEventListener("click", async () => {
    const phoneNumber = phoneInput.value.trim();

    if (!phoneNumber) {
        setStatus(
            "Escribe tu número de teléfono con código de país.",
            "error"
        );
        return;
    }

    if (!phoneNumber.startsWith("+")) {
        setStatus(
            "Incluye el código del país. Por ejemplo: +56...",
            "error"
        );
        return;
    }

    setLoading(
        sendCodeButton,
        true,
        "Enviar código SMS"
    );

    setStatus("Preparando verificación...");

    try {
        const verifier = await createRecaptcha();

        confirmationResult = await signInWithPhoneNumber(
            auth,
            phoneNumber,
            verifier
        );

        phoneSection.hidden = true;
        codeSection.hidden = false;

        setStatus(
            "Te enviamos un código por SMS. Escríbelo aquí.",
            "success"
        );

    } catch (error) {
        console.error("Error SMS:", error);

        setStatus(
            obtenerMensajeError(error),
            "error"
        );

        if (recaptchaVerifier) {
            try {
                await recaptchaVerifier.clear();
            } catch (e) {
                console.warn(e);
            }

            recaptchaVerifier = null;
        }

    } finally {
        setLoading(
            sendCodeButton,
            false,
            "Enviar código SMS"
        );
    }
});


// =========================================
// VERIFICAR CÓDIGO SMS
// =========================================

verifyCodeButton.addEventListener("click", async () => {
    const code = codeInput.value.trim();

    if (!confirmationResult) {
        setStatus(
            "Primero solicita un código SMS.",
            "error"
        );
        return;
    }

    if (!code) {
        setStatus(
            "Escribe el código que recibiste.",
            "error"
        );
        return;
    }

    setLoading(
        verifyCodeButton,
        true,
        "Verificar código"
    );

    setStatus("Verificando código...");

    try {
        await confirmationResult.confirm(code);

        setStatus(
            "Número verificado correctamente.",
            "success"
        );

        closeLogin();

    } catch (error) {
        console.error("Error verificando SMS:", error);

        setStatus(
            obtenerMensajeError(error),
            "error"
        );

    } finally {
        setLoading(
            verifyCodeButton,
            false,
            "Verificar código"
        );
    }
});


// =========================================
// CERRAR SESIÓN
// =========================================

document.getElementById("tarenSignOut")
    .addEventListener("click", async () => {

        try {
            accountMenu.hidden = true;

            await signOut(auth);

            closeLogin();
            resetPhoneForm();

        } catch (error) {
            console.error("Error al cerrar sesión:", error);

            setStatus(
                "No se pudo cerrar la sesión.",
                "error"
            );
        }
    });


// =========================================
// CAMBIAR CUENTA
// =========================================

document.getElementById("tarenChangeAccount")
    .addEventListener("click", async () => {

        try {
            accountMenu.hidden = true;

            await signOut(auth);

            resetPhoneForm();
            setStatus("");

            openLogin();

        } catch (error) {
            console.error("Error cambiando cuenta:", error);

            setStatus(
                "No se pudo cambiar de cuenta.",
                "error"
            );
        }
    });


// =========================================
// MENSAJES DE ERROR
// =========================================

function obtenerMensajeError(error) {
    const code = error.code || "";

    const messages = {
        "auth/popup-closed-by-user":
            "Cerraste la ventana de Google antes de terminar.",

        "auth/popup-blocked":
            "El navegador bloqueó la ventana emergente. Permítela e inténtalo otra vez.",

        "auth/unauthorized-domain":
            "Este dominio no está autorizado en Firebase Authentication.",

        "auth/invalid-phone-number":
            "El número de teléfono no es válido.",

        "auth/too-many-requests":
            "Demasiados intentos. Espera un rato antes de volver a intentarlo.",

        "auth/quota-exceeded":
            "Se alcanzó el límite de verificaciones SMS.",

        "auth/invalid-verification-code":
            "El código SMS es incorrecto.",

        "auth/code-expired":
            "El código expiró. Solicita uno nuevo.",

        "auth/captcha-check-failed":
            "Falló la verificación de seguridad. Inténtalo nuevamente.",

        "auth/operation-not-allowed":
            "Este método de inicio de sesión no está habilitado en Firebase.",

        "auth/network-request-failed":
            "Error de conexión. Revisa tu Internet."
    };

    return messages[code] ||
        "No se pudo iniciar sesión: " +
        (error.message || "Error desconocido.");
}


// =========================================
// ACTUALIZAR INTERFAZ DE CUENTA
// =========================================

function updateAccountInterface(user) {
    currentUser = user;

    if (user) {
        const displayName =
            user.displayName ||
            user.email ||
            user.phoneNumber ||
            "Usuario";

        accountAvatar.textContent =
            displayName.trim().charAt(0).toUpperCase();

        accountSubtitle.textContent =
            user.email ||
            user.phoneNumber ||
            "Sesión iniciada";

        accountEmail.textContent =
            user.email ||
            user.phoneNumber ||
            "Cuenta de Taren AI";

        signedOutOptions.hidden = true;
        signedInOptions.hidden = false;

        closeLogin();

    } else {
        accountAvatar.textContent = "T";
        accountSubtitle.textContent = "Iniciar sesión";
        accountEmail.textContent = "";

        signedOutOptions.hidden = false;
        signedInOptions.hidden = true;
    }

    window.dispatchEvent(
        new CustomEvent("taren-auth-changed", {
            detail: {
                user: user
            }
        })
    );
}


// =========================================
// DETECTAR SESIÓN
// =========================================

onAuthStateChanged(auth, user => {
    updateAccountInterface(user);
});


// =========================================
// API PÚBLICA DE TAREN AUTH
// =========================================

window.tarenAuth = {
    getUser() {
        return auth.currentUser;
    },

    async getToken() {
        const user = auth.currentUser;

        if (!user) {
            return null;
        }

        return await user.getIdToken();
    },

    async signOut() {
        return await signOut(auth);
    },

    openLogin,
    closeLogin
};

console.log("Taren AI Firebase Auth 2.4 inicializado.");
