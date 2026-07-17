#!/usr/bin/env python3
"""RIFE 不可用(无 GPU),用 ffmpeg minterpolate(CPU 光流)做 2x 补帧试验。
skeleton move 6 帧 @10fps -> 12 帧 @20fps,输出对比 GIF 与拼帧图。"""
import os, subprocess, sys
import numpy as np
from PIL import Image

SRC = '/root/zhaohuan/assets/illustrated-outline/runtime/graveyard/frames/summon-skeleton'
WORK = '/tmp/frame-interp'
OUT = os.path.join(WORK, 'out')
ACTION = sys.argv[1] if len(sys.argv) > 1 else 'move'
N = int(sys.argv[2]) if len(sys.argv) > 2 else 6
FPS_IN, FPS_OUT = 10, 20
CYCLES = 3

os.makedirs(OUT, exist_ok=True)
rgb_dir = os.path.join(WORK, 'rgb'); a_dir = os.path.join(WORK, 'alpha')
for d in (rgb_dir, a_dir):
    os.makedirs(d, exist_ok=True)
    for f in os.listdir(d): os.remove(os.path.join(d, f))

frames = []
for i in range(N):
    im = Image.open(f'{SRC}/{ACTION}-{i}.png').convert('RGBA')
    frames.append(np.asarray(im).astype(np.float32))

# 单次插值:合成到洋红底(资产管线同款约定色),光流只跑一路保证运动一致;
# 之后按洋红占比恢复 alpha 并去色边(骨面/墨绿主体不含洋红,估计足够准)
MAGENTA = np.array([255.0, 0.0, 255.0])
idx = 0
for _ in range(CYCLES):
    for fr in frames:
        a = fr[..., 3:4] / 255.0
        comp = (fr[..., :3] * a + MAGENTA * (1 - a)).astype(np.uint8)
        Image.fromarray(comp).save(f'{rgb_dir}/{idx:03d}.png')
        idx += 1

vf = f"minterpolate=fps={FPS_OUT}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1"
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS_IN),
                '-i', f'{rgb_dir}/%03d.png', '-vf', vf, '-start_number', '0',
                f'{WORK}/comp-interp-%03d.png'], check=True)

# 取中间一圈(帧率翻倍后每圈 N*2 帧),抠洋红重组 RGBA
per_cycle = N * 2
start = per_cycle  # 第二圈
interp = []
for i in range(per_cycle):
    comp = np.asarray(Image.open(f'{WORK}/comp-interp-{start + i:03d}.png')).astype(np.float32)
    r, g, b = comp[..., 0], comp[..., 1], comp[..., 2]
    # 洋红占比 k:R、B 通道相对 G 通道的抬升量;a = 1-k
    k = np.clip(((r - g) + (b - g)) / (2 * 255.0), 0.0, 1.0)
    a = np.clip(1.0 - k, 0.0, 1.0)
    a[a > 0.9] = 1.0
    a[a < 0.06] = 0.0
    a3 = np.maximum(a, 1e-3)[..., None]
    fg = np.clip((comp - MAGENTA * (1 - a)[..., None]) / a3, 0, 255)
    out = np.dstack([fg, a * 255.0]).astype(np.uint8)
    interp.append(Image.fromarray(out, 'RGBA'))

BG = (43, 45, 32, 255)  # --art-ground-1
def on_bg(im, scale=1):
    base = Image.new('RGBA', im.size, BG)
    base.alpha_composite(im)
    if scale != 1: base = base.resize((im.width * scale, im.height * scale), Image.NEAREST)
    return base

orig = [Image.fromarray(f.astype(np.uint8), 'RGBA') for f in frames]
on = lambda seq: [on_bg(im).convert('P', palette=Image.ADAPTIVE) for im in seq]
on(orig)[0].save(f'{OUT}/{ACTION}-original-10fps.gif', save_all=True,
                 append_images=on(orig)[1:], duration=1000 // FPS_IN, loop=0)
on(interp)[0].save(f'{OUT}/{ACTION}-interp-20fps.gif', save_all=True,
                   append_images=on(interp)[1:], duration=1000 // FPS_OUT, loop=0)

# 并排 GIF:左原始右补帧,统一 20fps 时基(原始每帧重复 2 次)
side = []
orig_doubled = [im for im in orig for _ in range(2)]
for i in range(per_cycle):
    canvas = Image.new('RGBA', (256 * 2 + 8, 256), BG)
    canvas.alpha_composite(orig_doubled[i], (0, 0))
    canvas.alpha_composite(interp[i], (256 + 8, 0))
    side.append(canvas.convert('P', palette=Image.ADAPTIVE))
side[0].save(f'{OUT}/{ACTION}-side-by-side.gif', save_all=True,
             append_images=side[1:], duration=1000 // FPS_OUT, loop=0)

# 拼帧图:上排原始 6 帧,下排补帧 12 帧(仅新增中间帧标注留白)
strip = Image.new('RGBA', (128 * per_cycle, 128 * 2 + 8), BG)
for i, im in enumerate(orig):
    strip.alpha_composite(on_bg(im).resize((128, 128), Image.LANCZOS), (i * 256, 0))
for i, im in enumerate(interp):
    strip.alpha_composite(on_bg(im).resize((128, 128), Image.LANCZOS), (i * 128, 136))
strip.convert('RGB').save(f'{OUT}/{ACTION}-strip.png')
print('done ->', OUT)
