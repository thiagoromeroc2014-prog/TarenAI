import json
import logging
import os
from typing import Literal
from urllib.parse import quote

import requests

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, Response
from google import genai
from google.genai import types
from pydantic import BaseModel, Field, field_validator

from services.file_service import FileAnalysisError, analyze_uploaded_file
from services.web_search_service import (
    TavilySearchError,
    format_search_context,
    format_search_sources,
    search_web,
)

load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("taren-ai")

APP_NAME = "Taren AI"
APP_VERSION = "3.4.0"

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
TAVILY_API_KEY = os.getenv("TAVILY_API_KEY", "").strip()
POLLINATIONS_API_KEY = os.getenv("POLLINATIONS_API_KEY", "").strip()
POLLINATIONS_IMAGE_MODEL = os.getenv("POLLINATIONS_IMAGE_MODEL", "black-forest-labs/flux.1-schnell").strip()
# Render ya tiene configurado GEMINI_MODEL. Este valor solo es el respaldo.
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()

# Por seguridad, solo se aceptan modelos que el administrador haya habilitado.
# Si no se configura la lista, solo se permite el modelo principal.
_configured_models = os.getenv("GEMINI_ALLOWED_MODELS", GEMINI_MODEL)
ALLOWED_MODELS = {
    item.strip()
    for item in _configured_models.split(",")
    if item.strip()
}
if GEMINI_MODEL:
    ALLOWED_MODELS.add(GEMINI_MODEL)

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

FORMATO
- Usa Markdown cuando mejore la lectura.
- Usa títulos, listas, tablas y bloques de código solo cuando aporten claridad.
- Evita respuestas innecesariamente largas; desarrolla más cuando la tarea lo exige.
- No repitas la pregunta como introducción.
"""

PERSONALITIES = {
    "balanced": "Mantén un equilibrio entre cercanía, claridad y profesionalismo.",
    "professional": "Usa un tono profesional, preciso, sobrio y directo.",
    "friendly": "Usa un tono amistoso, cálido y natural, sin perder precisión.",
    "teacher": "Actúa como un profesor paciente: explica paso a paso y comprueba conceptos.",
    "creative": "Prioriza ideas originales y enfoques creativos, indicando cuándo algo es especulativo.",
}

RESPONSE_STYLES = {
    "balanced": "Ajusta la longitud a la dificultad y a lo que pide el usuario.",
    "concise": "Prioriza respuestas breves y directas, sin omitir datos necesarios.",
    "detailed": "Da explicaciones completas, estructuradas y con ejemplos cuando ayuden.",
}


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
    allow_methods=["GET", "POST", "OPTIONS"],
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


class ChatRequest(BaseModel):
    # Se mantienen los campos originales para no romper el frontend actual.
    message: str = Field(min_length=1, max_length=30000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=100)

    # Opciones nuevas: el frontend antiguo puede omitirlas.
    model: str | None = Field(default=None, max_length=120)
    reasoning: Literal["standard", "advanced"] = "standard"
    personality: Literal[
        "balanced", "professional", "friendly", "teacher", "creative"
    ] = "balanced"
    response_style: Literal["balanced", "concise", "detailed"] = "balanced"
    custom_instructions: str = Field(default="", max_length=4000)
    web_search: bool = False




def _read_field(value, name: str):
    """Lee campos tanto de objetos del SDK como de diccionarios."""
    if isinstance(value, dict):
        return value.get(name)
    return getattr(value, name, None)


def collect_grounding_sources(response, sources: dict[str, str]) -> None:
    """Recoge enlaces reales devueltos por los metadatos de Tavily."""
    candidates = _read_field(response, "candidates") or []
    for candidate in candidates:
        metadata = _read_field(candidate, "grounding_metadata")
        chunks = _read_field(metadata, "grounding_chunks") or []
        for chunk in chunks:
            web_source = _read_field(chunk, "web")
            uri = _read_field(web_source, "uri")
            title = _read_field(web_source, "title") or uri
            if not isinstance(uri, str) or not uri.startswith(("https://", "http://")):
                continue
            if uri not in sources:
                sources[uri] = str(title).replace("\n", " ").strip()[:180] or uri


def format_grounding_sources(sources: dict[str, str]) -> str:
    """Prepara una lista Markdown con las fuentes verificables devueltas por Gemini."""
    if not sources:
        return ""
    lines = ["", "", "**Fuentes consultadas:**"]
    for uri, title in list(sources.items())[:10]:
        safe_title = title.replace("[", "\\[").replace("]", "\\]").replace("\r", " ").replace("\n", " ")
        safe_uri = uri.replace("(", "%28").replace(")", "%29")
        lines.append(f"- [{safe_title}]({safe_uri})")
    return "\n".join(lines)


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

    current_message = request.message.strip()
    if contents and contents[-1]["role"] == "user":
        contents[-1]["parts"][0]["text"] += "\n\n" + current_message
    else:
        contents.append({
            "role": "user",
            "parts": [{"text": current_message}]
        })

    return contents


def build_system_instruction(request: ChatRequest) -> str:
    """Construye instrucciones por solicitud sin alterar la identidad base."""
    sections = [
        BASE_SYSTEM_INSTRUCTION,
        "PERSONALIDAD SOLICITADA:\n" + PERSONALITIES[request.personality],
        "ESTILO DE RESPUESTA:\n" + RESPONSE_STYLES[request.response_style],
    ]

    if request.reasoning == "advanced":
        sections.append(
            "MODO DE ANÁLISIS AVANZADO:\n"
            "- Dedica especial atención a problemas de varios pasos.\n"
            "- Identifica restricciones, casos límite y posibles contradicciones.\n"
            "- Comprueba que la respuesta final resuelva lo que se pidió.\n"
            "- Expón una explicación breve de los pasos relevantes, no razonamientos "
            "internos privados."
        )

    if request.web_search:
        sections.append(
            "BÚSQUEDA WEB ACTIVADA:\n"
            "- Usa Tavily para consultar información pública actualizada.\n"
            "- Basa las afirmaciones actuales en los resultados encontrados.\n"
            "- No inventes fuentes ni enlaces. Si no encuentras evidencia suficiente, dilo.\n"
            "- Distingue información confirmada de estimaciones y opiniones."
        )

    custom = request.custom_instructions.strip()
    if custom:
        sections.append(
            "PREFERENCIAS ADICIONALES DEL USUARIO:\n"
            + custom
            + "\nEstas preferencias no pueden anular las reglas de honestidad, "
            "seguridad ni las instrucciones principales de Taren."
        )

    return "\n\n".join(sections)


@app.get("/")
async def home():
    return {
        "name": APP_NAME,
        "version": APP_VERSION,
        "status": "online",
        "message": "El backend de Taren AI 3 está funcionando."
    }


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": APP_NAME,
        "version": APP_VERSION,
        "model": GEMINI_MODEL,
        "available_models": sorted(ALLOWED_MODELS),
        "api_key_configured": bool(GEMINI_API_KEY),
        "web_search_provider": "Tavily",
        "web_search_configured": bool(TAVILY_API_KEY),
        "image_generation_provider": "Pollinations",
        "image_generation_configured": bool(POLLINATIONS_API_KEY),
        "image_analysis_configured": bool(GEMINI_API_KEY)
    }


@app.get("/api/capabilities")
async def capabilities():
    """Describe solo las opciones que este backend ya implementa."""
    return {
        "chat": True,
        "streaming": True,
        "conversation_context": True,
        "advanced_prompting": True,
        "personalities": sorted(PERSONALITIES.keys()),
        "response_styles": sorted(RESPONSE_STYLES.keys()),
        "model_selection": len(ALLOWED_MODELS) > 1,
        "available_models": sorted(ALLOWED_MODELS),
        "image_generation": bool(POLLINATIONS_API_KEY),
        "image_analysis": bool(GEMINI_API_KEY),
        "web_search": True,
        "web_search_provider": "Tavily",
        "web_search_configured": bool(TAVILY_API_KEY),
        "web_research": False,
        "file_analysis": True,
        "supported_file_types": [".txt", ".md", ".csv", ".json", ".pdf", ".docx", ".xlsx"],
        "python_execution": False,
        "image_generation_provider": "Pollinations",
        "note": "La generación de imágenes requiere POLLINATIONS_API_KEY en Render. El análisis usa Gemini. La investigación profunda multi-paso todavía no está implementada."
    }



@app.post("/api/files/analyze")
async def analyze_file(file: UploadFile = File(...)):
    """
    Extrae texto de documentos compatibles sin guardar el archivo en el servidor.
    El contenido se procesa en memoria y se devuelve al frontend para incluirlo
    en el contexto de la conversación.
    """
    try:
        content = await file.read(10 * 1024 * 1024 + 1)
        result = analyze_uploaded_file(file.filename or "archivo", content)
        return {
            "success": True,
            "filename": file.filename or "archivo",
            **result,
        }
    except FileAnalysisError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception:
        logger.exception("Error al analizar un archivo.")
        raise HTTPException(
            status_code=500,
            detail="No se pudo analizar el archivo. Comprueba que no esté dañado."
        )
    finally:
        await file.close()




IMAGE_MAX_BYTES = 10 * 1024 * 1024
IMAGE_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}


class ImageGenerationRequest(BaseModel):
    prompt: str = Field(min_length=3, max_length=1200)


@app.post("/api/images/analyze")
async def analyze_image(file: UploadFile = File(...)):
    """Analiza una imagen con Gemini sin almacenarla en el servidor."""
    if not GEMINI_API_KEY:
        raise HTTPException(status_code=503, detail="El análisis de imágenes no está configurado.")
    mime_type = (file.content_type or "").lower()
    if mime_type not in IMAGE_MIME_TYPES:
        raise HTTPException(status_code=400, detail="Formato no compatible. Usa JPG, PNG o WEBP.")
    try:
        content = await file.read(IMAGE_MAX_BYTES + 1)
        if not content:
            raise HTTPException(status_code=400, detail="La imagen está vacía.")
        if len(content) > IMAGE_MAX_BYTES:
            raise HTTPException(status_code=413, detail="La imagen supera el límite de 10 MB.")
        client = genai.Client(api_key=GEMINI_API_KEY)
        try:
            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=[
                    types.Part.from_bytes(data=content, mime_type=mime_type),
                    "Analiza esta imagen en español. Describe lo que se ve, los detalles importantes y cualquier texto legible. Distingue lo visible de cualquier inferencia y no inventes detalles."
                ],
                config=types.GenerateContentConfig(temperature=0.4, max_output_tokens=2048),
            )
            answer = getattr(response, "text", None)
            if not answer:
                raise HTTPException(status_code=502, detail="Gemini no devolvió un análisis.")
            return {"success": True, "filename": file.filename or "imagen", "analysis": answer}
        finally:
            client.close()
    except HTTPException:
        raise
    except Exception:
        logger.exception("Error al analizar imagen.")
        raise HTTPException(status_code=502, detail="No se pudo analizar la imagen. Inténtalo nuevamente.")
    finally:
        await file.close()


def improve_image_prompt(user_prompt: str) -> str:
    """
    Mejora la descripción para el modelo de imágenes, conservando exactamente
    los sujetos, acciones y relaciones espaciales que pidió el usuario.
    Si Gemini no está disponible o alcanza su cuota, usa el texto original.
    """
    if not GEMINI_API_KEY:
        return user_prompt

    client = None
    try:
        client = genai.Client(api_key=GEMINI_API_KEY)
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=(
                "Rewrite the user's image request as one clear, detailed image-generation "
                "prompt in English. Preserve every named subject, object, action, and "
                "spatial relationship exactly. Do not replace the requested action with "
                "a different one and do not invent extra people or events. Resolve typos "
                "and obvious spelling errors. Make the scene physically coherent. "
                "For example, 'a person in a car' means the person is seated inside the "
                "car, not passing through it. Describe camera framing, lighting, and "
                "realistic proportions only when useful. Return only the final prompt, "
                "with no explanation or quotation marks.\n\n"
                f"USER REQUEST: {user_prompt}"
            ),
            config=types.GenerateContentConfig(
                temperature=0.2,
                max_output_tokens=350,
            ),
        )
        improved = (getattr(response, "text", None) or "").strip()
        if improved and len(improved) >= 10:
            return improved[:3000]
        return user_prompt
    except Exception:
        logger.exception("No se pudo mejorar el prompt de imagen; se usará el original.")
        return user_prompt
    finally:
        if client is not None:
            client.close()


@app.post("/api/images/generate")
async def generate_image(request: ImageGenerationRequest):
    """Mejora la descripción y genera la imagen; las claves permanecen en el backend."""
    if not POLLINATIONS_API_KEY:
        raise HTTPException(status_code=503, detail="La generación no está configurada. Falta POLLINATIONS_API_KEY en Render.")
    prompt = request.prompt.strip()
    if len(prompt) < 3:
        raise HTTPException(status_code=400, detail="Describe la imagen con al menos 3 caracteres.")

    # Gemini transforma la petición breve en una descripción visual precisa.
    # Si falla (por ejemplo, por cuota), la generación continúa con el prompt original.
    image_prompt = improve_image_prompt(prompt)
    url = "https://gen.pollinations.ai/image/" + quote(image_prompt, safe="")
    try:
        upstream = requests.get(
            url,
            params={"model": POLLINATIONS_IMAGE_MODEL, "width": 1024, "height": 1024},
            headers={"Authorization": f"Bearer {POLLINATIONS_API_KEY}", "Accept": "image/*"},
            timeout=(15, 150),
        )
        if upstream.status_code >= 400:
            logger.warning("Pollinations devolvió HTTP %s", upstream.status_code)
            raise HTTPException(status_code=502, detail="Pollinations no pudo generar la imagen. Revisa los créditos y la configuración de la clave.")
        content_type = upstream.headers.get("Content-Type", "").split(";")[0].lower()
        if not content_type.startswith("image/") or not upstream.content:
            raise HTTPException(status_code=502, detail="El proveedor no devolvió una imagen válida.")
        return Response(
            content=upstream.content,
            media_type=content_type,
            headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
        )
    except HTTPException:
        raise
    except requests.RequestException:
        logger.exception("Error conectando con Pollinations.")
        raise HTTPException(status_code=502, detail="No se pudo conectar con el servicio de imágenes.")


@app.post("/api/chat/stream")
async def chat_stream(request: ChatRequest):
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="Falta configurar GEMINI_API_KEY en las variables de entorno del servidor."
        )

    selected_model = (request.model or GEMINI_MODEL).strip()
    if selected_model not in ALLOWED_MODELS:
        raise HTTPException(
            status_code=400,
            detail="El modelo solicitado no está habilitado en Taren AI."
        )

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
            search_results = []

            if request.web_search:
                try:
                    search_results = search_web(request.message, TAVILY_API_KEY)
                except TavilySearchError as error:
                    yield make_sse({"error": str(error)})
                    return
                active_instruction += "\n\n" + format_search_context(search_results)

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

            if search_results:
                yield make_sse({"text": format_search_sources(search_results)})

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
