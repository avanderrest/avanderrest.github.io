import os
import torch
from diffusers import StableDiffusionXLPipeline
import cv2
import numpy as np
from PIL import Image

# Generate base image (SDXL)
model_id = "stabilityai/stable-diffusion-xl-base-1.0"
pipeline = StableDiffusionXLPipeline.from_pretrained(model_id, torch_dtype=torch.float16).to("cuda")
prompt = "pixel art, neon cyberpunk cityscape, 16-bit game style, vibrant blues/purples, detailed pixelation, low-res texture"
image = pipeline(prompt=prompt, num_inference_steps=25).images[0]

# Apply neon glow
orig = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
blurred = cv2.GaussianBlur(orig, (15, 15), 1.5)
neon = cv2.addWeighted(orig, 0.9, blurred, 0.1, 0)

# Color correction & downscale
hsv = cv2.cvtColor(neon, cv2.COLOR_BGR2HSV)
hsv[..., 1] = hsv[..., 1] * 1.5
hsv[..., 2] = hsv[..., 2] * 1.1
result = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)
result = cv2.resize(result, (512, 256), interpolation=cv2.INTER_NEAREST)

# Save output
output = "cyberpunk_output.png"
cv2.imwrite(output, result)
print(f"Saved to {output}")