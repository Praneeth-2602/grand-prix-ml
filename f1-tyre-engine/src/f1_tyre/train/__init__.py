"""train — pipeline, evaluation, gates, registry client.

Entry point: `python -m f1_tyre.train --config <config>` returns a run id and
a pass or fail evaluation result. MLflow tracks every run; the model registry
holds stages (staging, promotion decided by f1-platform).
"""
