import os
import shutil
from pathlib import Path

BASE = Path(r"C:\Users\HEMANT PRANJAL\OneDrive\Desktop\SmokeFire-Hackathon\Dataset")

RAW = BASE / "raw" / "smoke_fire_frames_1fps" / "smoke_fire_frames_1fps"
LABEL1 = BASE / "labels"
LABEL2 = BASE / "Label 2"

OUT_IMAGES = BASE / "images"
OUT_LABELS = BASE / "yolo_labels"

# Create folders
for folder in [
    OUT_IMAGES / "train",
    OUT_IMAGES / "val",
    OUT_LABELS / "train",
    OUT_LABELS / "val"
]:
    folder.mkdir(parents=True, exist_ok=True)

def process_video(video_folder, label_folder):
    images = sorted(video_folder.glob("*.jpg"))

    # Only use images that actually have a label
    pairs = []
    for img in images:
        label = label_folder / (img.stem + ".txt")
        if label.exists():
            pairs.append((img, label))

    print(f"\n{video_folder.name}: found {len(pairs)} image-label pairs")

    # 80% train, 20% validation
    split = int(len(pairs) * 0.8)

    for i, (img, label) in enumerate(pairs):
        if i < split:
            img_out = OUT_IMAGES / "train" / img.name
            label_out = OUT_LABELS / "train" / label.name
        else:
            img_out = OUT_IMAGES / "val" / img.name
            label_out = OUT_LABELS / "val" / label.name

        shutil.copy2(img, img_out)
        shutil.copy2(label, label_out)

process_video(RAW / "video1", LABEL1)
process_video(RAW / "video2", LABEL2)

print("\nDONE!")
print("Images and labels prepared.")