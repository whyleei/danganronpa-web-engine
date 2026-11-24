"""Read-only, bounded CPK/UTF inventory probe; not a production extractor.

Only unencrypted UTF tables are supported. No archive members are extracted.
Format cross-check: https://github.com/the4chancup/pes-file-tools/blob/master/lib/pes_file_tools/cpk.py
"""
import argparse
import collections
import json
import struct
from pathlib import Path


def table(fp, offset):
    fp.seek(offset)
    outer = fp.read(16)
    if len(outer) != 16:
        raise ValueError('Truncated packet')
    size = struct.unpack_from('<Q', outer, 8)[0]
    if not 32 <= size <= 32 * 1024 * 1024:
        raise ValueError('Table size exceeds research bound')
    data = fp.read(size)
    if len(data) != size or data[:4] != b'@UTF':
        raise ValueError('Expected complete plaintext UTF table')
    total, rows, strings, binary, name, cols, stride, count = struct.unpack_from('>IIIIIHHI', data, 4)
    rows += 8
    strings += 8
    binary += 8
    if total + 8 > len(data) or rows + stride * count > len(data):
        raise ValueError('Table bounds invalid')

    def string(index):
        start = strings + index
        if not strings <= start < binary:
            raise ValueError('String offset out of bounds')
        end = data.index(b'\0', start, binary)
        return data[start:end].decode('utf-8', errors='replace')

    formats = {0:'>B', 1:'>b', 2:'>H', 3:'>h', 4:'>I', 5:'>i', 6:'>Q', 7:'>q', 8:'>f', 9:'>d', 10:'>I', 11:'>II'}

    def value(kind, pos):
        fmt = formats[kind]
        values = struct.unpack_from(fmt, data, pos)
        result = values[0] if len(values) == 1 else list(values)
        if kind == 10:
            result = string(result)
        return result, pos + struct.calcsize(fmt)

    schema = []
    pos = 32
    for _ in range(cols):
        flag, name_offset = struct.unpack_from('>BI', data, pos)
        pos += 5
        storage, kind = flag >> 4, flag & 15
        constant = 0
        if storage == 3:
            constant, pos = value(kind, pos)
        elif storage not in (1, 5):
            raise ValueError(f'Unsupported storage {storage}')
        schema.append((string(name_offset), storage, kind, constant))
    records = []
    for row in range(count):
        pos = rows + row * stride
        record = {}
        for key, storage, kind, constant in schema:
            if storage == 5:
                record[key], pos = value(kind, pos)
            else:
                record[key] = constant
        if pos != rows + (row + 1) * stride:
            raise ValueError('Row stride mismatch')
        records.append(record)
    return records


def probe(path):
    with path.open('rb') as fp:
        header = table(fp, 0)[0]
        toc_offset = header.get('TocOffset')
        if not toc_offset:
            raise ValueError('No TOC: this probe does not implement ITOC')
        records = table(fp, toc_offset)
        base = min(header['ContentOffset'], toc_offset)
        extensions = collections.Counter()
        samples = {}
        compressed = 0
        for row in records:
            member = '/'.join(str(row.get(k, '')).strip('/') for k in ('DirName', 'FileName')).strip('/')
            extension = Path(member).suffix.lower() or '<none>'
            extensions[extension] += 1
            start, size = base + row['FileOffset'], row['FileSize']
            if not (0 <= start <= start + size <= path.stat().st_size):
                raise ValueError(f'Member range invalid: {member}')
            compressed += int(size != row.get('ExtractSize', size))
            if len(samples.setdefault(extension, [])) < 3:
                fp.seek(start)
                magic = fp.read(min(size, 32))
                samples[extension].append({'name':member, 'offset':start, 'stored_size':size, 'extract_size':row.get('ExtractSize'), 'head_hex':magic.hex()})
        return {'path':str(path), 'size':path.stat().st_size, 'header':header, 'toc_count':len(records), 'header_count_matches':header.get('Files') == len(records), 'size_difference_count':compressed, 'extensions':dict(extensions.most_common()), 'samples':samples, 'limitations':'TOC inventory and range bounds only; no decompression or full payload validation; filename extensions do not prove format.'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('roots', nargs='+', type=Path)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    results = []
    for root in args.roots:
        for path in sorted(root.rglob('*.cpk')):
            try:
                results.append(probe(path))
            except Exception as exc:
                results.append({'path':str(path), 'error':str(exc)})
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding='utf-8')
    for item in results:
        print(json.dumps({k:v for k,v in item.items() if k not in ('header','samples')}, ensure_ascii=False))
