"""Repaint pictures in another style, keeping what is where (SDXL img2img).

Softens each input first (so pixel art's hard steps don't survive as texture), then lets
SDXL repaint it at --strength: 0.3 keeps the picture nearly as is, 0.7 keeps only the lay
of the land. Same seed for every input, so a set (one park in thirteen weathers) stays a set.

    python tools/repaint.py images/weather/park-*.jpg --out scratch/ --prompt "soft watercolour ..."
    python tools/repaint.py a.jpg --out scratch/ --strength 0.45 0.55 0.65     (a sweep)
    python tools/repaint.py a.jpg --out scratch/ --extra "rain, puddles"        (more words for this one)

Files come out as <name>.png (or <name>-s55.png in a sweep), at the input's size.
Needs torch + diffusers and a CUDA card (see tools/README.md); the weights are SDXL base,
already in the Hugging Face cache if pixel-art.py has run. """
import argparse
import os
import sys

from PIL import Image, ImageFilter

MODEL = "stabilityai/stable-diffusion-xl-base-1.0"
NEGATIVE = ("pixel art, pixelated, 8-bit, dithering, blocky, jpeg artifacts, photo, photorealistic, 3d render, "
            "people, person, text, watermark, signature, frame, border, blurry, lowres")


def soften(img, width):
    """Scale to the working size smoothly and blur away pixel steps."""
    h = round(img.height * width / img.width / 8) * 8
    big = img.convert("RGB").resize((width, h), Image.LANCZOS)
    return big.filter(ImageFilter.GaussianBlur(2.2))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("inputs", nargs="+")
    ap.add_argument("--out", required=True)
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--extra", default="", help="words added to the prompt for these inputs")
    ap.add_argument("--strength", type=float, nargs="+", default=[0.55])
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--steps", type=int, default=40)
    ap.add_argument("--cfg", type=float, default=6.5)
    ap.add_argument("--width", type=int, default=1152, help="working width (SDXL likes ~1MP)")
    args = ap.parse_args()

    import torch
    from diffusers import DPMSolverMultistepScheduler, StableDiffusionXLImg2ImgPipeline

    if not torch.cuda.is_available():
        sys.exit("no CUDA device")
    pipe = StableDiffusionXLImg2ImgPipeline.from_pretrained(
        MODEL, torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(
        pipe.scheduler.config, use_karras_sigmas=True, algorithm_type="dpmsolver++")
    pipe.to("cuda")
    pipe.set_progress_bar_config(disable=True)
    os.makedirs(args.out, exist_ok=True)

    for path in args.inputs:
        src = Image.open(path)
        name = os.path.splitext(os.path.basename(path))[0]
        prompt = args.prompt + (", " + args.extra if args.extra else "")
        for s in args.strength:
            img = pipe(prompt=prompt, negative_prompt=NEGATIVE, image=soften(src, args.width), strength=s,
                       num_inference_steps=args.steps, guidance_scale=args.cfg,
                       generator=torch.Generator("cuda").manual_seed(args.seed)).images[0]
            img = img.resize(src.size, Image.LANCZOS)
            tag = f"-s{round(s * 100)}" if len(args.strength) > 1 else ""
            out = os.path.join(args.out, f"{name}{tag}.png")
            img.save(out)
            print("saved", out, flush=True)


if __name__ == "__main__":
    main()
