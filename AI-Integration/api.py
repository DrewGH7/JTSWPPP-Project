from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware 
from fastapi.responses import JSONResponse
import shutil
import os
from main import analyze_site_smart 
import json
from fastapi.responses import FileResponse
from main import generate_pdf_report 
from typing import List
from PIL import Image, ImageDraw, ImageFont
import base64
from io import BytesIO
from datetime import datetime
from fastapi.staticfiles import StaticFiles

volume_dir = "/media-config/reports"
os.makedirs(volume_dir, exist_ok=True)

app = FastAPI(title="JT-SWPPP AI Audit API")
app.mount("/published-reports", StaticFiles(directory="/media-config/reports"), name="reports")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"message": "SWPPP AI Engine is Online"}

@app.post("/audit-image")
async def audit_image(files: List[UploadFile] = File(...)):
    temp_paths = []
    try:
        # 1. Save all uploaded files temporarily
        for file in files:
            temp_path = f"temp_{file.filename}"
            with open(temp_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
            temp_paths.append(temp_path)
        
        # 2. Pass the ENTIRE LIST of photo paths to your AI function
        result = analyze_site_smart(temp_paths)
        if result is None:
            raise RuntimeError("AI analysis completed without a usable JSON payload.")

        if not isinstance(result, dict):
            raise RuntimeError("AI analysis returned an invalid payload type.")
        
        # 3. Clean up all the temporary files from the hard drive
        for path in temp_paths:
            os.remove(path)
            
        return {"status": "success", "analysis": result}
    
    except Exception as e:
        # Emergency cleanup just in case the AI crashes
        for path in temp_paths:
            if os.path.exists(path):
                os.remove(path)
        return JSONResponse(
            status_code=502,
            content={"status": "error", "detail": str(e)},
        )

# KEEP THESE EXACTLY WHERE THEY ARE
from fastapi.responses import FileResponse
from main import generate_pdf_report

@app.post("/generate-report")
async def create_pdf(data: dict):

    # 1. Grab the metadata FIRST so Python knows what it is
    metadata = data.setdefault("metadata", {})

    # 2. Extract the name from the incoming frontend data
    inspector_name = metadata.get("inspector", "Inspector")
    
    # 3. Create a SOLID WHITE canvas (PDF engines hate transparency)
    img = Image.new('RGB', (400, 100), color='white')
    draw = ImageDraw.Draw(img)
    
    try:
        # Use Python to draw the given inspector name in cursive. 
        # (Make sure CedarvilleCursive-Regular.ttf is in the exact same folder as api.py)
        font = ImageFont.truetype("CedarvilleCursive-Regular.ttf", 60)
    except IOError:
        print("Font file not found! Check your terminal for this error.")
        font = ImageFont.load_default()
        
    # 4. Draw it in dark blue
    draw.text((10, 10), inspector_name, font=font, fill="#000080") 
    
    # 5. Convert the drawing to a base64 JPEG string
    buffered = BytesIO()
    img.save(buffered, format="JPEG")
    
    # 6. Add the new picture to the payload going to the HTML template
    metadata["signature_image"] = "data:image/jpeg;base64," + base64.b64encode(buffered.getvalue()).decode("utf-8")
    
    # 7. Safely create the production volume folder
    volume_dir = "/media-config/reports"
    os.makedirs(volume_dir, exist_ok=True)

    # Extract custom report name from the frontend, fallback to timestamp if missing
    raw_name = metadata.get("report_name", f"JTSWPPP_Report_{datetime.now().strftime('%Y%m%d_%H%M%S')}")
    
    # Sanitize the name so the Linux file system doesn't freak out
    safe_name = "".join(c for c in raw_name if c.isalnum() or c in (' ', '-', '_')).replace(' ', '_')

    final_json_path = os.path.join(volume_dir, f"{safe_name}.json")
    final_pdf_path = os.path.join(volume_dir, f"{safe_name}.pdf")

    # Save the newly completed data directly to the volume
    with open(final_json_path, "w") as f:
        json.dump({"epa_car_report": data}, f, indent=4)
    
    # 8. Run your existing PDF builder logic to save the PDF to the volume
    generate_pdf_report(final_json_path, final_pdf_path)
    print(f"PROCESS COMPLETE 🥳 Saved to volume: {final_pdf_path}")
    
    # 9. Send the finished PDF back to the browser
    return FileResponse(final_pdf_path, media_type='application/pdf', filename=f"{safe_name}.pdf")
