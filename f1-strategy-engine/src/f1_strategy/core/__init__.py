"""core — vectorised sim loop (isolated, optimisable).

Pure and deterministic given inputs and seed. No hidden global state.
Target: at least 1,000 full-race single-driver simulations per second.
Isolated so it can be rewritten in Rust later without changing the public
interface.
"""
