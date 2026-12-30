from importlib.metadata import version

import panel as pn
import panel.ui as pui
from calculator import Calculator

app_theme = {
    "light": {
        "shape": {"borderRadius": 12},
    },
}
pn.extension(sizing_mode="stretch_width")
pui.Select.param.visual_size.default = "small"
pui.MultiPill.param.size.default = "small"
pui.IntInput.param.size.default = "small"

pui.Page(
    title="AUTOSAR-SHE",
    theme_config=app_theme,
    header=[pui.Typography(f"v{version('autosar-she')}", variant="caption")],
    main=[Calculator()],
).servable()
