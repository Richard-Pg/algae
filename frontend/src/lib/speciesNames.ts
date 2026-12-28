/**
 * Other names people search for: Chinese genus names, English common names and
 * former scientific names. Search only; nothing here is shown as a fact.
 */
const RAW = `
Microcystis: 微囊藻|铜绿微囊藻
Anabaena: 鱼腥藻
Dolichospermum: 长孢藻|鱼腥藻|anabaena
Aphanizomenon: 束丝藻
Cylindrospermopsis: 拟柱孢藻
Raphidiopsis: 尖头藻|拟柱孢藻|cylindrospermopsis
Planktothrix: 浮丝藻
Oscillatoria: 颤藻
Lyngbya: 鞘丝藻|mermaid's hair|fireweed
Nostoc: 念珠藻|发菜|地木耳|葛仙米|star jelly|witch's butter
Nodularia: 节球藻
Spirulina: 螺旋藻
Arthrospira: 节旋藻|螺旋藻|spirulina
Limnospira: 螺旋藻|spirulina
Synechococcus: 聚球藻
Synechocystis: 集胞藻
Chroococcus: 色球藻
Merismopedia: 平裂藻
Phormidium: 席藻
Pseudanabaena: 假鱼腥藻
Microcoleus: 微鞘藻
Calothrix: 眉藻
Rivularia: 胶须藻
Gloeotrichia: 胶刺藻
Gloeocapsa: 粘球藻
Aphanocapsa: 隐球藻
Aphanothece: 隐杆藻
Trichodesmium: 束毛藻|sea sawdust
Leptolyngbya: 细鞘丝藻
Cylindrospermum: 筒孢藻
Scytonema: 伪枝藻
Tolypothrix: 单歧藻
Stigonema: 真枝藻
Fischerella: 飞氏藻
Coelosphaerium: 腔球藻
Woronichinia: 乌龙藻
Gomphosphaeria: 束球藻
Limnothrix: 泽丝藻
Navicula: 舟形藻
Nitzschia: 菱形藻
Pseudo-nitzschia: 拟菱形藻
Cyclotella: 小环藻
Melosira: 直链藻
Aulacoseira: 沟链藻|直链藻
Asterionella: 星杆藻|star diatom
Fragilaria: 脆杆藻
Synedra: 针杆藻
Ulnaria: 针杆藻|synedra
Tabellaria: 平板藻
Diatoma: 等片藻
Cymbella: 桥弯藻
Gomphonema: 异极藻
Cocconeis: 卵形藻
Achnanthes: 曲壳藻
Achnanthidium: 曲壳藻
Pinnularia: 羽纹藻
Surirella: 双菱藻
Cymatopleura: 波缘藻
Gyrosigma: 布纹藻
Pleurosigma: 斜纹藻
Skeletonema: 骨条藻
Chaetoceros: 角毛藻
Thalassiosira: 海链藻
Coscinodiscus: 圆筛藻
Rhizosolenia: 根管藻
Phaeodactylum: 褐指藻|三角褐指藻
Ditylum: 双尾藻
Biddulphia: 盒形藻
Eucampia: 弯角藻
Epithemia: 窗纹藻
Rhopalodia: 棒杆藻
Eunotia: 短缝藻
Amphora: 双眉藻
Stauroneis: 辐节藻
Diploneis: 双壁藻
Didymosphenia: 双楔藻|didymo|rock snot
Stephanodiscus: 冠盘藻
Licmophora: 楔形藻
Thalassionema: 海线藻
Leptocylindrus: 细柱藻
Bacillaria: 棍形藻
Cylindrotheca: 柱鞘藻
Hantzschia: 菱板藻
Meridion: 扇形藻
Caloneis: 美壁藻
Neidium: 长篦藻
Frustulia: 肋缝藻
Mastogloia: 胸隔藻
Triceratium: 三角藻
Chlorella: 小球藻
Scenedesmus: 栅藻
Desmodesmus: 链带藻|栅藻|scenedesmus
Tetradesmus: 栅藻|scenedesmus
Pediastrum: 盘星藻
Volvox: 团藻
Eudorina: 空球藻
Pandorina: 实球藻
Gonium: 盘藻
Pleodorina: 杂球藻
Chlamydomonas: 衣藻|snow algae|watermelon snow
Haematococcus: 雨生红球藻|红球藻
Dunaliella: 杜氏藻|盐藻
Spirogyra: 水绵|water silk|pond scum|mermaid's tresses
Zygnema: 双星藻
Mougeotia: 转板藻
Cladophora: 刚毛藻|blanket weed
Ulothrix: 丝藻
Oedogonium: 鞘藻
Closterium: 新月藻
Cosmarium: 鼓藻
Staurastrum: 角星鼓藻
Micrasterias: 微星鼓藻
Euastrum: 凹顶鼓藻
Hydrodictyon: 水网藻|water net
Ankistrodesmus: 纤维藻
Selenastrum: 月牙藻
Raphidocelis: 羊角月牙藻|selenastrum capricornutum
Kirchneriella: 蹄形藻
Oocystis: 卵囊藻
Coelastrum: 空星藻
Crucigenia: 十字藻
Tetraedron: 四角藻
Dictyosphaerium: 胶网藻
Actinastrum: 集星藻
Golenkinia: 多芒藻
Micractinium: 微芒藻
Schroederia: 弓形藻
Ulva: 石莼|浒苔|sea lettuce|gutweed|enteromorpha
Caulerpa: 蕨藻|海葡萄|sea grapes
Codium: 松藻|dead man's fingers
Chara: 轮藻|stonewort|muskgrass
Nitella: 丽藻|stonewort
Nitellopsis: starry stonewort
Trentepohlia: 橘色藻
Tetraselmis: 扁藻
Pyramimonas: 塔胞藻
Klebsormidium: 克里藻
Stigeoclonium: 毛枝藻
Draparnaldia: 竹枝藻
Acetabularia: 伞藻|mermaid's wineglass
Halimeda: 仙掌藻
Monostroma: 礁膜
Prasiola: 溪菜
Botryococcus: 葡萄藻|布朗葡萄藻
Chaetomorpha: 硬毛藻
Rhizoclonium: 根枝藻
Pithophora: 黑孢藻|horsehair algae
Bryopsis: 羽藻
Valonia: 法囊藻|bubble algae|sailor's eyeball
Euglena: 裸藻|眼虫
Phacus: 扁裸藻
Trachelomonas: 囊裸藻
Lepocinclis: 鳞孔藻
Strombomonas: 陀螺藻
Alexandrium: 亚历山大藻
Karenia: 凯伦藻|florida red tide
Karlodinium: 卡罗藻
Gymnodinium: 裸甲藻
Noctiluca: 夜光藻|sea sparkle
Prorocentrum: 原甲藻
Dinophysis: 鳍藻
Ceratium: 角藻
Tripos: 角藻|ceratium
Peridinium: 多甲藻
Peridiniopsis: 拟多甲藻
Protoperidinium: 原多甲藻
Scrippsiella: 斯克里普藻|斯氏藻
Gonyaulax: 膝沟藻
Lingulodinium: 舌甲藻|gonyaulax polyedra
Gambierdiscus: 冈比亚藻
Ostreopsis: 蛎甲藻
Symbiodinium: 虫黄藻|共生藻|zooxanthellae
Akashiwo: 赤潮藻|血红哈卡藻
Margalefidinium: 旋沟藻|cochlodinium
Heterocapsa: 异帽藻
Gyrodinium: 环沟藻
Polykrikos: 多沟藻
Amphidinium: 前沟藻
Heterosigma: 异弯藻
Chattonella: 卡盾藻
Phaeocystis: 棕囊藻|sea foam
Prymnesium: 三毛金藻|小三毛金藻|golden alga
Emiliania: 颗石藻|coccolithophore
Gephyrocapsa: 颗石藻|coccolithophore|emiliania
Coccolithus: 颗石藻|coccolithophore
Isochrysis: 等鞭金藻
Dinobryon: 锥囊藻
Synura: 黄群藻
Mallomonas: 鱼鳞藻
Cryptomonas: 隐藻
Chroomonas: 蓝隐藻
Rhodomonas: 红胞藻
Vaucheria: 无隔藻|water felt
Tribonema: 黄丝藻
Nannochloropsis: 微拟球藻
Ochromonas: 棕鞭藻
Aureococcus: 抑食金球藻
Dictyocha: 硅鞭藻|silicoflagellate
Saccharina: 海带|kombu|sugar kelp|kelp
Laminaria: 海带|kelp|oarweed
Undaria: 裙带菜|wakame
Macrocystis: 巨藻|giant kelp
Nereocystis: 海囊藻|bull kelp
Durvillaea: southern bull kelp
Ecklonia: 昆布|kelp
Egregia: feather boa kelp
Alaria: 翅藻|winged kelp|dabberlocks
Postelsia: sea palm
Himanthalia: sea spaghetti|thongweed
Pelvetia: channelled wrack
Sargassum: 马尾藻|gulfweed
Fucus: 墨角藻|bladderwrack|rockweed|wrack
Ascophyllum: 泡叶藻|knotted wrack|rockweed
Porphyra: 紫菜|nori|laver
Pyropia: 紫菜|nori|laver
Neopyropia: 紫菜|nori|laver
Gracilaria: 江蓠|ogonori
Gelidium: 石花菜|agar
Eucheuma: 麒麟菜
Kappaphycus: 卡帕藻
Chondrus: 角叉菜|irish moss|carrageen
Palmaria: 掌状红皮藻|dulse
Corallina: 珊瑚藻|coralline algae
Padina: 团扇藻|peacock's tail
Dictyota: 网地藻
Ectocarpus: 水云
Scytosiphon: 萱藻
Colpomenia: 囊藻|oyster thief
Turbinaria: 喇叭藻
Hypnea: 沙菜
Laurencia: 凹顶藻
Grateloupia: 蜈蚣藻
Asparagopsis: 海门冬
Polysiphonia: 多管藻
Ceramium: 仙菜
Bangia: 红毛菜
Porphyridium: 紫球藻
Batrachospermum: 串珠藻
Hildenbrandia: 胭脂藻
`;

export const OTHER_NAMES: Record<string, string[]> = Object.fromEntries(
  RAW.trim()
    .split("\n")
    .map((line) => {
      const [genus, names] = line.split(": ");
      return [genus, names.split("|")];
    }),
);

/** Shown first in the library: genera people most often meet or need to rule out. */
export const COMMON_GENERA = (
  "Microcystis Dolichospermum Aphanizomenon Planktothrix Karenia Alexandrium Pseudo-nitzschia Anabaena Spirogyra Oscillatoria " +
  "Navicula Euglena Chlorella Scenedesmus Volvox Pediastrum Cladophora Ceratium Asterionella Nodularia Dinophysis Raphidiopsis " +
  "Cyclotella Fragilaria Nitzschia Chaetoceros Skeletonema Closterium Cosmarium Chlamydomonas Nostoc Lyngbya Noctiluca " +
  "Prorocentrum Gymnodinium Ulva Sargassum Melosira Aulacoseira Staurastrum Micrasterias Cryptomonas Peridinium Phormidium"
).split(" ");
