"""f1_tyre — tyre degradation modelling.

Produces a clean-air expected lap time function with uncertainty, separated
from fuel burn, track evolution and traffic. Versioned with semantic
versioning; `f1-strategy-engine` consumes `TyreModel` in-process from a
pinned tag.
"""

from .model import TyreModel

__version__ = "0.1.0"
__all__ = ["TyreModel", "__version__"]
