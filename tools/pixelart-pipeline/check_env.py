import torch, diffusers, transformers
print("torch", torch.__version__, "cuda", torch.version.cuda)
print("device", torch.cuda.get_device_name(0), torch.cuda.get_device_capability(0))
print("diffusers", diffusers.__version__, "transformers", transformers.__version__)
t = torch.randn(512, 512, device="cuda", dtype=torch.float16)
print("matmul ok", float((t @ t).sum()))
