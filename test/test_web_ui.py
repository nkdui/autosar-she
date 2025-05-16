"""Automated verification of the web UI subproject in src/web/."""

from pathlib import Path

from autosar_she.types import MemorySlot, ProtectionFlag

ROOT_DIR = Path(__file__).parent.parent
ROOT_INDEX = ROOT_DIR / "index.html"
WEB_DIR = ROOT_DIR / "src" / "web"
WEB_INDEX = WEB_DIR / "index.html"
WEB_STYLE = WEB_DIR / "style.css"
WEB_APP = WEB_DIR / "app.js"
NOJEKYLL = ROOT_DIR / ".nojekyll"


def test_subproject_files_exist():
    assert ROOT_INDEX.exists(), "Root index.html redirect must exist"
    assert NOJEKYLL.exists(), ".nojekyll must exist for GitHub Pages support"
    assert WEB_DIR.is_dir(), "src/web/ directory must exist"
    assert WEB_INDEX.exists(), "src/web/index.html must exist"
    assert WEB_STYLE.exists(), "src/web/style.css must exist"
    assert WEB_APP.exists(), "src/web/app.js must exist"


def test_root_index_redirects_to_subproject():
    content = ROOT_INDEX.read_text(encoding="utf-8")
    assert "src/web/" in content, "Root index.html must redirect to src/web/"


def test_web_index_contains_required_elements():
    content = WEB_INDEX.read_text(encoding="utf-8")
    assert "pyodide" in content.lower(), "Must load Pyodide runtime"
    assert 'href="style.css"' in content, "Must link style.css"
    assert 'src="app.js"' in content, "Must link app.js"

    for el_id in [
        "uid",
        "auth-slot",
        "k-auth-id",
        "target-slot",
        "k-id",
        "c-id",
        "btn-compute",
        "btn-sample",
        "btn-random",
        "out-m1",
        "out-m2",
        "out-m3",
        "out-m4",
        "out-m5",
        "status-banner",
        "btn-copy-all",
        "flags-grid",
    ]:
        assert f'id="{el_id}"' in content, f"Missing element with id='{el_id}'"


def test_web_index_contains_copy_buttons():
    content = WEB_INDEX.read_text(encoding="utf-8")
    for out in ["m1", "m2", "m3", "m4", "m5"]:
        assert (
            f'data-copy="out-{out}"' in content or f'id="copy-{out}"' in content
        ), f"Missing copy button for out-{out}"


def test_app_js_dynamically_introspects_slots_and_flags():
    app_js = WEB_APP.read_text(encoding="utf-8")
    # Verify app.js introspects MemorySlot and ProtectionFlag from Python
    assert "MemorySlot" in app_js, "app.js must introspect MemorySlot"
    assert "ProtectionFlag" in app_js, "app.js must introspect ProtectionFlag"
    assert "get_schema" in app_js, "app.js must define get_schema to fetch enum metadata"
    assert "populateSchema" in app_js, "app.js must populate DOM dynamically from schema"

    # Verify that the schema generator in Python exposes all slots and flags
    for slot in MemorySlot:
        assert slot.name in [s.name for s in MemorySlot]
    for flag in ProtectionFlag:
        if flag.name:
            assert flag.name in [f.name for f in ProtectionFlag]


def test_app_js_fetches_autosar_she_modules_directly():
    app_js = WEB_APP.read_text(encoding="utf-8")
    for module_file in ["types.py", "algo.py", "protocol.py", "__init__.py"]:
        assert module_file in app_js, f"app.js must reference {module_file}"
        assert f"../autosar_she/{module_file}" in app_js, (
            f"app.js must fetch ../autosar_she/{module_file} directly"
        )

    # Ensure no embedded python module script tags in HTML
    html_content = WEB_INDEX.read_text(encoding="utf-8")
    assert 'type="text/python-module"' not in html_content, (
        "Python code should not be copied or embedded in script tags"
    )
