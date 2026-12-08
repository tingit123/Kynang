"""Backward-compatible module alias pointing directly to `src.modules.cv_analyzer.evidence_matcher`."""
import sys
import src.modules.cv_analyzer.evidence_matcher as _target

sys.modules[__name__] = _target
