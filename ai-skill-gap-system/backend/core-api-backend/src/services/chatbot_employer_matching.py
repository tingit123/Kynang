"""Backward-compatible module alias pointing directly to `src.modules.insights.employer_matching`."""
import sys
import src.modules.insights.employer_matching as _target

sys.modules[__name__] = _target
