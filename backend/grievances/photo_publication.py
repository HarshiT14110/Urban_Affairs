"""Keep only image data needed to display an Officer-approved public copy."""

from zlib import crc32

from django.core.exceptions import ValidationError


PNG_HEADER = b"\x89PNG\r\n\x1a\n"
PNG_PUBLIC_CHUNKS = {b"IHDR", b"PLTE", b"tRNS", b"IDAT", b"IEND"}
JPEG_FRAME_MARKERS = {0xC0, 0xC1, 0xC2}
JPEG_PUBLIC_MARKERS = JPEG_FRAME_MARKERS | {0xC4, 0xDA, 0xDB, 0xDD}


def _invalid():
    raise ValidationError({"photo_refs": "A selected photo could not be prepared for private Citizen viewing."})


def _png_copy(data):
    if not data.startswith(PNG_HEADER):
        _invalid()
    output = bytearray(PNG_HEADER)
    position = len(PNG_HEADER)
    has_pixels = False
    while position + 12 <= len(data):
        size = int.from_bytes(data[position:position + 4], "big")
        end = position + size + 12
        chunk = data[position + 4:position + 8]
        if end > len(data) or crc32(data[position + 4:end - 4]) != int.from_bytes(data[end - 4:end], "big"):
            _invalid()
        if (position == len(PNG_HEADER)) != (chunk == b"IHDR") or (chunk == b"IHDR" and size != 13):
            _invalid()
        if chunk == b"IDAT":
            has_pixels = has_pixels or size > 0
        if chunk in PNG_PUBLIC_CHUNKS:
            output.extend(data[position:end])
        elif not chunk[0] & 0x20:
            _invalid()  # Unknown critical chunk.
        if chunk == b"IEND":
            if size == 0 and has_pixels and end == len(data):
                return bytes(output)
            _invalid()
        position = end
    _invalid()


def _jpeg_copy(data):
    if not data.startswith(b"\xff\xd8"):
        _invalid()
    output = bytearray(b"\xff\xd8")
    position = 2
    has_frame = has_scan = False
    while position < len(data):
        if data[position] != 0xFF:
            _invalid()
        marker_at = position + 1
        while marker_at < len(data) and data[marker_at] == 0xFF:
            marker_at += 1
        if marker_at >= len(data):
            _invalid()
        marker = data[marker_at]
        if marker == 0xD9:
            if has_frame and has_scan and marker_at + 1 == len(data):
                return bytes(output) + b"\xff\xd9"
            _invalid()
        size = int.from_bytes(data[marker_at + 1:marker_at + 3], "big")
        end = marker_at + 1 + size
        if size < 2 or end > len(data):
            _invalid()
        if marker in JPEG_PUBLIC_MARKERS:
            output.extend(data[marker_at - 1:end])
        elif marker != 0xFE and not 0xE0 <= marker <= 0xEF:
            _invalid()
        if marker in JPEG_FRAME_MARKERS:
            has_frame = True
        if marker != 0xDA:
            position = end
            continue
        has_scan = True
        scan_end = end
        while True:
            scan_end = data.find(b"\xff", scan_end)
            if scan_end < 0 or scan_end + 1 >= len(data):
                _invalid()
            code_at = scan_end + 1
            while code_at < len(data) and data[code_at] == 0xFF:
                code_at += 1
            if code_at < len(data) and (data[code_at] == 0 or 0xD0 <= data[code_at] <= 0xD7):
                scan_end = code_at + 1
                continue
            break
        output.extend(data[end:scan_end])
        position = scan_end
    _invalid()


def citizen_photo_copy(upload):
    data = bytes(upload.content.data)
    if upload.media_type == "image/png":
        return _png_copy(data)
    if upload.media_type == "image/jpeg":
        return _jpeg_copy(data)
    _invalid()
