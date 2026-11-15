# Neon pixel-art pipeline (local, RTX 5080)

SDXL 1.0 + `nerijs/pixel-art-xl` LoRA, generated at 1024x576, then bloomed and pixelated.
~5-7 s per 1024x576 image at 30-40 steps on a 16 GB RTX 5080.

## Setup (already done)

```bash
python -m venv .venv
.venv/Scripts/python.exe -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128
.venv/Scripts/python.exe -m pip install diffusers transformers accelerate safetensors peft
.venv/Scripts/python.exe download_models.py
```

`torch >= 2.7` built for **cu128** is mandatory for Blackwell (sm_120). Older cu121 wheels
crash with "no kernel image is available for execution on the device".

## Run

```bash
.venv/Scripts/python.exe run_hero.py    # best-quality preset -> out/hero_*.png
.venv/Scripts/python.exe run_final.py   # seed/variant sweep  -> out/neon_*.png, out/wide_*.png
.venv/Scripts/python.exe generate.py --variant neon --seed 5
.venv/Scripts/python.exe build_sheet.py # contact sheet -> out/sheet.png
```

## Order of operations (this is the part that matters)

1. Generate **large** (1024x576). Never generate at pixel-art resolution; SDXL turns to mush.
2. **Bloom first** (`bloom`): additive gaussian of the bright/emissive pixels. Done before
   pixelation so the glow quantises into the pixel grid instead of sitting on top of it.
3. **Downscale with NEAREST**, block=3 (fine) or 4 (chunky).
4. **Palette-quantise** with Floyd-Steinberg dithering, 56-64 colours.

Do not ask the model for "glow" / "bloom" tokens - it paints smear into the pixels and you
cannot recover the grid afterwards.

## Known limits

- Katakana/kanji and HUD text come out as plausible-looking gibberish. Composite real UI
  and signage in an image editor or with a pixel font.
- Keep one pipeline resident. Two SDXL pipelines on 16 GB spill to shared memory and drop
  from ~5 s/image to ~22 s/image.
- Seed variance is high at this prompt length; batch 4-8 and pick.
