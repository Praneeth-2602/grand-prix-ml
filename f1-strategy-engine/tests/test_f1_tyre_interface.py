"""M8: pinned f1_tyre interface test (spec section 10).

Verifies the Engine 2 ``f1_tyre.TyreModel`` package satisfies the interface the
strategy engine depends on: ``expected_lap_time(ctx, age, compound)`` and
``fuel_effect_per_lap``. Pinned to the Engine 2 package version so the CI can
detect interface drift.
"""


def test_pinned_f1_tyre_satisfies_interface():
    import f1_tyre

    assert hasattr(f1_tyre.TyreModel, "expected_lap_time")
    assert hasattr(f1_tyre.TyreModel, "fuel_effect_per_lap")
