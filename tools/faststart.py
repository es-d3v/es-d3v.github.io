"""Move an MP4's index (the moov box) in front of its picture data, so a browser can start playing and skip around
before the whole file has arrived. Windows' transcoder writes the index last.
Usage: python tools/faststart.py file.mp4   (rewrites the file in place)
"""
import struct
import sys


def boxes(data, start, end):
    pos = start
    while pos + 8 <= end:
        size, kind = struct.unpack(">I4s", data[pos:pos + 8])
        head = 8
        if size == 1:
            size, head = struct.unpack(">Q", data[pos + 8:pos + 16])[0], 16
        elif size == 0:
            size = end - pos
        if size < head:
            raise ValueError(f"bad box {kind!r} at {pos}")
        yield kind, pos, size, head
        pos += size


def shift_offsets(moov, start, end, by):
    for kind, pos, size, head in boxes(moov, start, end):
        if kind in (b"trak", b"mdia", b"minf", b"stbl"):
            shift_offsets(moov, pos + head, pos + size, by)
        elif kind in (b"stco", b"co64"):
            n = struct.unpack(">I", moov[pos + head + 4:pos + head + 8])[0]
            fmt, w = (">I", 4) if kind == b"stco" else (">Q", 8)
            for i in range(n):
                o = pos + head + 8 + i * w
                struct.pack_into(fmt, moov, o, struct.unpack(fmt, moov[o:o + w])[0] + by)


def faststart(path):
    data = open(path, "rb").read()
    top = list(boxes(data, 0, len(data)))
    kinds = [b[0] for b in top]
    mi, di = kinds.index(b"moov"), kinds.index(b"mdat")
    if mi < di:
        return False                                      # already in front
    _, mpos, msize, mhead = top[mi]
    moov = bytearray(data[mpos:mpos + msize])
    shift_offsets(moov, mhead, msize, msize)
    out = b"".join(data[p:p + s] for _, p, s, _ in top[:di]) + bytes(moov) + b"".join(data[p:p + s] for i, (_, p, s, _) in enumerate(top) if i >= di and i != mi)
    assert len(out) == len(data)
    open(path, "wb").write(out)
    return True


if __name__ == "__main__":
    print("moved" if faststart(sys.argv[1]) else "already in front")
