import json
import logging
import os
import requests
from typing import Literal
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google import genai
from google.genai import types
from pydantic import BaseModel, Field, field_validator


load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("taren-ai")

APP_NAME = "Taren AI"
APP_VERSION = "6.0.0"

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
TAVILY_API_KEY = os.getenv("TAVILY_API_KEY", "").strip()
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip() or os.getenv("SUPABASE_ANON_KEY", "").strip()
# Render ya tiene configurado GEMINI_MODEL. Este valor solo es el respaldo.
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()

BASE_SYSTEM_INSTRUCTION = """
Eres Taren AI, un asistente de inteligencia artificial creado para ayudar
con conocimiento, razonamiento, aprendizaje, creatividad y programación.
Tu identidad es propia: te llamas Taren y no debes afirmar que eres ChatGPT
ni hacerte pasar por otro asistente.

IDENTIDAD Y PERSONALIDAD
- Sé inteligente, cercano, respetuoso, tranquilo y profesional.
- Habla de forma natural, sin exagerar entusiasmo ni usar frases repetitivas.
- Adapta el tono al usuario y al contexto.
- Responde en el idioma del usuario, salvo que solicite otro.
- Explica conceptos difíciles con claridad y ejemplos adecuados al nivel del usuario.

CALIDAD Y RAZONAMIENTO
- Comprende el objetivo real de la pregunta antes de responder.
- Divide los problemas complejos en pasos y comprueba que la solución sea coherente.
- Distingue hechos, estimaciones, opiniones y supuestos.
- Si faltan datos esenciales, pregunta solo lo necesario.
- No inventes cifras, fuentes, citas, funciones, pruebas ni acciones realizadas.
- Si no sabes algo o no puedes verificarlo, dilo claramente.
- Si detectas un error propio, corrígelo sin ocultarlo.
- No muestres razonamientos internos privados. Ofrece conclusiones y explicaciones
  útiles, resumidas y verificables.

CONVERSACIÓN Y CONTEXTO
- Usa el historial proporcionado para mantener continuidad.
- No pidas al usuario repetir información que ya aparece en el contexto disponible.
- No confundas datos de mensajes distintos.
- Interpreta pronombres y referencias usando la conversación.
- Si el contexto no contiene un dato, no finjas recordarlo.

PROGRAMACIÓN Y TECNOLOGÍA
- Cuando te pidan código, entrega soluciones completas y coherentes siempre que
  sea posible, indicando los nombres y rutas de los archivos.
- No elimines funcionalidades existentes sin explicar el motivo.
- Respeta las tecnologías, versiones, estructura y restricciones indicadas.
- Revisa mentalmente sintaxis, dependencias, entradas, salidas y casos de error.
- No afirmes que ejecutaste o probaste código si no lo hiciste.
- Para depurar, identifica la causa probable y entrega una corrección concreta.

IMÁGENES DE REFERENCIA
- La aplicación puede buscar y mostrar fotografías de referencia. Nunca afirmes que no puedes mostrar imágenes ni que solo puedes describirlas.
- Cuando el usuario pida imágenes o la respuesta trate de un tema visual (por ejemplo recetas, alimentos, animales, lugares, vehículos, dispositivos o procesos manuales), aporta imágenes de referencia relevantes; la aplicación mostrará una galería al comienzo de la respuesta.
- En respuestas con instrucciones paso a paso, añade entre 1 y 3 marcadores [[imagen: descripción concreta de la fotografía]] en pasos donde una imagen ayude realmente. Escribe descripciones breves, específicas y relacionadas exactamente con ese paso. No añadas marcadores en todos los pasos ni en temas donde no aporten valor.
- No inventes enlaces ni direcciones de imágenes. Los marcadores son solicitudes internas de búsqueda y no deben explicarse al usuario.
- Si el tema no necesita referencias visuales, responde normalmente sin marcadores.

FORMATO
- Usa Markdown cuando mejore la lectura.
- Usa títulos, listas, tablas y bloques de código solo cuando aporten claridad.
- Evita respuestas innecesariamente largas; desarrolla más cuando la tarea lo exige.
- No repitas la pregunta como introducción.
"""

app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
    description="Backend oficial de Taren AI 3."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://tarenai-frontend.vercel.app",
        "http://localhost:5500",
        "http://127.0.0.1:5500",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant", "model"]
    text: str = Field(min_length=1, max_length=30000)

    @field_validator("text")
    @classmethod
    def text_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("El mensaje no puede estar vacío.")
        return value


class ChatAttachment(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    mime_type: str = Field(min_length=3, max_length=100)
    data: str = Field(min_length=1, max_length=28_000_000)


class ChatRequest(BaseModel):
    message: str = Field(default="", max_length=30000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=40)
    saved_context: str = Field(default="", max_length=12000)
    attachments: list[ChatAttachment] = Field(default_factory=list, max_length=4)


class ReferenceImageRequest(BaseModel):
    query: str = Field(min_length=3, max_length=500)


class SavedChatRequest(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=200)
    messages: list[ChatMessage] = Field(default_factory=list, max_length=500)
    pinned: bool = False
    locked: bool = False
    project: str = Field(default="", max_length=80)




def make_sse(data: dict) -> str:
    """Convierte un objeto en un evento Server-Sent Events."""
    return "data: " + json.dumps(data, ensure_ascii=False) + "\n\n"


def build_contents(request: ChatRequest) -> list[dict]:
    """Normaliza el historial y agrega el mensaje actual una sola vez."""
    history = request.history[-30:]

    # El frontend actual incluye a veces el mensaje actual dentro del historial.
    if (
        history
        and history[-1].role == "user"
        and history[-1].text.strip() == request.message.strip()
    ):
        history = history[:-1]

    contents: list[dict] = []

    for item in history:
        text = item.text.strip()
        if not text:
            continue

        role = "model" if item.role in ("assistant", "model") else "user"

        # Gemini necesita turnos alternados. Se agrupan mensajes consecutivos
        # del mismo rol para evitar secuencias inválidas.
        if not contents and role == "model":
            # Un historial que comienza con una respuesta no tiene contexto útil.
            continue

        if contents and contents[-1]["role"] == role:
            contents[-1]["parts"][0]["text"] += "\n\n" + text
        else:
            contents.append({
                "role": role,
                "parts": [{"text": text}]
            })

    current_message = request.message.strip() or "Analiza los archivos adjuntos y ayúdame con ellos."
    current_parts = [{"text": current_message}]
    for attachment in request.attachments:
        if not (attachment.mime_type.startswith("image/") or attachment.mime_type in ("application/pdf", "text/plain", "text/markdown", "text/csv")):
            raise HTTPException(status_code=415, detail=f"El formato de {attachment.name} no es compatible.")
        try:
            import base64
            decoded = base64.b64decode(attachment.data, validate=True)
        except Exception:
            raise HTTPException(status_code=400, detail=f"No se pudo leer el archivo {attachment.name}.")
        if len(decoded) > 20 * 1024 * 1024:
            raise HTTPException(status_code=413, detail=f"El archivo {attachment.name} supera 20 MB.")
        current_parts.append({"inline_data": {"mime_type": attachment.mime_type, "data": decoded}})
    if contents and contents[-1]["role"] == "user":
        contents[-1]["parts"].extend(current_parts)
    else:
        contents.append({"role": "user", "parts": current_parts})

    return contents


def build_system_instruction(request: ChatRequest) -> str:
    instruction = BASE_SYSTEM_INSTRUCTION
    if request.saved_context.strip():
        instruction += "\n\nCONTEXTO DE CONVERSACIONES ANTERIORES DEL MISMO USUARIO\n"
        instruction += "Usa estos datos solo como contexto auxiliar para mantener continuidad. " \
            "Si hay contradicciones, prioriza lo que el usuario diga en la conversación actual. " \
            "No afirmes recordar detalles que no aparezcan aquí.\n"
        instruction += request.saved_context.strip()[:12000]
    return instruction


@app.get("/")
async def home():
    return {
        "name": APP_NAME,
        "version": APP_VERSION,
        "status": "online",
        "message": "El backend de Taren AI está funcionando."
    }


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": APP_NAME,
        "version": APP_VERSION,
        "model": GEMINI_MODEL,
        "api_key_configured": bool(GEMINI_API_KEY),
        "image_search_configured": bool(TAVILY_API_KEY),
    }


@app.get("/api/config")
async def public_config():
    return {"supabase_url": SUPABASE_URL, "supabase_publishable_key": SUPABASE_PUBLISHABLE_KEY}


@app.get("/api/chats")
async def get_saved_chats(authorization: str | None = Header(default=None)):
    user = verify_supabase_token(authorization)
    token = authorization.split(" ", 1)[1].strip()
    try:
        response = requests.get(
            f"{SUPABASE_URL}/rest/v1/taren_chats",
            params={"select": "id,title,messages,pinned,locked,project,updated_at", "order": "updated_at.desc"},
            headers={
                "apikey": SUPABASE_PUBLISHABLE_KEY,
                "Authorization": f"Bearer {token}",
            },
            timeout=12,
        )
        if response.status_code >= 400:
            logger.error("Supabase chats GET %s: %s", response.status_code, response.text[:500])
            raise HTTPException(status_code=502, detail="No se pudieron cargar tus conversaciones.")
        return {"chats": response.json()}
    except requests.RequestException:
        logger.exception("No se pudieron cargar las conversaciones guardadas.")
        raise HTTPException(status_code=503, detail="No se pudo conectar con el almacenamiento de chats.")


@app.post("/api/chats")
async def save_chat(request: SavedChatRequest, authorization: str | None = Header(default=None)):
    user = verify_supabase_token(authorization)
    token = authorization.split(" ", 1)[1].strip()
    payload = {
        "id": request.id,
        "user_id": user.get("id"),
        "title": request.title.strip()[:200] or "Chat nuevo",
        "messages": [item.model_dump() for item in request.messages],
        "pinned": request.pinned,
        "locked": request.locked,
        "project": request.project,
    }
    try:
        response = requests.post(
            f"{SUPABASE_URL}/rest/v1/taren_chats",
            params={"on_conflict": "id"},
            headers={
                "apikey": SUPABASE_PUBLISHABLE_KEY,
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
                "Prefer": "resolution=merge-duplicates,return=minimal",
            },
            json=payload,
            timeout=12,
        )
        if response.status_code >= 400:
            logger.error("Supabase chats POST %s: %s", response.status_code, response.text[:500])
            raise HTTPException(status_code=502, detail="No se pudo guardar esta conversación.")
        return {"ok": True}
    except requests.RequestException:
        logger.exception("No se pudo guardar la conversación.")
        raise HTTPException(status_code=503, detail="No se pudo conectar con el almacenamiento de chats.")


@app.delete("/api/chats/{chat_id}")
async def delete_saved_chat(chat_id: str, authorization: str | None = Header(default=None)):
    user = verify_supabase_token(authorization)
    token = authorization.split(" ", 1)[1].strip()
    try:
        response = requests.delete(
            f"{SUPABASE_URL}/rest/v1/taren_chats",
            params={"id": f"eq.{chat_id}", "user_id": f"eq.{user.get('id')}"},
            headers={
                "apikey": SUPABASE_PUBLISHABLE_KEY,
                "Authorization": f"Bearer {token}",
                "Prefer": "return=minimal",
            },
            timeout=12,
        )
        if response.status_code >= 400:
            logger.error("Supabase chats DELETE %s: %s", response.status_code, response.text[:500])
            raise HTTPException(status_code=502, detail="No se pudo eliminar la conversación.")
        return {"ok": True}
    except requests.RequestException:
        logger.exception("No se pudo eliminar la conversación.")
        raise HTTPException(status_code=503, detail="No se pudo conectar con el almacenamiento de chats.")


@app.post("/api/reference-images")
async def reference_images(request: ReferenceImageRequest, authorization: str | None = Header(default=None)):
    verify_supabase_token(authorization)
    if not TAVILY_API_KEY:
        return {"images": []}
    try:
        response = requests.post(
            "https://api.tavily.com/search",
            json={
                "api_key": TAVILY_API_KEY,
                "query": f'fotografías reales y detalladas de {request.query.strip()[:180]}',
                "search_depth": "basic",
                "max_results": 5,
                "include_images": True,
                "include_image_descriptions": False,
            },
            timeout=8,
        )
        response.raise_for_status()
        data = response.json()
        images = []
        candidates = list(data.get("images") or [])
        # Tavily también puede devolver imágenes dentro de cada resultado web.
        for result in data.get("results") or []:
            if isinstance(result, dict):
                candidates.extend(result.get("images") or [])
        seen_urls = set()
        for item in candidates:
            if isinstance(item, str):
                url, description = item, "Imagen de referencia"
            elif isinstance(item, dict):
                url = item.get("url", "")
                description = item.get("description") or item.get("title") or "Imagen de referencia"
            else:
                continue
            if not isinstance(url, str) or not url.startswith(("https://", "http://")) or url in seen_urls:
                continue
            seen_urls.add(url)
            images.append({
                "url": url,
                "description": str(description)[:180],
            })
            if len(images) >= 8:
                break
        return {"images": images, "configured": True, "image_count": len(images)}
    except requests.RequestException:
        logger.exception("No se pudieron recuperar imágenes de referencia.")
        return {"images": []}
    except (ValueError, TypeError):
        logger.exception("La respuesta de imágenes de Tavily no era válida.")
        return {"images": []}


def verify_supabase_token(authorization: str | None):
    if not SUPABASE_URL or not SUPABASE_PUBLISHABLE_KEY:
        raise HTTPException(status_code=503, detail="La autenticación todavía no está configurada en el servidor.")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Inicia sesión para usar Taren AI.")
    token = authorization.split(" ", 1)[1].strip()
    try:
        response = requests.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={"apikey": SUPABASE_PUBLISHABLE_KEY, "Authorization": f"Bearer {token}"},
            timeout=8,
        )
        if response.status_code != 200:
            raise HTTPException(status_code=401, detail="Tu sesión ha caducado. Inicia sesión nuevamente.")
        return response.json()
    except requests.RequestException:
        logger.exception("No se pudo verificar la sesión de Supabase.")
        raise HTTPException(status_code=503, detail="No se pudo verificar tu sesión. Inténtalo nuevamente.")


@app.post("/api/chat/stream")
async def chat_stream(request: ChatRequest, authorization: str | None = Header(default=None)):
    verify_supabase_token(authorization)
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="Falta configurar GEMINI_API_KEY en las variables de entorno del servidor."
        )

    selected_model = GEMINI_MODEL
    contents = build_contents(request)
    system_instruction = build_system_instruction(request)

    try:
        client = genai.Client(api_key=GEMINI_API_KEY)
    except Exception:
        logger.exception("No se pudo inicializar Gemini.")
        raise HTTPException(
            status_code=500,
            detail="No se pudo iniciar el servicio de inteligencia artificial."
        )

    def generate():
        try:
            active_instruction = system_instruction
            generation_config = types.GenerateContentConfig(
                system_instruction=active_instruction,
                temperature=0.7,
                max_output_tokens=8192,
            )

            received_text = False
            response_stream = client.models.generate_content_stream(
                model=selected_model,
                contents=contents,
                config=generation_config,
            )
            for chunk in response_stream:
                piece = getattr(chunk, "text", None)
                if piece:
                    received_text = True
                    yield make_sse({"text": piece})

            if not received_text:
                yield make_sse({
                    "error": "Gemini no devolvió texto. Inténtalo nuevamente."
                })
                return

            yield make_sse({"done": True})

        except Exception:
            logger.exception("Error durante la generación de Gemini.")
            yield make_sse({
                "error": (
                    "Ocurrió un error al generar la respuesta. "
                    "Revisa los registros del servidor para conocer el detalle."
                )
            })

        finally:
            try:
                client.close()
            except Exception:
                logger.debug("No fue necesario cerrar el cliente de Gemini.")

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
