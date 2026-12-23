"""Fit relative inverse depth on synthetic ellipsoids over perspective planes.
Optional reproduction only: OPENBLAS_NUM_THREADS=1 python lab/photo/train.py
"""
import numpy as np
from pathlib import Path
import json

rng = np.random.default_rng(5)
def sample(n):
    # Objects closer to the lens cover more of the image and sit lower.
    near = rng.uniform(.36, .92, n)
    radius = near * rng.uniform(.22, .65, n)
    cy = .18 + near * .66 + rng.normal(0, .12, n)
    y = rng.random(n)
    dx = rng.uniform(-.6, .6, n) / radius
    r2 = dx**2 + ((y-cy)/radius)**2
    relief = np.sqrt(np.maximum(0, 1-r2))
    mask = (r2 < 1).astype(float)
    brightness = np.clip(rng.uniform(.07,.76,n) + relief*.24,0,1)
    depth = np.where(mask, near + .08*relief, .06+y*.32)
    soft = np.clip(mask + rng.normal(0,.1,n),0,1)
    return np.stack([y, soft, np.clip(cy,0,1), radius, brightness, np.ones(n)],axis=1), depth

a = rng.normal(0,.4,(6,12))
b = rng.normal(0,.15,12)
for i in range(6000):
    x,t = sample(512)
    h = np.tanh(x@a)
    error = (h@b-t)*.055/len(t)
    a -= x.T @ ((error[:,None]*b)*(1-h*h))
    b -= h.T @ error
x,t = sample(20000)
print('Synthetic validation MAE',np.mean(abs(np.tanh(x@a)@b-t)))
Path(__file__).with_name("depth.json").write_text(json.dumps([a.round(7).tolist(),b.round(7).tolist()]))
