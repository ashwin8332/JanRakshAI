"""The numpy tree evaluator must reproduce xgboost exactly (skipped if xgboost is absent)."""

import os
import sys

import numpy as np
import pytest

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND_DIR)

from services.xgb_numpy import NumpyXGBModel  # noqa: E402

MODEL = os.path.join(BACKEND_DIR, "dataset", "xgboost_crime_model.json")
X_TEST = os.path.join(BACKEND_DIR, "dataset", "X_test.csv")


def _load_x(n=2000):
    return np.genfromtxt(X_TEST, delimiter=",", skip_header=1, max_rows=n, dtype=np.float32)


def test_matches_xgboost():
    xgb = pytest.importorskip("xgboost")
    X = _load_x()
    X[::7, 8] = np.nan  # exercise default (missing value) branches
    booster = xgb.Booster()
    booster.load_model(MODEL)
    ref = booster.predict(xgb.DMatrix(X), output_margin=True)
    got = NumpyXGBModel(MODEL).predict_margin(X)
    np.testing.assert_allclose(got, ref, atol=1e-4)


def test_predicts_known_labels():
    y = np.genfromtxt(X_TEST.replace("X_test", "y_test"), delimiter=",", skip_header=1, max_rows=2000)
    proba = NumpyXGBModel(MODEL).predict_proba(_load_x())
    np.testing.assert_allclose(proba.sum(axis=1), 1.0, atol=1e-9)
    assert (proba.argmax(axis=1) + 1 == y).mean() > 0.99
