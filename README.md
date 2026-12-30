# autosar-she

![Python Version from PEP 621 TOML](https://img.shields.io/python/required-version-toml?tomlFilePath=https%3A%2F%2Fraw.githubusercontent.com%2Fnkdui%2Fautosar-she%2Frefs%2Fheads%2Fmain%2Fpyproject.toml&style=plastic)
[![main](https://github.com/nkdui/autosar-she/actions/workflows/test.yml/badge.svg)](https://github.com/nkdui/autosar-she/actions/workflows/test.yml)
[![CodeQL](https://github.com/nkdui/autosar-she/actions/workflows/github-code-scanning/codeql/badge.svg)](https://github.com/nkdui/autosar-she/actions/workflows/github-code-scanning/codeql)

An implementation of [AUTOSAR-SHE](https://www.autosar.org/fileadmin/standards/R21-11/FO/AUTOSAR_TR_SecureHardwareExtensions.pdf) memory update protocol in Python

## Installation

### pip

```sh
pip install autosar-she
```

### API

```python
from autosar_she import MemorySlot, ProtectionFlag, memory_update

m1, m2, m3, m4, m5 = memory_update(
    uid=bytes.fromhex("0102030405060708090a0b0c0d0e0f"),
    auth_id=MemorySlot.MASTER_ECU_KEY,
    k_auth_id=bytes.fromhex("345a196cf7dd91b99773d5f183661c7b"),
    id_=MemorySlot.KEY_1,
    k_id=bytes.fromhex("28c77534040eb793a8d86cdd82f1692c"),
    c_id=3,
    f_id=ProtectionFlag.NONE | ProtectionFlag.WILDCARD | ProtectionFlag.KEY_USAGE | ProtectionFlag.CMAC_USAGE)
```

### Web

The calculator is available on GitHub Pages. PyPI distributions contain only the library, not the Panel app.

To run the app locally, run this from the repository root:

```bash
uv run --group dev panel serve src/app/main.py
```
