"""Build compact founder-review comparison boards from the Blender renders."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1] / "outputs" / "d6d-gingiva-proof"
SCENARIOS = ("case1", "case0", "rotate12", "diastema")
VIEWS = ("frontal", "right-three-quarter", "left-three-quarter", "palatal", "margin-close-up")
try:
    FONT = ImageFont.truetype("arial.ttf", 22)
except OSError:
    FONT = ImageFont.load_default()

for scenario in SCENARIOS:
    panels = []
    for view in VIEWS:
        for mode in ("gingiva-on", "gingiva-off"):
            image = Image.open(ROOT / f"{scenario}-{view}-{mode}.png").convert("RGB")
            draw = ImageDraw.Draw(image)
            draw.rectangle((0, 0, 300, 34), fill=(20, 20, 24))
            draw.text((10, 8), f"{view} · {mode}", font=FONT, fill=(245, 245, 245))
            panels.append(image)
    board = Image.new("RGB", (panels[0].width * 2, panels[0].height * 5), (12, 12, 16))
    for index, panel in enumerate(panels):
        board.paste(panel, ((index % 2) * panel.width, (index // 2) * panel.height))
    board.save(ROOT / f"{scenario}-comparison-board.jpg", quality=94, subsampling=0)
print(f"Wrote {len(SCENARIOS)} boards to {ROOT}")
