"""Export the test portrait's equation and photo for the website (web/public)."""
import json, numpy as np, cv2
from skimage import data
F = np.load("out/fourier.npy"); k = F[:, 0].astype(int); keep = np.abs(k) <= 3000
json.dump({"M": 16384, "size": 512,
           "terms": [[int(a), round(float(b), 3), round(float(c), 3)] for a, b, c in zip(k[keep], F[keep, 1], F[keep, 2])]},
          open("web/public/astronaut.json", "w"), separators=(",", ":"))
img = cv2.cvtColor(data.astronaut(), cv2.COLOR_RGB2BGR)[0:380, 30:410]
cv2.imwrite("web/public/astronaut.png", img)
print("ok")
