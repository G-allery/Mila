"""Compress embedded PNG textures inside GLB files to mobile-friendly JPEG/WebP
without touching meshes, skeletons, skin weights, morph targets, or animations."""
import io
import json
import struct
import sys
from pathlib import Path
from PIL import Image


def compress_glb(glb_path: Path, quality: int = 84):
    raw = glb_path.read_bytes()
    magic, version, total_len = struct.unpack('<III', raw[:12])
    assert magic == 0x46546C67 and version == 2, f'Not GLB v2: {glb_path}'

    json_len, json_type = struct.unpack('<II', raw[12:20])
    assert json_type == 0x4E4F534A
    gltf = json.loads(raw[20:20 + json_len].decode('utf-8'))

    bin_start = 20 + json_len
    bin_len, bin_type = struct.unpack('<II', raw[bin_start:bin_start + 8])
    assert bin_type == 0x004E4942
    bin_data = bytearray(raw[bin_start + 8:bin_start + 8 + bin_len])

    images = gltf.get('images', [])
    buffer_views = gltf.get('bufferViews', [])
    new_chunks = []
    # Map old image bufferView index -> new (bytes, mime)
    saved_bytes = 0
    replaced_bv = {}

    for idx, img_def in enumerate(images):
        bv_idx = img_def.get('bufferView')
        if bv_idx is None:
            continue
        mime = img_def.get('mimeType', 'image/png')
        if mime != 'image/png':
            continue
        bv = buffer_views[bv_idx]
        offset = bv.get('byteOffset', 0)
        length = bv['byteLength']
        img_bytes = bytes(bin_data[offset:offset + length])

        im = Image.open(io.BytesIO(img_bytes))
        has_alpha = im.mode in ('RGBA', 'LA') or (im.mode == 'P' and 'transparency' in im.info)
        # Skip alpha-cutout textures (like eyelashes) so transparency stays crisp
        if has_alpha:
            alpha_min = im.convert('RGBA').getchannel('A').getextrema()[0]
            if alpha_min < 245:
                continue

        im = im.convert('RGB')
        # Keep 1024px max for mobile sharpness + speed
        if max(im.size) > 1024:
            im.thumbnail((1024, 1024), Image.Resampling.LANCZOS)

        out_buf = io.BytesIO()
        im.save(out_buf, format='JPEG', quality=quality, optimize=True)
        new_bytes = out_buf.getvalue()
        if len(new_bytes) < len(img_bytes):
            replaced_bv[bv_idx] = (new_bytes, 'image/jpeg')
            img_def['mimeType'] = 'image/jpeg'
            saved_bytes += len(img_bytes) - len(new_bytes)

    if not replaced_bv:
        print(f'[COMPRESS] {glb_path.name}: no compressible PNGs found')
        return

    # Rebuild BIN buffer cleanly with 4-byte alignment
    rebuilt = bytearray()
    for bv_idx, bv in enumerate(buffer_views):
        if bv_idx in replaced_bv:
            data_bytes = replaced_bv[bv_idx][0]
        else:
            offset = bv.get('byteOffset', 0)
            data_bytes = bytes(bin_data[offset:offset + bv['byteLength']])
        # Pad to 4 bytes
        while len(rebuilt) % 4 != 0:
            rebuilt.append(0)
        bv['byteOffset'] = len(rebuilt)
        bv['byteLength'] = len(data_bytes)
        rebuilt.extend(data_bytes)

    while len(rebuilt) % 4 != 0:
        rebuilt.append(0)

    gltf['buffers'][0]['byteLength'] = len(rebuilt)
    json_bytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    while len(json_bytes) % 4 != 0:
        json_bytes += b' '

    out_total = 12 + 8 + len(json_bytes) + 8 + len(rebuilt)
    out = bytearray()
    out.extend(struct.pack('<III', 0x46546C67, 2, out_total))
    out.extend(struct.pack('<II', len(json_bytes), 0x4E4F534A))
    out.extend(json_bytes)
    out.extend(struct.pack('<II', len(rebuilt), 0x004E4942))
    out.extend(rebuilt)

    glb_path.write_bytes(out)
    print(
        f'[COMPRESS] {glb_path.name}: {len(raw)/1024/1024:.2f} MB -> {len(out)/1024/1024:.2f} MB '
        f'(saved {saved_bytes/1024/1024:.2f} MB, {len(replaced_bv)} textures optimized)'
    )


if __name__ == '__main__':
    for arg in sys.argv[1:]:
        compress_glb(Path(arg))
