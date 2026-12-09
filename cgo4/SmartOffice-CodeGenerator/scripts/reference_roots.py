"""Explicit test-only roots; never consulted by the Code Generator runtime."""
import os
from pathlib import Path

def _root(name):
    value = os.environ.get(name, '')
    if not value or not Path(value).is_absolute() or not Path(value).is_dir():
        raise RuntimeError(f'{name}: supply an absolute existing external test reference directory')
    return Path(value).resolve()

def reference_root():
    return _root('SMARTOFFICE_REFERENCE_ROOT')

def bootstrap_root():
    return _root('SMARTOFFICE_BOOTSTRAP_ROOT')
