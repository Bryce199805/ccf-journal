export const DOMAINS = [
  { key: '计算机体系结构/并行与分布计算/存储系统', label: '体系结构/并行/存储' },
  { key: '计算机网络', label: '计算机网络' },
  { key: '网络与信息安全', label: '网络与信息安全' },
  { key: '软件工程/系统软件/程序设计语言', label: '软件工程/系统/语言' },
  { key: '数据库/数据挖掘/内容检索', label: '数据库' },
  { key: '计算机科学理论', label: '计算机科学理论' },
  { key: '计算机图形学与多媒体', label: '图形/多媒体' },
  { key: '人工智能', label: '人工智能' },
  { key: '人机交互与普适计算', label: '人机交互' },
  { key: '交叉/综合/新兴', label: '交叉/新兴' },
] as const

export const LEVELS = [
  { key: 'A', label: 'A' },
  { key: 'B', label: 'B' },
  { key: 'C', label: 'C' },
] as const

export const ABBREVIATION_SOURCES = {
  ccf: 'CCF 目录', official: '官方用法', community: '社区惯用', generated: '实词首字母生成',
} as const

export const ZONES = [
  { key: '1区', label: '1区' },
  { key: '2区', label: '2区' },
  { key: '3区', label: '3区' },
  { key: '4区', label: '4区' },
] as const

export const SORT_OPTIONS = [
  { value: '', label: '默认排序' },
  { value: 'impact_factor', label: '影响因子' },
  { value: 'cite_score', label: 'CiteScore' },
  { value: 'h_index', label: 'H-Index' },
  { value: 'article_count', label: '文章数' },
  { value: 'letpub_score', label: 'LetPub' },
] as const

export const SUBMISSION_STATUSES = ['待投稿', '已投稿', '审稿中', '返修', '录用', '拒稿']
