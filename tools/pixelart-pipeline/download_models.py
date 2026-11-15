from huggingface_hub import snapshot_download

print("SDXL...")
snapshot_download(
    "stabilityai/stable-diffusion-xl-base-1.0",
    allow_patterns=["*.json", "*.txt", "*.fp16.safetensors", "tokenizer/*", "tokenizer_2/*"],
)
print("LoRA...")
snapshot_download("nerijs/pixel-art-xl")
print("done")
