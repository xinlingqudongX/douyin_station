# -*- coding: utf-8 -*-
"""扫描工程里所有 .ts 源文件，收集实际用到的字符，写出字体子集用的字符集。

用法：python collect_chars.py <工程目录> <输出.txt>
"""
import os
import sys


def main():
    root = sys.argv[1]
    out = sys.argv[2]
    chars = set()
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in ('node_modules', '.douyin-interact-bridge-cli', '.git')]
        for name in filenames:
            if not name.endswith('.ts'):
                continue
            path = os.path.join(dirpath, name)
            with open(path, 'r', encoding='utf-8') as fh:
                for ch in fh.read():
                    if ord(ch) >= 0x20:
                        chars.add(ch)
    for code in range(0x20, 0x7F):
        chars.add(chr(code))
    with open(out, 'w', encoding='utf-8') as fh:
        fh.write(''.join(sorted(chars)))
    print('字符集 %d 个字符 -> %s' % (len(chars), out))


if __name__ == '__main__':
    main()
