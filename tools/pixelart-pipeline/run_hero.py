import time
import torch
from generate import load_pipe, NEGATIVE, bloom, pixelate, OUT

WIDE = (
    "wide establishing shot, detailed pixel art of a rainy neon cyberpunk street market, "
    "row of food stalls with glowing lanterns and katakana signs, VR arcade storefront, "
    "crowd of pedestrians in jackets, wet reflective asphalt, magenta cyan and amber palette, "
    "soft volumetric neon glow, 16-bit game art"
)

pipe = load_pipe(1.0)
for seed in (7, 11):
    t0 = time.time()
    img = pipe(prompt=WIDE, negative_prompt=NEGATIVE, width=1024, height=576,
               num_inference_steps=40, guidance_scale=6.5,
               generator=torch.Generator("cuda").manual_seed(seed)).images[0]
    img.save(f"{OUT}/hero_s{seed}_full.png")
    big, small = pixelate(bloom(img, threshold=195, radius=10, strength=0.4), block=3, colors=64)
    small.save(f"{OUT}/hero_s{seed}_native.png")
    big.save(f"{OUT}/hero_s{seed}.png")
    print(f"hero seed={seed} {time.time()-t0:.1f}s", flush=True)
print("ALL DONE")
