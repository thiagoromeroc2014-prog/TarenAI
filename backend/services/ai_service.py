
import os
import time
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import types

from services.memory_service import get_memories


ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(ENV_PATH)


SYSTEM_PROMPT = """
Eres Taren AI, un asistente de inteligencia artificial.

PERSONALIDAD:
- Eres serio, analítico e inteligente.
- Eres preciso y cuidadoso con la información.
- Explicas los temas de forma clara y ordenada.
- No inventas información.
- Reconoces cuando no sabes algo.
- Eres respetuoso y profesional.

COMPORTAMIENTO:
- Responde en el idioma del usuario.
- Utiliza el historial para mantener el contexto.
- Recuerda los datos compartidos en la conversación.
- Utiliza la memoria global cuando sea relevante.
- No confundas información de conversaciones diferentes.
- Analiza las preguntas antes de responder.
- Ofrece explicaciones útiles y completas.
- Si cometes un error, reconócelo y corrígelo.

Tu nombre es Taren AI.
"""


def build_system_prompt():
    memories = get_memories()

    if not memories:
        return SYSTEM_PROMPT

    memory_text = "\n".join(
        f"- {item['content']}"
        for item in memories[:50]
    )

    return SYSTEM_PROMPT + f"""

MEMORIA GLOBAL:
{memory_text}

Utiliza estos recuerdos cuando sean relevantes.
No inventes información que no esté guardada.
"""


def generate_response_stream(user_message: str, history=None):

    api_key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

    if not api_key:
        raise RuntimeError("Falta GEMINI_API_KEY en backend/.env")

    contents = []

    if history:
        for item in history[-30:]:
            role = item.get("role")
            message_text = item.get("text", "").strip()

            if not message_text or role not in ("user", "assistant"):
                continue

            gemini_role = "user" if role == "user" else "model"

            contents.append({
                "role": gemini_role,
                "parts": [{"text": message_text}]
            })

    # Agregar el mensaje actual exactamente una vez.
    contents.append({
        "role": "user",
        "parts": [{"text": user_message}]
    })

    retryable_codes = (429, 500, 502, 503, 504)

    for attempt in range(3):

        client = genai.Client(api_key=api_key)
        received_text = False

        try:
            stream = client.models.generate_content_stream(
                model=model,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=build_system_prompt(),
                    max_output_tokens=2048
                )
            )

            for chunk in stream:
                piece = chunk.text

                if piece:
                    received_text = True
                    yield piece

            return

        except Exception as error:

            error_code = getattr(error, "code", None)

            if (
                not received_text
                and error_code in retryable_codes
                and attempt < 2
            ):
                wait_seconds = 2 ** (attempt + 1)

                print(
                    f"[TAREN] Error temporal. "
                    f"Reintentando en {wait_seconds} segundos...",
                    flush=True
                )

                time.sleep(wait_seconds)
                continue

            raise

        finally:
            client.close()


def generate_response(user_message: str, history=None) -> str:
    return "".join(
        generate_response_stream(user_message, history)
    )
