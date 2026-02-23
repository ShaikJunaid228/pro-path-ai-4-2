# backend/main.py
import os
import requests
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware

# Optional transformers pipeline for BERT intent classification
try:
    from transformers import pipeline
except Exception:
    pipeline = None

app = FastAPI(title="ChatNLP Intent + Gemini")

# Configure CORS (update origins in production)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],  # update for your front-end origin(s)
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---- Request / Response models
class IntentRequest(BaseModel):
    text: str

class IntentResponse(BaseModel):
    intent: str

class GenerateRequest(BaseModel):
    prompt: str

class GenerateResponse(BaseModel):
    text: str

# ----- Load BERT intent classifier if available
MODEL_PATH = os.getenv("BERT_INTENT_MODEL_PATH", "./bert-intent")  # set if you have a fine-tuned model
intent_classifier = None
if pipeline and os.path.isdir(MODEL_PATH):
    try:
        intent_classifier = pipeline("text-classification", model=MODEL_PATH, device=0 if os.getenv("CUDA") else -1)
        print("Loaded BERT intent model from", MODEL_PATH)
    except Exception as e:
        intent_classifier = None
        print("Failed to load BERT model:", e)
else:
    if pipeline is None:
        print("transformers not installed or available; skipping BERT loading.")
    else:
        print("No BERT model found at", MODEL_PATH, "; using rule-based fallback.")

# --------- /api/intent endpoint
@app.post("/api/intent", response_model=IntentResponse)
def get_intent(req: IntentRequest):
    text = (req.text or "").strip()
    if not text:
        return IntentResponse(intent="statement")

    # If intent classifier available, use it
    if intent_classifier:
        try:
            out = intent_classifier(text)[0]
            label = out.get("label") if isinstance(out, dict) else str(out)
            # normalize labels if needed (depends on how model trained)
            label = label.lower()
            return IntentResponse(intent=label)
        except Exception as e:
            print("BERT inference failed:", e)

    # Rule-based fallback
    lower = text.lower()
    if lower.endswith("?") or lower.split()[0] in ("who", "what", "when", "where", "why", "how"):
        return IntentResponse(intent="question")
    if any(w in lower for w in ("explain", "teach", "example", "demo", "show")):
        return IntentResponse(intent="request_explanation")
    if any(w in lower for w in ("help", "error", "issue", "problem", "fail")):
        return IntentResponse(intent="help_request")
    return IntentResponse(intent="statement")

# --------- /api/generate endpoint (Gemini REST)
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-1.5")  # change if you use another model/version

@app.post("/api/generate", response_model=GenerateResponse)
def generate_text(req: GenerateRequest):
    if not GEMINI_API_KEY:
        raise HTTPException(status_code=500, detail="Gemini API key not configured on server.")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
    headers = {"Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY}

    body = {
        "temperature": 0.2,
        "candidate_count": 1,
        "max_output_tokens": 512,
        "contents": [
            {
                "mime_type": "text/plain",
                "text": req.prompt
            }
        ],
    }

    try:
        resp = requests.post(url, headers=headers, json=body, timeout=30)
        if resp.status_code != 200:
            raise HTTPException(status_code=502, detail=f"Gemini API error: {resp.status_code} {resp.text}")

        data = resp.json()
        # Try extracting text robustly from common Gemini response shapes
        text_out = ""
        candidates = data.get("candidates") or data.get("output") or []
        if candidates and isinstance(candidates, list):
            first = candidates[0]
            # candidate may contain 'content' with 'parts'
            content = first.get("content") if isinstance(first, dict) else None
            if content:
                parts = content.get("parts") or []
                if isinstance(parts, list) and parts:
                    text_out = "".join(p.get("text", "") if isinstance(p, dict) else str(p) for p in parts)
            # sometimes content is a string
            if not text_out and isinstance(content, str):
                text_out = content
        if not text_out:
            # fallback: try other possible fields
            text_out = data.get("candidates", [{}])[0].get("content", {}).get("parts", [""])[0] if data.get("candidates") else ""
        if not text_out:
            # as last resort, dump the JSON (truncated)
            text_out = str(data)[:1500]

        return GenerateResponse(text=text_out)
    except requests.RequestException as e:
        raise HTTPException(status_code=502, detail=f"Error contacting Gemini: {str(e)}")