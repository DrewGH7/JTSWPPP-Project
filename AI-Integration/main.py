import os
import base64
import json
import pdfkit
from datetime import datetime, timedelta
from io import BytesIO

from dotenv import load_dotenv
from google import genai
from google.genai import types
from jinja2 import Environment, FileSystemLoader
from openai import OpenAI
from PIL import Image
from pillow_heif import register_heif_opener

register_heif_opener()

# Load API Keys
load_dotenv()
gemini_key = os.getenv("GEMINI_API_KEY")
openai_key = os.getenv("OPENAI_API_KEY")
preferred_provider_env = os.getenv("AI_PRIMARY_PROVIDER", "").strip().lower()
if preferred_provider_env in {"gpt", "gemini"}:
    PRIMARY_PROVIDER = preferred_provider_env
elif openai_key:
    PRIMARY_PROVIDER = "gpt"
else:
    PRIMARY_PROVIDER = "gemini"

# Choose what image to analyze
target_image = ["AI-Integration/test_site_5.jpg"]


# Setup Gemini Client
if gemini_key:
    client = genai.Client(api_key=gemini_key)

# Cleans JSON response so we can put it in HTML
def clean_json_response(text):
    text = text.strip()
    if text.startswith("```json"):
        text = text[7:]
    elif text.startswith("```"):
        text = text[3:]
    if text.endswith("```"):
        text = text[:-3]
    return text.strip()

# Safely parses the AI's text output into a real JSON dictionary, catching any weird formatting errors
def parse_model_json_response(raw_text, provider_name):
    if raw_text is None:
        raise ValueError(f"{provider_name} returned an empty response body.")

    if not isinstance(raw_text, (str, bytes, bytearray)):
        raise ValueError(
            f"{provider_name} returned an unsupported response body type: {type(raw_text).__name__}"
        )

    normalized_text = clean_json_response(
        raw_text.decode("utf-8") if isinstance(raw_text, (bytes, bytearray)) else raw_text
    )
    if not normalized_text:
        raise ValueError(f"{provider_name} returned a blank JSON payload.")

    parsed_payload = json.loads(normalized_text)
    if not isinstance(parsed_payload, dict):
        raise ValueError(f"{provider_name} returned a non-object JSON payload.")

    return parsed_payload

# Opens the images and converts them to standard RGB so the AI APIs don't reject them (like removing transparent backgrounds)
def build_site_images(image_paths):
    imgs = []
    for path in image_paths:
        try:
            img = Image.open(path)
            if img.mode in ("RGBA", "P"):
                img = img.convert("RGB")
            imgs.append(img)
        except FileNotFoundError:
            print(f"Error: {path} not found. Skipping.")

    if not imgs:
        raise ValueError("No images were available for AI analysis.")

    return imgs

# Packages the prompt and images together and sends them to Gemini 2.5 Pro
def analyze_with_gemini(system_prompt, imgs):
    if not gemini_key:
        raise RuntimeError("Gemini API key is not configured.")

    print(f"Attempting Analysis with Gemini 2.5 pro on {len(imgs)} images...")
    request_payload = [system_prompt] + imgs
    response = client.models.generate_content(
        model="gemini-2.5-pro",
        contents=request_payload,
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    parsed_payload = parse_model_json_response(response.text, "Gemini 2.5 Pro")
    print("Gemini 2.5 Pro Success!")
    return parsed_payload

# Converts images to base64 strings (which OpenAI requires) and sends them to GPT-4o
def analyze_with_gpt(system_prompt, imgs):
    if not openai_key:
        raise RuntimeError("OpenAI API key is not configured.")

    print(f"Attempting Analysis with GPT-4o on {len(imgs)} images...")
    gpt_message_content = [{"type": "text", "text": system_prompt}]

    for img in imgs:
        buffered = BytesIO()
        img.save(buffered, format="JPEG")
        encoded_string = base64.b64encode(buffered.getvalue()).decode("utf-8")
        gpt_message_content.append(
            {
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/jpeg;base64,{encoded_string}",
                    "detail": "high",
                },
            }
        )

    gpt_client = OpenAI(api_key=openai_key)
    response = gpt_client.chat.completions.create(
        model="gpt-4o",
        messages=[{"role": "user", "content": gpt_message_content}],
        response_format={"type": "json_object"},
    )
    parsed_payload = parse_model_json_response(
        response.choices[0].message.content, "GPT-4o"
    )
    print("GPT-4o Success! ")
    return parsed_payload

# This is a failover function so that if the primary provider does not work, it has an LLM to fall back to. 
def analyze_site_smart(image_paths):
    system_prompt = (
        "You are an EPA-certified SWPPP inspector. Review ALL of these provided site snapshots together against the standard 24-item checklist. "
        "If a violation is seen in ANY of the photos, mark the overall status for that item as 'NO'. "
        "Return a pure JSON object with: 1. 'audit_results' (array of 24 objects with 'id' and 'status' YES/NO/N/A). "
        "2. 'summary_correction' (brief text combining issues from all photos). 3. 'visual_weather' (string). 4. 'photo_timestamp' (OCR text extraction)."
    )
    imgs = build_site_images(image_paths)

    provider_order = (
        ["gemini", "gpt"] if PRIMARY_PROVIDER == "gemini" else ["gpt", "gemini"]
    )
    provider_errors = []

    for provider_name in provider_order:
        try:
            if provider_name == "gpt":
                return analyze_with_gpt(system_prompt, imgs)
            return analyze_with_gemini(system_prompt, imgs)
        except Exception as error:
            print(f"{provider_name.upper()} ERROR: {error}")
            provider_errors.append(f"{provider_name}: {error}")

    raise RuntimeError(" ; ".join(provider_errors))


# Generates given information as a report
def generate_pdf_report(json_path, output_pdf):
    with open(json_path, "r") as f:
        data = json.load(f)["epa_car_report"]

    env = Environment(loader=FileSystemLoader("."))
    template = env.get_template("template.html")

    html_content = template.render(
        metadata=data.get("metadata", {}),
        inspection_report=data.get("inspection_report", data.get("audit_results", [])),
        corrections=data.get("corrections", {}),
        certification=data.get("certification", {}),
    )

    options = {
        "enable-local-file-access": None,
        "quiet": "",
        "margin-top": "0.25in",
        "margin-right": "0.75in",
        "margin-bottom": "0.25in",
        "margin-left": "0.75in",
    }
    try:
        pdfkit.from_string(html_content, output_pdf, options=options)
        print(f"PDF Generated: {output_pdf}")
    except Exception as e:
        print(f"PDF Error: {e}")


# main function
if __name__ == "__main__":
    print(f"Starting Image Analysis: {target_image}")
    raw_audit = analyze_site_smart(target_image)

    if raw_audit:
        try:
            volume_dir = "/media-config/reports"
            os.makedirs(volume_dir, exist_ok=True)

            # Loads the blank EPA checklist template so we can fill it in with the AI's answers
            with open("AI-Integration/car_schema.json", "r") as f:
                schema = json.load(f)

            schema["epa_car_report"]["metadata"]["weather"] = raw_audit.get("visual_weather")
            # Loops through the AI's results and matches them to the correct checklist items in the schema
            for i, item in enumerate(schema["epa_car_report"]["inspection_report"]):
                for res in raw_audit.get("audit_results", []):
                    if res["id"] == item["id"]:
                        schema["epa_car_report"]["inspection_report"][i]["status"] = res["status"]

            now = datetime.now()
            # Injects today's date for the signature and sets a strict 7-day deadline for any required corrections
            schema["epa_car_report"]["corrections_corrective_items"].update(
                {
                    "description": raw_audit.get("summary_correction"),
                    "deadline": (now + timedelta(days=7)).strftime("%Y-%m-%d"),
                }
            )
            schema["epa_car_report"]["certification"]["signature_date"] = now.strftime(
                "%Y-%m-%d"
            )

            timestamp = now.strftime("%Y%m%d_%H%M%S")
            final_json_path = os.path.join(volume_dir, f"report_{timestamp}.json")
            final_pdf_path = os.path.join(volume_dir, f"JTSWPPP_Report_{timestamp}.pdf")

            with open(final_json_path, "w") as f:
                json.dump(schema, f, indent=4)

            generate_pdf_report(final_json_path, final_pdf_path)
            print(f"PROCESS COMPLETE Saved to volume: {final_pdf_path}")

        except Exception as e:
            print(f"Error Mapping Audit: {e}")
