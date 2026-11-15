"""Local neon-pixel-art pipeline (SDXL + pixel-art LoRA + optional post FX).

Usage:
  python generate.py --variant base|raw|pixel|neon --seed 1
"""
import argparse
import os

import torch
from diffusers import StableDiffusionXLPipeline, DPMSolverMultistepScheduler
from PIL import Image, ImageChops, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
BASE_ID = "stabilityai/stable-diffusion-xl-base-1.0"
LORA_ID = "nerijs/pixel-art-xl"

PROMPT = (
    "detailed pixel art of a neon cyberpunk night street, ramen stall with glowing "
    "lanterns, VR lounge storefront with cyan sign, pink neon after-hours sign, "
    "crowd of pedestrians in jackets, wet asphalt with neon reflections, katakana "
    "signage, magenta and cyan palette, moody volumetric glow, 16-bit game style"
)
NEGATIVE = (
    "photo, photorealistic, 3d render, blurry, smooth gradient, antialiasing, "
    "lowres, jpeg artifacts, text, watermark, oversaturated"
)


def load_pipe(lora_scale: float):
    pipe = StableDiffusionXLPipeline.from_pretrained(
        BASE_ID, torch_dtype=torch.float16, variant="fp16", use_safetensors=True
    )
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(
        pipe.scheduler.config, use_karras_sigmas=True, algorithm_type="dpmsolver++"
    )
    if lora_scale > 0:
        pipe.load_lora_weights(LORA_ID)
        pipe.fuse_lora(lora_scale=lora_scale)
    pipe.to("cuda")
    pipe.set_progress_bar_config(disable=True)
    return pipe


def bloom(img: Image.Image, threshold=185, radius=12, strength=0.6) -> Image.Image:
    """Additively bloom the bright (neon) areas, so shadows stay put instead of darkening."""
    rgb = img.convert("RGB")
    lum = rgb.convert("L")
    span = max(1, 255 - threshold)
    mask = lum.point(lambda v: int(255 * (v - threshold) / span) if v > threshold else 0)
    blobs = rgb.filter(ImageFilter.GaussianBlur(radius))
    glow = Image.composite(blobs, Image.new("RGB", rgb.size, (0, 0, 0)), mask)
    glow = glow.point(lambda v: int(v * strength))
    return ImageChops.add(rgb, glow)


def pixelate(img: Image.Image, block: int = 4, colors: int = 40, dither=True) -> Image.Image:
    w, h = img.size
    small = img.resize((w // block, h // block), Image.NEAREST)
    if colors:
        small = small.quantize(
            colors=colors,
            method=Image.MEDIANCUT,
            dither=Image.FLOYDSTEINBERG if dither else Image.NONE,
        ).convert("RGB")
    return small.resize((w, h), Image.NEAREST), small


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--variant", required=True,
                    choices=["base", "raw", "pixel", "neon", "neon_hard"])
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--steps", type=int, default=30)
    ap.add_argument("--cfg", type=float, default=6.5)
    a = ap.parse_args()

    os.makedirs(OUT, exist_ok=True)
    lora = {"base": 0.0, "raw": 1.0, "pixel": 1.0, "neon": 1.0, "neon_hard": 1.15}[a.variant]
    pipe = load_pipe(lora)

    img = pipe(
        prompt=PROMPT,
        negative_prompt=NEGATIVE,
        width=1024, height=576,
        num_inference_steps=a.steps,
        guidance_scale=a.cfg,
        generator=torch.Generator("cuda").manual_seed(a.seed),
    ).images[0]

    if a.variant == "base" or a.variant == "raw":
        img.save(os.path.join(OUT, f"{a.variant}_s{a.seed}.png"))
        return

    if a.variant == "pixel":
        big, small = pixelate(img, block=4, colors=48, dither=True)
        res = big
    else:  # neon / neon_hard: glow first, then pixelate so bloom lands on the pixel grid
        block = 4 if a.variant == "neon" else 6
        big, small = pixelate(bloom(img), block=block, colors=40, dither=True)
        res = big

    small.save(os.path.join(OUT, f"{a.variant}_s{a.seed}_native.png"))
    res.save(os.path.join(OUT, f"{a.variant}_s{a.seed}.png"))
    print("wrote", a.variant, a.seed)


if __name__ == "__main__":
    main()
