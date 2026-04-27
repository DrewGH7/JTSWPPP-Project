# JT-SWPPP AI Audit Engine: System Architecture Documentation

## 1. Summary
The JT-SWPPP AI Audit Engine is a dual component backend system designed to automate and standardize SWPPP inspections. Built on **FastAPI**, the system orchestrates a seamless pipeline: ingesting jobsite imagery, running computer vision analysis via LLMs (Gemini / GPT-4o), and compiling certified PDF reports stored securely in a persistent cloud volume after an intemediarry step from the front end (audit.tsx).

The architecture is divided into two primary modules:
1. **`main.py` The Engine:** Handles business logic, AI provider connections, image normalization, and PDF rendering.
2. **`api.py` The API Router:** Acts as the web server, handling HTTP requests, temporary file management, dynamic signature generation, and persistent volume storage.

## 2. Core Engine `main.py`

The core engine is responsible for doing the heavy lifting computations, interfacing with external AI APIs, and strictly enforcing data schemas.

### 2.1 Dual-AI Provider Failover System
To ensure high availability, the system integrates both **Google Gemini 2.5 Pro** and **OpenAI GPT-4o**.
* **Initialization:** The system dynamically selects a `PRIMARY_PROVIDER` based on the variable `AI_PRIMARY_PROVIDER`. If unconfigured, it defaults to Gemini if a key is present, falling back to GPT.
* **Execution:** The `analyze_site_smart()` function acts as the failover controller. It attempts the primary provider first. If an exception occurs (e.g., rate limit, network timeout, safety block), it gracefully catches the error and immediately attempts the secondary provider.

### 2.2. Image Normalization pipeline
The `build_site_images()` function ensures cross platform image compatibility before sending data to the AI:
* Utilizes `pillow_heif` to support Apple's `.HEIC` formats natively.
* Strips alpha channels and color palettes (converting `RGBA` and `P` modes to standard `RGB`) to prevent base64 encoding bloat or API rejection.

### 2.3. Strict JSON Enforcement
LLMs can be unpredictable in their output formatting. The engine utilizes a defensive parser (`parse_model_json_response`) to:
1.  Strip markdown code blocks (e.g., `json`).
2.  Verify the payload is a valid JSON dictionary.
3.  Ensure the AI adheres to the strict 24 item SWPPP compliance checklist schema.

### 2.4. PDF Artifact Compilation
The `generate_pdf_report()` function utilizes **Jinja2** and **pdfkit** to generate the final artifact.
* It dynamically injects the verified JSON data (metadata, audit results, and corrections) into a localized HTML template `template.html`.
* It enforces strict physical printing constraints (e.g., 0.25" margins) to ensure the generated PDF is immediately printable and legally compliant.

## 3. The API Router `api.py`

The API layer utilizes **FastAPI** to securely bridge the Next.js frontend with the Python engine, managing local state and persistent storage.

### 3.1. Persistent Volume Management
To ensure reports survive container restarts (short term server environments), the API mounts a persistent cloud volume.
* `os.makedirs("/media-config/reports", exist_ok=True)` safely ensures the directory exists upon server boot.
* `StaticFiles` mounts this directory to `/published-reports`, allowing the Next.js frontend to access finalized PDFs via secure, direct URL routing.

 ### 3.2 Endpoint: The Analysis Phase `/audit-image`
When an inspector uploads jobsite photos, this endpoint:
1.  **Buffers:** Temporarily saves the raw `UploadFile` byte streams to the local container disk.
2.  **Analyzes:** Passes the local file paths to `analyze_site_smart()`.
3.  **Cleans Up:** A `finally`/`except` block guarantees that temporary files are deleted from the disk to prevent storage leaks, even if the AI crashes.
4.  **Returns:** Sends the structured JSON audit back to the frontend for human intermediary review.

### 3.3. Endpoint: The Finalization Phase `/generate-report`
Once the inspector certifies the draft, this endpoint handles artifact creation:
1.  **Dynamic Signature Generation:** It dynamically generates a digital signature by drawing the `inspector_name` onto a white 400x100 Pillow canvas using the `CedarvilleCursive-Regular.ttf` font. This is converted to a base64 string and injected directly into the HTML context.
2.  **Naming:** It extracts the custom `report_name` from the frontend, replacing spaces with underscores and stripping illegal characters to ensure Linux filesystem compatibility.
3.  **JSON Backup:** It saves a raw `.json` backup of the entire report payload to the volume for future data portability.
4.  **PDF Generation:** It triggers the `generate_pdf_report()` function and returns the finalized artifact directly to the user's browser via a `FileResponse`.

## 4. Complete Data Flow

1. **Initiation:** Inspector uploads photos via the Next.js UI.
2. **Buffering:** `api.py` catches the files, saves them temporarily, and hands them to the engine.
3. **Evaluation:** `main.py` standardizes the images and queries the LLM (Gemini or GPT) as an EPA-certified inspector against the 24-point checklist.
4. **Review:** The frontend displays the AI's findings. The inspector makes necessary corrections and checks the legal certification box.
5. **Compilation:** The finalized data is POSTed back to `api.py`.
6. **Artifacting:** A cursive signature is generated, Jinja2 renders the HTML, and pdfkit builds the PDF.
7. **Storage:** Both the JSON state and PDF artifact are permanently locked into the `/media-config/reports` volume.
8. **Delivery:** The raw PDF bytes are served back to the frontend to trigger an automatic download.