from PIL import Image, ImageDraw
from pathlib import Path

BASE = Path(__file__).parent
IMG_DIR = BASE / "images" / "train"
LABEL_DIR = BASE / "yolo_labels" / "train"

CLASS_NAMES = ["fire", "smoke"]

images = sorted(IMG_DIR.glob("*.jpg"))

if not images:
    print("No images found!")
    input("Press Enter to exit...")
    exit()

for img_path in images[:5]:
    label_path = LABEL_DIR / (img_path.stem + ".txt")

    img = Image.open(img_path).convert("RGB")
    draw = ImageDraw.Draw(img)

    if label_path.exists():
        for line in label_path.read_text().splitlines():
            parts = line.split()

            if len(parts) != 5:
                continue

            cls, xc, yc, w, h = map(float, parts)

            width, height = img.size

            xc *= width
            yc *= height
            w *= width
            h *= height

            x1 = int(xc - w / 2)
            y1 = int(yc - h / 2)
            x2 = int(xc + w / 2)
            y2 = int(yc + h / 2)

            name = CLASS_NAMES[int(cls)]

            draw.rectangle([x1, y1, x2, y2], outline="red", width=4)
            draw.text((x1, max(0, y1 - 20)), name, fill="red")

    output = BASE / f"preview_{img_path.stem}.jpg"
    img.save(output)

    print("Created:", output)

print("\nDone! 5 annotation previews created.")
input("Press Enter to exit...")