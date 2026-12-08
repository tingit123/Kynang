"""Backward-compatible module alias pointing directly to `src.modules.recruitment.notification_delivery`."""
import sys
import src.modules.recruitment.notification_delivery as _target

sys.modules[__name__] = _target
