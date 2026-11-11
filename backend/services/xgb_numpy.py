"""
Dependency-free XGBoost inference
=================================

Evaluates a gradient-boosted tree model saved with ``Booster.save_model(*.json)``
using only numpy. This avoids shipping ``xgboost`` (and its hard ``scipy``
dependency, ~170 MB together) inside the serverless function bundle.

Supports the subset of the format used here: ``gbtree`` booster, numerical
splits, multi-class (``multi:softmax`` / ``multi:softprob``) or single-output
objectives. Predictions are verified to match ``xgboost`` exactly by
``tests/test_xgb_numpy.py``.
"""

from __future__ import annotations

import json
from typing import List

import numpy as np


class NumpyXGBModel:
    def __init__(self, path: str) -> None:
        with open(path) as f:
            model = json.load(f)

        learner = model["learner"]
        booster = learner["gradient_booster"]
        if booster.get("name") != "gbtree":
            raise ValueError(f"Unsupported booster: {booster.get('name')}")

        params = learner["learner_model_param"]
        self.num_class = max(int(params.get("num_class", "0")), 1)
        self.num_feature = int(params["num_feature"])
        self.objective = learner["objective"]["name"]
        self.base_margin = self._base_margin(params.get("base_score", "0.5"))

        trees = booster["model"]["trees"]
        self.tree_class = np.asarray(booster["model"]["tree_info"], dtype=np.int64)

        for t in trees:
            if any(int(s) != 0 for s in t.get("split_type", [])):
                raise ValueError("Categorical splits are not supported")

        sizes = np.array([len(t["left_children"]) for t in trees], dtype=np.int64)
        self.offsets = np.concatenate([[0], np.cumsum(sizes)[:-1]])

        def flat(key, dtype):
            return np.concatenate([np.asarray(t[key], dtype=dtype) for t in trees])

        left = flat("left_children", np.int64)
        right = flat("right_children", np.int64)
        tree_of_node = np.repeat(np.arange(len(trees)), sizes)
        node_offset = self.offsets[tree_of_node]
        self.is_leaf = left == -1
        # Absolute child indices (leaves point to themselves so iteration is stable)
        absolute = np.arange(len(left))
        self.left = np.where(self.is_leaf, absolute, left + node_offset)
        self.right = np.where(self.is_leaf, absolute, right + node_offset)
        self.feature = flat("split_indices", np.int64)
        # XGBoost stores thresholds as float32; compare in float32 for exactness
        self.threshold = flat("split_conditions", np.float32)
        self.default_left = flat("default_left", np.int64).astype(bool)
        self.leaf_value = flat("split_conditions", np.float64)
        self.max_depth = self._max_depth(trees)

    def _base_margin(self, raw: str) -> np.ndarray:
        raw = raw.strip()
        values = json.loads(raw) if raw.startswith("[") else [float(raw)]
        values = np.asarray(values, dtype=np.float64)
        if values.size == 1 and self.num_class > 1:
            values = np.repeat(values, self.num_class)
        # Multi-class intercepts are stored directly in margin space (verified
        # against xgboost in tests/test_xgb_numpy.py); logistic objectives store
        # a probability that must be converted to log-odds.
        if self.objective.startswith("multi:"):
            return values
        if self.objective in ("binary:logistic", "reg:logistic"):
            v = np.clip(values, 1e-16, 1 - 1e-16)
            return np.log(v / (1 - v))
        return values

    @staticmethod
    def _max_depth(trees: List[dict]) -> int:
        depth = 0
        for t in trees:
            left, right = t["left_children"], t["right_children"]
            stack = [(0, 0)]
            while stack:
                node, d = stack.pop()
                if left[node] == -1:
                    depth = max(depth, d)
                else:
                    stack.append((left[node], d + 1))
                    stack.append((right[node], d + 1))
        return depth

    def predict_margin(self, X) -> np.ndarray:
        X = np.asarray(X, dtype=np.float32)
        if X.ndim == 1:
            X = X[None, :]
        n = X.shape[0]
        rows = np.arange(n)[:, None]
        node = np.broadcast_to(self.offsets, (n, self.offsets.size)).copy()
        for _ in range(self.max_depth):
            feat = self.feature[node]
            x = X[rows, feat]
            go_left = np.where(np.isnan(x), self.default_left[node], x < self.threshold[node])
            nxt = np.where(go_left, self.left[node], self.right[node])
            node = np.where(self.is_leaf[node], node, nxt)
        leaf = self.leaf_value[node]  # (n, n_trees)

        out = np.zeros((n, self.num_class), dtype=np.float64)
        for k in range(self.num_class):
            out[:, k] = leaf[:, self.tree_class == k].sum(axis=1)
        out += self.base_margin[None, :]
        return out if self.num_class > 1 else out[:, 0]

    def predict_proba(self, X) -> np.ndarray:
        margin = self.predict_margin(X)
        if self.num_class > 1:
            e = np.exp(margin - margin.max(axis=1, keepdims=True))
            return e / e.sum(axis=1, keepdims=True)
        p = 1 / (1 + np.exp(-margin))
        return np.stack([1 - p, p], axis=1)
