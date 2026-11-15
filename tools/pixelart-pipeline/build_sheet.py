from PIL import Image, ImageDraw
import os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
PICKS = [
    ("raw_s1.png", "1. SDXL only, no LoRA (fails the style)"),
    ("pixel_s1.png", "2. LoRA + pixelate, no bloom (flat)"),
    ("neon_s1.png", "3. LoRA + bloom + pixelate (bloom too hot)"),
    ("neon_fine_s1.png", "4. block=2, fine pixels"),
    ("wide_s7.png", "5. wide scene, block=3"),
    ("hero_s7.png", "6. hero: 40 steps, tuned bloom"),
]
W, H = 512, 288
sheet = Image.new("RGB", (W * 3, (H + 22) * 2), (16, 16, 20))
d = ImageDraw.Draw(sheet)
for i, (f, label) in enumerate(PICKS):
    im = Image.open(os.path.join(OUT, f)).convert("RGB").resize((W, H), Image.LANCZOS)
    x, y = (i % 3) * W, (i // 3) * (H + 22)
    sheet.paste(im, (x, y + 22))
    d.text((x + 6, y + 5), label, fill=(230, 230, 240))
sheet.save(os.path.join(OUT, "sheet.png"))
print("wrote", os.path.join(OUT, "sheet.png"))
