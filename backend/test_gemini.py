
import os
from pathlib import Path
from dotenv import load_dotenv
from google import genai

# Cargar exactamente el .env del backend
env_path = Path(__file__).resolve().parent / ".env"
load_dotenv(env_path)

api_key = os.getenv("GEMINI_API_KEY")
model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")

if not api_key:
    print("ERROR: No encuentro GEMINI_API_KEY en backend/.env")
    raise SystemExit(1)

print("1. Clave encontrada (no se mostrará).")
print("2. Modelo:", model)
print("3. Conectando con Google Gemini...")

try:
    client = genai.Client(api_key=api_key)

    response = client.models.generate_content(
        model=model,
        contents="Responde solamente: Taren está conectado."
    )

    print("\nCONEXIÓN EXITOSA:")
    print(response.text)

except Exception as error:
    print("\nERROR REAL DE GEMINI:")
    print(type(error).__name__)
    print(str(error))
