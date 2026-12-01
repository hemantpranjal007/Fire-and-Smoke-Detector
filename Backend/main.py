import shutil
import uuid
import traceback
import subprocess
from pathlib import Path

import torch
from fastapi import FastAPI, UploadFile, File
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from ultralytics import YOLO


# =========================
# PATHS
# =========================

BASE_DIR = Path(__file__).resolve().parent.parent

UPLOAD_DIR = BASE_DIR / "Backend" / "uploads"
OUTPUT_DIR = BASE_DIR / "Backend" / "outputs"

MODEL_PATH = BASE_DIR / "Backend" / "model" / "best.pt"

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


# =========================
# APP
# =========================

app = FastAPI(
    title="SmokeFire Detection API",
    description="AI-powered fire and smoke detection",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =========================
# LOAD YOLO MODEL
# =========================

device = 0 if torch.cuda.is_available() else "cpu"

print("Loading YOLO model...")
print("Model:", MODEL_PATH)
print("Device:", device)

model = YOLO(str(MODEL_PATH))

# Correct class display mapping
model.model.names = {
    0: "smoke",
    1: "fire"
}

print("Model loaded successfully!")
print("Classes:", model.model.names)


# =========================
# SERVE OUTPUT VIDEOS
# =========================

app.mount(
    "/outputs",
    StaticFiles(directory=str(OUTPUT_DIR)),
    name="outputs"
)


# =========================
# HOME
# =========================

@app.get("/")
def home():
    return {
        "message": "SmokeFire Backend is running",
        "status": "online",
        "device": str(device),
        "classes": model.model.names
    }


# =========================
# VIDEO PREDICTION
# =========================

@app.post("/predict")
def predict(file: UploadFile = File(...)):
  try:
    return _predict(file)
  except Exception as e:
    traceback.print_exc()
    return JSONResponse(status_code=200, content={"status":"error","message":f"{type(e).__name__}: {e}"})


def _predict(file):

    # -------------------------
    # 1. Save uploaded video
    # -------------------------

    safe_filename = Path(file.filename).name

    unique_name = f"{uuid.uuid4().hex}_{safe_filename}"

    input_path = UPLOAD_DIR / unique_name

    with open(input_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    print("Uploaded:", input_path)


    # -------------------------
    # 2. Create output folder
    # -------------------------

    run_name = f"web_{uuid.uuid4().hex[:8]}"

    output_dir = OUTPUT_DIR / run_name

    output_dir.mkdir(parents=True, exist_ok=True)


    # -------------------------
    # 3. Run YOLO detection
    # -------------------------

    print("Starting YOLO detection...")

    results = model.predict(
        source=str(input_path),
        save=True,
        project=str(OUTPUT_DIR),
        name=run_name,
        exist_ok=True,
        conf=0.25,
        imgsz=640,
        vid_stride=2,
        device=device,
        verbose=False
    )


    # -------------------------
    # 4. Calculate confidence
    # -------------------------

    class_confidences = {}

    for result in results:

        if result.boxes is None:
            continue

        for box in result.boxes:

            class_id = int(box.cls[0])
            confidence = float(box.conf[0])

            class_name = model.model.names[class_id]

            if class_name not in class_confidences:
                class_confidences[class_name] = []

            class_confidences[class_name].append(confidence)


    # -------------------------
    # 5. Calculate average confidence
    # -------------------------

    average_confidence = {}

    for class_name, values in class_confidences.items():

        if values:

            average_confidence[class_name] = round(
                sum(values) / len(values),
                3
            )


    # -------------------------
    # 6. Calculate detection counts
    # -------------------------

    detection_counts = {
        class_name: len(values)
        for class_name, values in class_confidences.items()
    }


    # -------------------------
    # 7. Alert status
    # -------------------------

    alert_status = "SAFE"

    if "fire" in class_confidences:
        alert_status = "FIRE DETECTED!"

    elif "smoke" in class_confidences:
        alert_status = "SMOKE DETECTED"


    # -------------------------
    # 8. Find output video
    # -------------------------

    output_files = [
        p for p in output_dir.iterdir()
        if p.suffix.lower() in {".mp4", ".avi", ".mkv"}
    ]

    if not output_files:

        print("ERROR: Output video was not generated.")

        return {
            "status": "error",
            "message": "Output video was not generated."
        }


    output_video = output_files[0]

    # Re-encode to H.264 mp4 so browsers can play it
    try:
        import imageio_ffmpeg
        ff = imageio_ffmpeg.get_ffmpeg_exe()
        web_path = output_video.with_name(output_video.stem + "_web.mp4")
        subprocess.run(
            [ff, "-y", "-i", str(output_video), "-vcodec", "libx264",
             "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(web_path)],
            check=True, capture_output=True
        )
        output_video = web_path
    except Exception as e:
        print("Re-encode skipped:", e)

    output_url = f"/outputs/{run_name}/{output_video.name}"


    # -------------------------
    # 9. Print results
    # -------------------------

    print("Detection complete!")
    print("Output:", output_video)
    print("Alert:", alert_status)
    print("Average confidence:", average_confidence)
    print("Detection counts:", detection_counts)


    # -------------------------
    # 10. Return result
    # -------------------------

    return {
        "status": "success",
        "filename": safe_filename,
        "alert_status": alert_status,
        "average_confidence": average_confidence,
        "detection_counts": detection_counts,
        "output_video": output_url,
        "message": "Processing complete."
    }