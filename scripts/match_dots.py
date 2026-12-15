"""Pairs every dot of drawing A with one dot of drawing B so the total travel is as small as possible.
Reads {"a": [[x,y],...], "b": [[x,y],...]} on stdin, writes {"a": [...], "b": [...]} with row i of
each list being one pair. Used by build_nft_assets.ts for the morph."""
import json, sys
import numpy as np
from scipy.optimize import linear_sum_assignment

d = json.load(sys.stdin)
A, B = np.array(d["a"]), np.array(d["b"])
r, c = linear_sum_assignment(((A[:, None, :] - B[None, :, :]) ** 2).sum(-1))
json.dump({"a": A[r].tolist(), "b": B[c].tolist()}, sys.stdout)
