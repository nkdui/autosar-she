"""Common algorithms use in MemoryUpdate protocol"""

from bitarray import bitarray
from cryptography.hazmat.primitives.ciphers.algorithms import AES128
from cryptography.hazmat.primitives.ciphers.base import Cipher
from cryptography.hazmat.primitives.ciphers.modes import ECB

from autosar_she.const import (
    AES_BLOCK_SIZE_BITS,
    AES_BLOCK_SIZE_BYTES,
    SHE_PADDING_LENGTH_OFFSET_BITS,
    SHE_PADDING_LENGTH_SIZE_BYTES,
)


def _aes_mp(data: bytes) -> bytes:
    """Miyaguchi-Preneel compression function"""
    assert (len(data) % AES_BLOCK_SIZE_BYTES) == 0, (
        "'data' length must divisible by 16 bytes"
    )

    block_count = len(data) // AES_BLOCK_SIZE_BYTES

    out_i = bytes(AES_BLOCK_SIZE_BYTES)
    for i in range(block_count):
        block_i = data[i * AES_BLOCK_SIZE_BYTES: (i + 1) * AES_BLOCK_SIZE_BYTES]
        encrypted_block = Cipher(
            AES128(out_i), ECB()).encryptor().update(block_i)
        out_i = bytes(a ^ b ^ c for a, b, c in zip(
            encrypted_block, block_i, out_i))
    return out_i


def _padding(data: bytes) -> bytes:
    """AUTOSAR-SHE specific padding"""
    data_ba = bitarray()
    data_ba.frombytes(data)
    bit_length = len(data_ba)
    data_ba += bitarray([1])
    k = 0
    while (
        (bit_length + 1 + k) % AES_BLOCK_SIZE_BITS
    ) != SHE_PADDING_LENGTH_OFFSET_BITS:
        k += 1
    data_ba += bitarray(k)
    number_ba = bitarray()
    number_ba.frombytes(bit_length.to_bytes(SHE_PADDING_LENGTH_SIZE_BYTES))
    data_ba += number_ba
    return data_ba.tobytes()


def kdf(key: bytes, const: bytes) -> bytes:
    """AUTOSAR-SHE Key Derive Function"""
    return _aes_mp(_padding(key + const))
