"""Model card generation (M5).

Markdown model card per registered run: data used, metrics, slices and
known weaknesses (spec section 7).
"""

from __future__ import annotations


def generate_model_card(
    *,
    run_id: str,
    model_name: str,
    model_version: str,
    data_version: str,
    metrics: dict,
    verdict: str,
    gate_margin: float,
    n_train: int,
    n_test: int,
    slices: dict | None = None,
    weaknesses: list[str] | None = None,
) -> str:
    """Render the model card as markdown."""
    lines = [
        f"# Model Card: {model_name}",
        "",
        f"- **Run ID:** {run_id}",
        f"- **Model version:** {model_version}",
        f"- **Data version:** {data_version}",
        f"- **Gate verdict:** {verdict.upper()}",
        f"- **Gate margin:** {gate_margin}",
        "",
        "## Metrics",
        "",
    ]
    for key, value in metrics.items():
        lines.append(f"- **{key}:** {value}")
    lines += ["", "## Data", "", f"- Training rows: {n_train}", f"- Held-out rows: {n_test}", "", "## Slices", ""]
    if slices:
        for name, m in slices.items():
            lines.append(f"- {name}: mae={float(m['mae']):.4f}, rmse={float(m['rmse']):.4f}, n={int(m['n'])}")
    else:
        lines.append("- (none)")
    lines += ["", "## Known weaknesses", ""]
    for weakness in weaknesses or [
        "Single global model across circuits; per-circuit behaviour not verified.",
        "Quantile intervals not calibrated on held-out data.",
        "Wet and intermediate tyres out of scope (spec section 2).",
    ]:
        lines.append(f"- {weakness}")
    return "\n".join(lines) + "\n"
