// Coordinates are PDF points on the source spreads. Everything shown in the
// inspector is read from the imported file, including the chart data values.
const table = (title, box, columns, options = {}) => ({title, kind: "table", box, columns, ...options});
const kpi = (title, box, minimum = 17) => ({title, kind: "kpi", box, minimum});

export const profiles = {
  ad640d6387519d9122e4b3b3008e9cc6b243ae744c94484cdd2c60ef0a5ded4c: {
    title: "Pylontech · ESG Report",
    pages: {
      10: [
        table("经济绩效", [84, 148, 442, 219], [322, 415]),
        table("研发与创新", [84, 388, 442, 197], [322, 520]),
        table("公司治理", [84, 640, 442, 111], [280, 523]),
        table("商业道德", [665, 54, 442, 215], [920, 1107]),
        table("信息安全", [665, 284, 442, 120], [920, 1107]),
        table("碳排放绩效", [665, 474, 442, 273], [993, 1108]),
      ],
      11: [
        table("废弃物排放", [84, 65, 442, 122], [348, 524]),
        table("能源消耗", [84, 207, 442, 142], [348, 524]),
        table("用工结构", [84, 411, 442, 342], [367, 524]),
        table("员工培训", [665, 65, 442, 205], [936, 1107]),
        table("员工产假与陪产假", [665, 278, 442, 260], [936, 1107]),
        table("职业健康与安全", [665, 553, 442, 199], [936, 1107]),
      ],
      16: [{title: "实质性议题矩阵", kind: "scatter", box: [112, 102, 394, 319],
        axes: [118, 111, 374, 312], radius: 7.72,
        groups: ["#48c5bf", "#e9c248", "#0960ad"],
        groupIds: [[1, 2, 3, 4, 5, 6, 7], [8, 9, 10, 11, 12, 13, 14], [15, 16, 17, 18, 19, 20, 21]],
      }],
      33: [
        table("温室气体排放明细", [84, 418, 445, 367], [320, 526], {includePercent: true}),
        {title: "温室气体排放范围占比", kind: "donut", box: [666, 101, 444, 205],
          positions: [[915, 97], [985, 140], [683, 206]], percent: [[963, 121], [1031, 165], [729, 230]],
          colors: ["#6db92f", "#e9c248", "#2d76b2"], ring: [886.1, 218.2, 84.8, 20], unit: "tCO₂"},
      ],
      39: [
        kpi("员工总数与构成", [84, 107, 446, 152], 20),
        {title: "员工专业构成", kind: "bars", box: [82, 282, 444, 179], start: 189, end: 498, ys: [357, 385, 413], axisY: 454},
        {title: "员工性别构成", kind: "bars", box: [666, 120, 443, 158], start: 768, end: 1080, ys: [192, 228], axisY: 270},
        {title: "员工民族构成", kind: "bars", box: [666, 312, 443, 158], start: 768, end: 1080, ys: [384, 419], axisY: 461},
        {title: "员工学历构成", kind: "bars", box: [82, 508, 444, 185], start: 189, end: 498, ys: [583, 612, 640], axisY: 680},
        {title: "员工年龄构成", kind: "bars", box: [666, 508, 443, 185], start: 768, end: 1080, ys: [583, 612, 640], axisY: 680},
      ],
    },
  },
  d49a7a5b43d20b70a9ef21ddf3c6f7efcb8a9168a8876e4487680fdb5651a4fd: {
    title: "中国能建 · 2023 社会责任报告",
    pages: {
      5: [kpi("行业排名", [726, 202, 354, 327], 18)],
      15: [kpi("绿色生产进展", [309, 174, 238, 302])],
      34: [
        {title: "营业收入", kind: "trend", box: [57, 296, 220, 185], xs: [84, 167, 250], unit: "亿元"},
        {title: "利润总额", kind: "trend", box: [317, 296, 220, 185], xs: [345, 428, 511], unit: "亿元"},
        {title: "净利润", kind: "trend", box: [57, 543, 220, 185], xs: [84, 167, 250], unit: "亿元"},
        {title: "新签合同额", kind: "trend", box: [317, 543, 220, 185], xs: [345, 428, 511], unit: "亿元"},
      ],
      39: [kpi("质量与工程获奖", [1015, 142, 112, 498])],
      41: [kpi("员工培训投入", [403, 150, 111, 184])],
      48: [table("五年责任绩效", [55, 144, 501, 598], [247, 554], {years: [2023, 2022, 2021, 2020, 2019], centers: [277, 337, 397, 456, 516]})],
    },
  },
};

export const demoProfile = {
  title: "Fieldwork · 2025 可持续发展报告",
  pages: {
    2: [table("资源与排放绩效", [48, 242, 823, 250], [449, 870], {years: [2025, 2024, 2023]})],
    3: [table("员工与培训指标", [48, 242, 823, 123], [449, 870], {years: [2025, 2024, 2023]})],
  },
};

export const kinds = {
  table: "数据表", kpi: "指标组", bars: "柱形图", trend: "趋势图",
  donut: "环形图", scatter: "议题矩阵", field: "页面字段",
};
