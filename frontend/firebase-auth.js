
/* =====================================================
   TAREN AI - FIREBASE AUTHENTICATION
   GOOGLE + TELEFONO + CAMBIAR CUENTA + CERRAR SESION
===================================================== */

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

/* =====================================================
   FIREBASE CONFIGURATION
===================================================== */

const firebaseConfig = {
    apiKey: "TU_FIREBASE_API_KEY",
    authDomain: "tarenai-oficial.firebaseapp.com",
    projectId: "tarenai-oficial",
    storageBucket: "tarenai-oficial.firebasestorage.app",
    messagingSenderId: "380492886921",
    appId: "1:380492886921:web:f6b3c115bb4534dedca758",
    measurementId: "G-JQCB1MXSJV"
};

const app = getApps().length
    ? getApps()[0]
    : initializeApp(firebaseConfig);

const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
    prompt: "select_account"
});

/* =====================================================
   API PUBLICA PARA TAREN AI
===================================================== */

window.tarenAuth = {
    auth,

    getUser() {
        return auth.currentUser;
    },

    async getToken() {
        if (!auth.currentUser) return null;

        return await auth.currentUser.getIdToken();
    },

    async signOut() {
        return await signOut(auth);
    }
};

/* =====================================================
   ESTILOS
===================================================== */

const styles = document.createElement("style");

styles.textContent = `
#taren-auth-overlay {
    position: fixed;
    inset: 0;
    z-index: 999999;
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 20px;
    background:
        radial-gradient(circle at top, #18213b 0%, #090b12 55%);
    font-family: Inter, "Segoe UI", Arial, sans-serif;
}

#taren-auth-box {
    width: 100%;
    max-width: 420px;
    padding: 34px;
    box-sizing: border-box;
    color: #fff;
    background: rgba(20, 25, 38, .97);
    border: 1px solid #30394c;
    border-radius: 22px;
    box-shadow: 0 25px 90px #0009;
}

#taren-auth-logo {
    text-align: center;
    font-size: 37px;
    font-weight: 800;
    letter-spacing: -2px;
    margin-bottom: 8px;
    background: linear-gradient(100deg, #8daaff, #c6a5ff);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
}

#taren-auth-box h2 {
    text-align: center;
    font-size: 20px;
    margin: 0 0 8px;
}

#taren-auth-subtitle {
    color: #929caf;
    text-align: center;
    font-size: 13px;
    margin-bottom: 26px;
}

.taren-auth-button {
    width: 100%;
    min-height: 46px;
    margin-top: 12px;
    padding: 12px 16px;
    border-radius: 11px;
    border: 1px solid #343e52;
    background: #20283a;
    color: white;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: .2s;
}

.taren-auth-button:hover {
    background: #303c56;
    transform: translateY(-1px);
}

.taren-auth-button:disabled {
    opacity: .55;
    cursor: not-allowed;
    transform: none;
}

.taren-auth-google {
    background: #f4f5f8;
    color: #202124;
    border: none;
}

.taren-auth-google:hover {
    background: #dedfe4;
}

#taren-auth-divider {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 21px 0;
    color: #69758a;
    font-size: 12px;
}

#taren-auth-divider::before,
#taren-auth-divider::after {
    content: "";
    height: 1px;
    flex: 1;
    background: #30394a;
}

#taren-auth-box input {
    width: 100%;
    min-height: 45px;
    box-sizing: border-box;
    margin-top: 12px;
    padding: 12px 14px;
    border: 1px solid #354056;
    border-radius: 10px;
    outline: none;
    background: #0d121d;
    color: white;
    font-size: 14px;
}

#taren-auth-box input:focus {
    border-color: #829eff;
}

#taren-auth-phone-section {
    display: none;
}

#taren-auth-phone-section.visible {
    display: block;
}

#taren-auth-captcha {
    display: flex;
    justify-content: center;
    margin-top: 14px;
    overflow: hidden;
}

#taren-auth-status {
    min-height: 20px;
    margin-top: 18px;
    text-align: center;
    font-size: 12px;
    color: #aab6ca;
    overflow-wrap: anywhere;
}

#taren-auth-user {
    position: fixed;
    top: 12px;
    right: 14px;
    z-index: 99998;
    display: flex;
    align-items: center;
    gap: 9px;
    max-width: calc(100% - 28px);
    padding: 8px 11px;
    border: 1px solid #343e52;
    border-radius: 12px;
    background: #171d2a;
    color: white;
    font-family: Inter, Arial, sans-serif;
    font-size: 12px;
    box-shadow: 0 5px 25px #0005;
}

#taren-auth-user img {
    width: 29px;
    height: 29px;
    border-radius: 50%;
    object-fit: cover;
}

#taren-auth-user span {
    max-width: 135px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

#taren-auth-user button {
    padding: 8px 10px;
    border: none;
    border-radius: 8px;
    background: #34415c;
    color: white;
    font-size: 11px;
    cursor: pointer;
}

#taren-auth-user button:hover {
    background: #465879;
}

#taren-auth-footer {
    margin-top: 20px;
    color: #647086;
    font-size: 11px;
    text-align: center;
    line-height: 1.5;
}

@media(max-width:480px) {
    #taren-auth-box {
        padding: 24px;
    }

    #taren-auth-user {
        top: 8px;
        right: 8px;
    }
}
`;

document.head.appendChild(styles);

/* =====================================================
   CREAR INTERFAZ
===================================================== */

const overlay = document.createElement("div");

overlay.id = "taren-auth-overlay";

overlay.innerHTML = `
    <div id="taren-auth-box">

        <div id="taren-auth-logo">✦ Taren AI</div>

        <h2>Bienvenido a Taren AI</h2>

        <div id="taren-auth-subtitle">
            Inicia sesión para continuar
        </div>

        <button
            class="taren-auth-button taren-auth-google"
            id="taren-google">
            Continuar con Google
        </button>

        <div id="taren-auth-divider">O CONTINÚA CON TELÉFONO</div>

        <button
            class="taren-auth-button"
            id="taren-show-phone">
            Continuar con número de teléfono
        </button>

        <div id="taren-auth-phone-section">

            <input
                id="taren-phone"
                type="tel"
                placeholder="+56 9 1234 5678"
                autocomplete="tel">

            <div id="taren-auth-captcha"></div>

            <button
                class="taren-auth-button"
                id="taren-send-code">
                Enviar código SMS
            </button>

            <input
                id="taren-sms-code"
                type="text"
                placeholder="Código de verificación"
                autocomplete="one-time-code"
                style="display:none">

            <button
                class="taren-auth-button"
                id="taren-verify-code"
                style="display:none">
                Verificar código
            </button>

        </div>

        <div id="taren-auth-status"></div>

        <div id="taren-auth-footer">
            Tu cuenta de Taren AI te permite acceder a tu sesión.
        </div>

    </div>
`;

document.body.appendChild(overlay);

/* =====================================================
   ELEMENTOS
===================================================== */

const status = document.getElementById("taren-auth-status");

const phoneSection = document.getElementById(
    "taren-auth-phone-section"
);

const phoneInput = document.getElementById("taren-phone");

const codeInput = document.getElementById("taren-sms-code");

const sendCodeButton = document.getElementById("taren-send-code");

const verifyCodeButton = document.getElementById("taren-verify-code");

let confirmationResult = null;
let recaptchaVerifier = null;
let recaptchaRendered = false;

function showStatus(message) {
    status.textContent = message;
}

function setLoading(button, loading, originalText) {
    button.disabled = loading;
    button.textContent = loading ? "Un momento..." : originalText;
}

/* =====================================================
   INICIAR SESIÓN CON GOOGLE
===================================================== */

document.getElementById("taren-google").addEventListener(
    "click",
    async () => {
        const button = document.getElementById("taren-google");

        try {
            setLoading(button, true, "Continuar con Google");
            showStatus("Conectando con Google...");

            await signInWithPopup(auth, googleProvider);

            showStatus("Sesión iniciada correctamente.");

        } catch (error) {
            console.error("[TAREN AUTH]", error);

            if (error.code === "auth/popup-closed-by-user") {
                showStatus("Cerraste la ventana de Google.");
            } else {
                showStatus("Error: " + (error.message || "No se pudo iniciar sesión."));
            }

        } finally {
            setLoading(button, false, "Continuar con Google");
        }
    }
);

/* =====================================================
   MOSTRAR INICIO DE SESIÓN POR TELÉFONO
===================================================== */

document.getElementById("taren-show-phone").addEventListener(
    "click",
    async () => {
        phoneSection.classList.toggle("visible");

        if (!phoneSection.classList.contains("visible")) {
            return;
        }

        if (recaptchaVerifier) return;

        try {
            showStatus("Cargando verificación...");

            recaptchaVerifier = new RecaptchaVerifier(
                auth,
                "taren-auth-captcha",
                {
                    size: "normal",
                    callback: () => {
                        showStatus("Verificación completada.");
                    },
                    "expired-callback": () => {
                        showStatus("La verificación expiró. Inténtalo otra vez.");
                    }
                }
            );

            await recaptchaVerifier.render();

            recaptchaRendered = true;
            showStatus("Introduce tu número de teléfono.");

        } catch (error) {
            console.error("[TAREN CAPTCHA]", error);
            showStatus("No se pudo cargar reCAPTCHA. Recarga la página.");

            if (recaptchaVerifier) {
                try {
                    await recaptchaVerifier.clear();
                } catch {}

                recaptchaVerifier = null;
                recaptchaRendered = false;
            }
        }
    }
);

/* =====================================================
   ENVIAR CÓDIGO SMS
===================================================== */

sendCodeButton.addEventListener("click", async () => {
    const phone = phoneInput.value.trim();

    if (!phone.startsWith("+") || phone.length < 8) {
        showStatus("Introduce el número con código de país. Ejemplo: +56...");
        return;
    }

    if (!recaptchaVerifier || !recaptchaRendered) {
        showStatus("Completa primero la verificación reCAPTCHA.");
        return;
    }

    try {
        setLoading(sendCodeButton, true, "Enviar código SMS");

        showStatus("Enviando código SMS...");

        confirmationResult = await signInWithPhoneNumber(
            auth,
            phone,
            recaptchaVerifier
        );

        codeInput.style.display = "block";
        verifyCodeButton.style.display = "block";

        showStatus("Código enviado. Revisa tus mensajes.");

    } catch (error) {
        console.error("[TAREN SMS]", error);

        showStatus(
            error.code === "auth/too-many-requests"
                ? "Demasiados intentos. Prueba más tarde."
                : "No se pudo enviar el SMS: " + (error.message || "Error desconocido")
        );

        if (recaptchaVerifier) {
            try {
                await recaptchaVerifier.clear();
            } catch {}

            recaptchaVerifier = null;
            recaptchaRendered = false;
        }

    } finally {
        setLoading(sendCodeButton, false, "Enviar código SMS");
    }
});

/* =====================================================
   VERIFICAR CÓDIGO
===================================================== */

verifyCodeButton.addEventListener("click", async () => {
    const code = codeInput.value.trim();

    if (!confirmationResult) {
        showStatus("Primero solicita un código SMS.");
        return;
    }

    if (!code) {
        showStatus("Introduce el código recibido.");
        return;
    }

    try {
        setLoading(verifyCodeButton, true, "Verificar código");

        showStatus("Verificando código...");

        await confirmationResult.confirm(code);

        showStatus("Número verificado correctamente.");

    } catch (error) {
        console.error("[TAREN VERIFY]", error);
        showStatus("Código incorrecto o expirado.");

    } finally {
        setLoading(verifyCodeButton, false, "Verificar código");
    }
});

/* =====================================================
   MENÚ DE USUARIO
===================================================== */

function createUserMenu(user) {
    let menu = document.getElementById("taren-auth-user");

    if (!menu) {
        menu = document.createElement("div");
        menu.id = "taren-auth-user";
        document.body.appendChild(menu);
    }

    menu.replaceChildren();

    if (user.photoURL) {
        const image = document.createElement("img");

        image.src = user.photoURL;
        image.alt = "Foto de perfil";

        menu.appendChild(image);
    }

    const name = document.createElement("span");

    name.textContent =
        user.displayName ||
        user.phoneNumber ||
        user.email ||
        "Usuario";

    menu.appendChild(name);

    const changeButton = document.createElement("button");

    changeButton.textContent = "Cambiar cuenta";

    changeButton.addEventListener("click", async () => {
        try {
            await signOut(auth);
            showStatus("Sesión cerrada.");
        } catch (error) {
            console.error(error);
        }
    });

    menu.appendChild(changeButton);
}

/* =====================================================
   CONTROL DE SESIÓN
===================================================== */

onAuthStateChanged(auth, (user) => {
    if (user) {
        overlay.style.display = "none";

        createUserMenu(user);

        window.dispatchEvent(
            new CustomEvent("taren-auth-changed", {
                detail: {
                    user,
                    uid: user.uid,
                    email: user.email,
                    displayName: user.displayName,
                    phoneNumber: user.phoneNumber
                }
            })
        );

        console.log("[TAREN] Usuario conectado:", user.uid);

    } else {
        overlay.style.display = "flex";

        const menu = document.getElementById("taren-auth-user");

        if (menu) {
            menu.remove();
        }

        confirmationResult = null;

        codeInput.value = "";
        codeInput.style.display = "none";
        verifyCodeButton.style.display = "none";

        window.dispatchEvent(
            new CustomEvent("taren-auth-changed", {
                detail: {
                    user: null,
                    uid: null
                }
            })
        );

        console.log("[TAREN] No hay ninguna sesión activa.");
    }
});

/* =====================================================
   FIN TAREN AI AUTHENTICATION
===================================================== */
