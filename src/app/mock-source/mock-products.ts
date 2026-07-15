// 本地 mock 来源数据:一批多样化的宠物用品(中文名,含品类关键词),
// 供发现台/产品库/找相似演示。真实环境由抓取的电商/官网产品替代。
export interface MockProduct {
  name: string
  description: string
  price: string
  currency: string
  image: string
}

export const mockProducts: Record<string, MockProduct> = {
  'folding-carrier': {
    name: '折叠透气宠物包',
    description: '通勤可折叠,侧网透气,铝合金支架,适合猫和小型犬出行。',
    price: '259.00', currency: 'CNY', image: '/mock-source/images/folding-carrier.png',
  },
  'washable-cat-bed': {
    name: '可拆洗圆形猫窝',
    description: '软垫可拆洗,防滑底,四季通用,亲肤面料。',
    price: '169.00', currency: 'CNY', image: '/mock-source/images/washable-cat-bed.png',
  },
  'capsule-cat-nest': {
    name: '半封闭太空舱猫窝',
    description: '半封闭舱体带来安全感,可拆洗软垫,北欧家居感。',
    price: '299.00', currency: 'CNY', image: '/mock-source/images/capsule-cat-nest.png',
  },
  'crescent-pet-bed': {
    name: '月牙羊羔绒宠物床',
    description: '月牙造型托颈,羊羔绒保暖,适合冬季。',
    price: '139.00', currency: 'CNY', image: '/mock-source/images/crescent-pet-bed.png',
  },
  'smart-feeder': {
    name: '智能定时喂食器',
    description: 'APP 定时定量,摄像监控,大容量粮仓。',
    price: '399.00', currency: 'CNY', image: '/mock-source/images/smart-feeder.png',
  },
  'water-fountain': {
    name: '静音循环饮水机',
    description: '静音水泵,多重过滤,活水循环,鼓励饮水。',
    price: '199.00', currency: 'CNY', image: '/mock-source/images/water-fountain.png',
  },
  'ceramic-bowl': {
    name: '斜角护颈陶瓷碗',
    description: '15° 斜角护颈,陶瓷易清洁,竹木支架。',
    price: '119.00', currency: 'CNY', image: '/mock-source/images/ceramic-bowl.png',
  },
  'wood-cat-tree': {
    name: '原木双层猫爬架',
    description: '实木框架,剑麻磨爪柱,双层跳台,可扩展。',
    price: '699.00', currency: 'CNY', image: '/mock-source/images/wood-cat-tree.png',
  },
  'buffer-leash': {
    name: '防暴冲缓冲牵引绳',
    description: '弹性缓冲减震,反光织带,适合中大型犬遛狗。',
    price: '89.00', currency: 'CNY', image: '/mock-source/images/buffer-leash.png',
  },
  'scratch-board': {
    name: '耐抓瓦楞磨爪板',
    description: '高密度瓦楞纸,可翻面耐抓,替换装。',
    price: '49.00', currency: 'CNY', image: '/mock-source/images/scratch-board.png',
  },
}

export const productSlugs = Object.keys(mockProducts)
