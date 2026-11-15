import time
import torch
from generate import load_pipe, PROMPT, NEGATIVE, bloom, pixelate, OUT

WIDE = (
    "wide establishing shot, detailed pixel art of a rainy neon cyberpunk street market, "
    "row of food stalls with glowing lanterns and katakana signs, VR arcade storefront, "
    "crowd of pedestrians in jackets, wet reflective asphalt, magenta cyan and amber palette, "
    "soft volumetric neon glow, 16-bit game art"
)

pipe = load_pipe(1.0)
JOBS = [
    ("neon", PROMPT, 1, 3, 56),
    ("neon", PROMPT, 2, 3, 56),
    ("neon", PROMPT, 3, 3, 56),
    ("neon_fine", PROMPT, 1, 2, 64),
    ("wide", WIDE, 7, 3, 56),
]
for name, prompt, seed, block, colors in JOBS:
    t0 = time.time()
    img = pipe(prompt=prompt, negative_prompt=NEGATIVE, width=1024, height=576,
               num_inference_steps=30, guidance_scale=6.5,
               generator=torch.Generator("cuda").manual_seed(seed)).images[0]
    img.save(f"{OUT}/{name}_s{seed}_full.png")
    big, small = pixelate(bloom(img), block=block, colors=colors)
    small.save(f"{OUT}/{name}_s{seed}_native.png")
    big.save(f"{OUT}/{name}_s{seed}.png")
    print(f"{name} seed={seed} {time.time()-t0:.1f}s", flush=True)
print("ALL DONE")
