# -*- coding: utf-8 -*-
"""验证 MSP 映射：按编号取精灵，检查主体颜色是否符合预期。"""
import json

import numpy as np
from PIL import Image

SHEET = r"D:\project\douyin_station\MSP_Normal.webp"
MAP = r"D:\project\douyin_station\_template\msp-map.json"
CELL = 112

im = Image.open(SHEET).convert("RGBA")
base = json.load(open(MAP, encoding="utf-8"))["base"]

SAMPLES = [
    ("0001", "妙蛙种子", "青绿"),
    ("0004", "小火龙", "橙"),
    ("0007", "杰尼龟", "蓝"),
    ("0025", "皮卡丘", "黄"),
    ("0065", "胡地", "棕"),
    ("0094", "耿鬼", "紫"),
    ("0130", "暴鲤龙", "蓝"),
    ("0143", "卡比兽", "蓝绿"),
    ("0150", "超梦", "淡紫"),
    ("0151", "雪拉比", "绿"),
]


def sample(num):
    pos = base.get(num)
    if not pos:
        return "NO MAP"
    x, y = pos
    cell = im.crop((-x * CELL, -y * CELL, -x * CELL + CELL, -y * CELL + CELL))
    a = np.asarray(cell).astype(int)
    m = a[:, :, 3] > 128
    if m.sum() == 0:
        return "EMPTY"
    return "px=%5d mean=%s" % (m.sum(), a[:, :, :3][m].mean(axis=0).round(0).tolist())


for num, name, expect in SAMPLES:
    print("#%s %-6s 期望%-4s %s" % (num, name, expect, sample(num)))

print("max dex in map:", max(base.keys()))
