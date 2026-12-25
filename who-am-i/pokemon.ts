// 宝可梦数据：图鉴编号、名字、图片尺寸和释义。
// 由 tools/make_pokemon.py 从 assets/pokemon/index.json 生成，不要手改。

export interface Pokemon {
  dex: number;
  name: string;
  w: number;
  h: number;
  hint: string;
}

export const POKEMON: readonly Pokemon[] = [
  { dex: 1, name: '妙蛙种子', w: 86, h: 80, hint: '背上的种子会随着成长慢慢长大' },
  { dex: 4, name: '小火龙', w: 82, h: 86, hint: '尾巴上的火焰代表它的生命力' },
  { dex: 7, name: '杰尼龟', w: 83, h: 87, hint: '缩进坚硬的壳里防御力很高' },
  { dex: 12, name: '巴大蝶', w: 98, h: 94, hint: '扇动翅膀会撒出有毒的粉末' },
  { dex: 15, name: '大针蜂', w: 84, h: 98, hint: '尾巴上长着又长又尖的毒针' },
  { dex: 18, name: '大比鸟', w: 101, h: 106, hint: '锋利的翅膀能带我飞上高空' },
  { dex: 22, name: '大嘴雀', w: 95, h: 88, hint: '嘴巴叫声很响常成群一起行动' },
  { dex: 25, name: '皮卡丘', w: 86, h: 88, hint: '脸颊上的电气袋能储存电力' },
  { dex: 28, name: '穿山王', w: 98, h: 95, hint: '前腿的爪子很锋利能挖洞' },
  { dex: 34, name: '尼多王', w: 98, h: 90, hint: '尾巴上的毒针让它很危险' },
  { dex: 38, name: '九尾', w: 98, h: 94, hint: '九条尾巴上的火焰永远不会熄灭' },
  { dex: 45, name: '霸王花', w: 98, h: 89, hint: '草原上会跳起舞来的大花' },
  { dex: 59, name: '风速狗', w: 98, h: 97, hint: '跑得极快像风一样掠过' },
  { dex: 65, name: '胡地', w: 98, h: 92, hint: '精神力很强能隔空移动物体' },
  { dex: 68, name: '怪力', w: 96, h: 98, hint: '肌肉强壮能轻松举起巨石' },
  { dex: 76, name: '隆隆岩', w: 97, h: 89, hint: '全身由岩石构成非常坚硬' },
  { dex: 80, name: '呆壳兽', w: 95, h: 98, hint: '头顶顶着贝壳在水中游泳' },
  { dex: 82, name: '三合一磁怪', w: 98, h: 91, hint: '三个磁铁紧紧连在一起' },
  { dex: 94, name: '耿鬼', w: 96, h: 98, hint: '红色的眼睛会分裂出分身' },
  { dex: 103, name: '椰蛋树', w: 97, h: 97, hint: '像蛋一样的树会认真思考' },
  { dex: 106, name: '飞腿郎', w: 98, h: 86, hint: '膝盖弯曲的腿像弹簧一样' },
  { dex: 107, name: '快拳郎', w: 74, h: 98, hint: '出拳速度极快能打出连击' },
  { dex: 112, name: '钻角犀兽', w: 98, h: 86, hint: '头上的犀牛角很硬爱打架' },
  { dex: 115, name: '袋兽', w: 96, h: 97, hint: '肚子上的口袋会照顾小宝宝' },
  { dex: 121, name: '宝石海星', w: 96, h: 90, hint: '星星形状的身体中心有核心' },
  { dex: 123, name: '飞天螳螂', w: 96, h: 108, hint: '翅膀像刀刃一样锋利' },
  { dex: 124, name: '迷唇姐', w: 97, h: 83, hint: '厚厚的嘴唇让它擅长亲吻' },
  { dex: 128, name: '肯泰罗', w: 96, h: 92, hint: '性格很暴躁喜欢和别人打架' },
  { dex: 130, name: '暴鲤龙', w: 96, h: 108, hint: '水属性宝可梦性格非常凶猛' },
  { dex: 131, name: '拉普拉斯', w: 98, h: 96, hint: '背上有壳可以让人骑乘' },
  { dex: 133, name: '伊布', w: 74, h: 87, hint: '基因不稳定很容易发生进化' },
  { dex: 134, name: '水伊布', w: 91, h: 98, hint: '身体细胞能溶解在水中' },
  { dex: 135, name: '雷伊布', w: 89, h: 98, hint: '全身长满了避雷针一样的毛' },
  { dex: 136, name: '火伊布', w: 98, h: 86, hint: '体内的火囊温度非常高' },
  { dex: 142, name: '化石翼龙', w: 108, h: 68, hint: '从古老化石中复活的翼龙' },
  { dex: 143, name: '卡比兽', w: 108, h: 86, hint: '每天大部分时间都在睡觉' },
  { dex: 144, name: '急冻鸟', w: 93, h: 106, hint: '出现时会让空气结冰' },
  { dex: 145, name: '闪电鸟', w: 108, h: 84, hint: '常出现在雷电交加的云层' },
  { dex: 146, name: '火焰鸟', w: 110, h: 54, hint: '翅膀燃烧着醒目的火焰' },
  { dex: 149, name: '快龙', w: 84, h: 108, hint: '飞行速度极快能绕地球一圈' },
  { dex: 150, name: '超梦', w: 80, h: 98, hint: '由基因突变创造出的宝可梦' },
  { dex: 151, name: '梦幻', w: 87, h: 86, hint: '像梦一样存在基因不会消失' },
];

/** 图鉴编号补零成三位，例如 25 -> 025。 */
export function padDex(dex: number): string {
  return (dex < 10 ? '00' : dex < 100 ? '0' : '') + dex;
}
