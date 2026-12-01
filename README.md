# FireGuard AI

Upload a video, get it back with smoke and fire boxed frame by frame, plus an alert level and per-class confidence.

**Stack:** YOLO11n (Ultralytics) · FastAPI · React + Vite

```
┌──────────────┐  multipart upload   ┌─────────────────────────┐
│  React (web) │ ──────────────────▶ │  FastAPI  /predict      │
│  Vite :5173  │                     │  YOLO11n best.pt (CPU)  │
│              │ ◀────────────────── │  H.264 re-encode        │
└──────────────┘  JSON + /outputs/…  └─────────────────────────┘
```

## How it works

1. The browser uploads the clip with real upload progress (XHR, since `fetch` cannot report it).
2. `Backend/main.py` runs `model.predict` on every second frame (`vid_stride=2`) at conf ≥ 0.25 and saves an annotated video.
3. The annotated output is re-encoded to H.264 `.mp4` with `imageio-ffmpeg`, because browsers cannot play the `.avi` that Ultralytics writes by default.
4. The API returns average confidence and detection counts per class, plus an alert: `FIRE DETECTED!` > `SMOKE DETECTED` > `SAFE`. Fire takes priority over smoke.

## Run it

**Backend**

```bash
python -m venv .venv
.venv\Scripts\activate          # Windows
python -m pip install fastapi uvicorn python-multipart ultralytics imageio-ffmpeg
cd Backend
python -m uvicorn main:app --port 8000
```

Do not use `--reload` while uploading: the upload and output folders live inside the watched directory, and a restart mid-request drops the connection.

**Frontend**

```bash
cd web
npm install
npm run dev                     # http://localhost:5173
```

Point it at a different backend with `VITE_API_URL`.

### Windows: `WinError 4551` on `import torch`

Smart App Control blocks torch's unsigned `c10.dll`. Turn it off in *Windows Security → App & browser control → Smart App Control* (one-way switch), or run the backend in WSL2 or Colab.

## Model

| | |
|---|---|
| Base | `yolo11n.pt` |
| Classes | `0: smoke`, `1: fire` |
| Training | 50 epochs, imgsz 640, batch 16 |
| Precision | 0.740 |
| Recall | 0.535 |
| mAP50 | 0.591 |
| mAP50-95 | 0.240 |

Weights ship in `Backend/model/best.pt`.

### Limitations

These numbers are a hackathon baseline, not a production detector.

- **Small dataset.** Training used about 40 hand-labelled frames extracted at 1 fps. Validation losses sit well above training losses, which indicates overfitting.
- **Low recall (0.54).** Roughly half of the true instances are missed. Treat `SAFE` as "nothing detected", not "no fire".
- **Loose boxes.** mAP50-95 of 0.24 means localisation is weak at strict IoU.
- **No temporal logic.** Each frame is judged alone, so a single false positive can raise an alert.
- **CPU inference** is slow on long clips, and the endpoint is synchronous with no per-frame progress.

### Roadmap

- More data: public fire/smoke sets such as D-Fire, plus hard negatives (fog, steam, sunsets, headlights)
- Alert only after N consecutive positive frames
- Stream progress to the UI with server-sent events
- Job queue so uploads do not block each other
- ONNX export to avoid the torch dependency at inference

## Project layout

```
Backend/        FastAPI app and model/best.pt
web/            React + Vite UI
Dataset/        data.yaml, label files, preparation scripts
```

## Retraining

```bash
yolo detect train data=Dataset/data.yaml model=yolo11n.pt epochs=50 imgsz=640 batch=16
```

`Dataset/images/` is not tracked. Extract the frames from `Dataset/raw/` and split them into `images/train` and `images/val` first.
