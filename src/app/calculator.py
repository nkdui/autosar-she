from secrets import choice, randbits, token_hex

import panel as pn
import panel.ui as pui

from autosar_she import MemorySlot, ProtectionFlag, memory_update
from autosar_she.const import AES_128_KEY_SIZE_BYTES, COUNTER_SIZE_BITS, UID_SIZE_BYTES


def _result_row(field: pui.StaticText) -> pui.Row:
    label = f"Copy {field.label}"
    copy_button = pui.IconButton(
        icon="content_copy",
        aria_label=label,
        description=label,
        align="center",
        width=44,
        disabled=field.param.value.rx() == "",
    )
    copy_button.js_on_click(
        args={"message": field},
        code="navigator.clipboard.writeText(message.data.value);",
    )
    return pui.Row(field, copy_button)


def _decode_hex(field: pui.TextInput, size: int) -> bytes:
    try:
        decoded = bytes.fromhex(field.value_input or "")
    except ValueError:
        raise ValueError(
            f"{field.label} must be hexadecimal (two digits per byte)."
        ) from None
    if len(decoded) != size:
        raise ValueError(
            f"{field.label} must decode to {size} bytes ({2 * size} hex digits)."
        )
    return decoded


class Calculator(pn.viewable.Viewer):
    def __init__(self):
        super().__init__()
        self._uid = pui.TextInput(
            label="UID", size="small", placeholder="0123456789ABCDEF0123456789ABCD"
        )
        self._counter = pui.IntInput(
            label="Counter", start=0, end=(1 << COUNTER_SIZE_BITS) - 1, value=1, width=200
        )
        self._auth_key = pui.TextInput(
            label="Auth Key", size="small", placeholder="0123456789ABCDEF0123456789ABCDEF"
        )
        self._new_key = pui.TextInput(
            label="New Key", size="small", placeholder="0123456789ABCDEF0123456789ABCDEF"
        )
        self._auth_slot = pui.Select(
            label="Auth Key Slot", options=[slot.name for slot in MemorySlot], width=200
        )
        self._new_slot = pui.Select(
            label="New Key Slot", options=[slot.name for slot in MemorySlot], width=200
        )
        self._flag = pui.MultiPill(
            label="Flag", size="small", options=[flag.name for flag in ProtectionFlag]
        )

        calculate = pui.Button(
            icon="calculate",
            aria_label="Calculate",
            description="Calculate",
            color="primary",
            width=200,
        )
        randomize = pui.Button(
            icon="casino",
            aria_label="Randomize",
            description="Randomize",
            variant="outlined",
            width=200,
        )
        self._calc_error = pui.Alert(severity="error", visible=False)
        self._result_fields = tuple(
            pui.StaticText(
                label=f"M{number}",
                value="",
                sx={
                    "& .MuiTypography-root": {
                        "overflowWrap": "anywhere", "userSelect": "text"
                    }
                },
            )
            for number in range(1, 6)
        )

        calculate.on_click(self._calculate)
        randomize.on_click(self._randomize)
        self._layout = pui.Column(
            self._uid,
            pui.Row(self._counter, self._flag),
            pui.Row(self._auth_slot, self._auth_key),
            pui.Row(self._new_slot, self._new_key),
            pui.FlexBox(calculate, randomize, justify_content="center"),
            self._calc_error,
            *(_result_row(field) for field in self._result_fields),
        )

    def __panel__(self) -> pui.Column:
        return self._layout

    def _calculate(self, _event=None):
        try:
            uid_bytes = _decode_hex(self._uid, UID_SIZE_BYTES)
            auth_key_bytes = _decode_hex(
                self._auth_key, AES_128_KEY_SIZE_BYTES)
            new_key_bytes = _decode_hex(self._new_key, AES_128_KEY_SIZE_BYTES)
            counter_value = self._counter.value
            if counter_value is None:
                raise ValueError("Counter is required.")
        except ValueError as exc:
            messages = None
            error_message = str(exc)
        else:
            flags = ProtectionFlag.NONE
            for name in self._flag.value:
                flags |= ProtectionFlag[name]
            messages = memory_update(
                uid_bytes,
                MemorySlot[self._auth_slot.value],
                auth_key_bytes,
                MemorySlot[self._new_slot.value],
                new_key_bytes,
                counter_value,
                flags,
            )
            error_message = ""

        with pn.io.hold():
            self._calc_error.object = error_message
            self._calc_error.visible = bool(error_message)
            if messages is None:
                for field in self._result_fields:
                    field.value = ""
            else:
                for field, message in zip(self._result_fields, messages, strict=True):
                    field.value = message.hex().upper()

    def _randomize(self, _event):
        flag_mask = randbits(len(self._flag.options))
        with pn.io.hold():
            self._uid.value = token_hex(UID_SIZE_BYTES).upper()
            self._auth_key.value = token_hex(AES_128_KEY_SIZE_BYTES).upper()
            self._new_key.value = token_hex(AES_128_KEY_SIZE_BYTES).upper()
            self._counter.value = randbits(COUNTER_SIZE_BITS)
            self._auth_slot.value = choice(self._auth_slot.options)
            self._new_slot.value = choice(self._new_slot.options)
            self._flag.value = [
                name for i, name in enumerate(self._flag.options) if flag_mask & (1 << i)
            ]
            self._calculate()
