# -*- coding: utf-8 -*-
"""从 assets/pokemon/index.json 生成 src 用的宝可梦数据模块（含释义）。

用法：python make_pokemon.py <输出.ts>
"""
import json
import sys

HINTS = {
    1: '背上的种子会随着成长慢慢长大',
    4: '尾巴上的火焰代表它的生命力',
    7: '缩进坚硬的壳里防御力很高',
    12: '扇动翅膀会撒出有毒的粉末',
    15: '尾巴上长着又长又尖的毒针',
    18: '锋利的翅膀能带我飞上高空',
    22: '嘴巴叫声很响常成群一起行动',
    25: '脸颊上的电气袋能储存电力',
    28: '前腿的爪子很锋利能挖洞',
    34: '尾巴上的毒针让它很危险',
    38: '九条尾巴上的火焰永远不会熄灭',
    45: '草原上会跳起舞来的大花',
    59: '跑得极快像风一样掠过',
    65: '精神力很强能隔空移动物体',
    68: '肌肉强壮能轻松举起巨石',
    76: '全身由岩石构成非常坚硬',
    80: '头顶顶着贝壳在水中游泳',
    82: '三个磁铁紧紧连在一起',
    94: '红色的眼睛会分裂出分身',
    103: '像蛋一样的树会认真思考',
    106: '膝盖弯曲的腿像弹簧一样',
    107: '出拳速度极快能打出连击',
    112: '头上的犀牛角很硬爱打架',
    115: '肚子上的口袋会照顾小宝宝',
    121: '星星形状的身体中心有核心',
    123: '翅膀像刀刃一样锋利',
    124: '厚厚的嘴唇让它擅长亲吻',
    128: '性格很暴躁喜欢和别人打架',
    130: '水属性宝可梦性格非常凶猛',
    131: '背上有壳可以让人骑乘',
    133: '基因不稳定很容易发生进化',
    134: '身体细胞能溶解在水中',
    135: '全身长满了避雷针一样的毛',
    136: '体内的火囊温度非常高',
    142: '从古老化石中复活的翼龙',
    143: '每天大部分时间都在睡觉',
    144: '出现时会让空气结冰',
    145: '常出现在雷电交加的云层',
    146: '翅膀燃烧着醒目的火焰',
    149: '飞行速度极快能绕地球一圈',
    150: '由基因突变创造出的宝可梦',
    151: '像梦一样存在基因不会消失',
}


def main():
    src = sys.argv[1]
    out = sys.argv[2]
    with open(src, 'r', encoding='utf-8') as fh:
        items = json.load(fh)
    lines = [
        '// 宝可梦数据：图鉴编号、名字、图片尺寸和释义。',
        '// 由 tools/make_pokemon.py 从 assets/pokemon/index.json 生成，不要手改。',
        '',
        'export interface Pokemon {',
        '  dex: number;',
        '  name: string;',
        '  w: number;',
        '  h: number;',
        '  hint: string;',
        '}',
        '',
        'export const POKEMON: readonly Pokemon[] = [',
    ]
    for item in items:
        dex = item['dex']
        lines.append(
            "  { dex: %d, name: '%s', w: %d, h: %d, hint: '%s' },"
            % (dex, item['name'], item['w'], item['h'], HINTS[dex])
        )
    lines += [
        '];',
        '',
        '/** 图鉴编号补零成三位，例如 25 -> 025。 */',
        'export function padDex(dex: number): string {',
        "  return (dex < 10 ? '00' : dex < 100 ? '0' : '') + dex;",
        '}',
        '',
    ]
    with open(out, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(lines))
    print('输出 %s: %d 条' % (out, len(items)))


if __name__ == '__main__':
    main()
