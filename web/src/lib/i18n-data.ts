import type { Locale } from './i18n'

const DOMAIN_MAP: Record<string, { zhCompact: string; enFull: string; enCompact: string }> = {
  '计算机体系结构/并行与分布计算/存储系统': {
    zhCompact: '体系结构/并行/存储',
    enFull: 'Computer Architecture / Parallel & Distributed / Storage',
    enCompact: 'Arch / Parallel / Storage',
  },
  '计算机网络': {
    zhCompact: '计算机网络',
    enFull: 'Computer Networks',
    enCompact: 'Networks',
  },
  '网络与信息安全': {
    zhCompact: '网络与信息安全',
    enFull: 'Network & Information Security',
    enCompact: 'Security',
  },
  '软件工程/系统软件/程序设计语言': {
    zhCompact: '软件工程/系统/语言',
    enFull: 'Software Engineering / Systems / Programming Languages',
    enCompact: 'SE / Systems / PL',
  },
  '数据库/数据挖掘/内容检索': {
    zhCompact: '数据库',
    enFull: 'Databases / Data Mining / Information Retrieval',
    enCompact: 'DB / Data Mining / IR',
  },
  '计算机科学理论': {
    zhCompact: '计算机科学理论',
    enFull: 'Computer Science Theory',
    enCompact: 'CS Theory',
  },
  '计算机图形学与多媒体': {
    zhCompact: '图形/多媒体',
    enFull: 'Computer Graphics & Multimedia',
    enCompact: 'Graphics & Multimedia',
  },
  '人工智能': {
    zhCompact: '人工智能',
    enFull: 'Artificial Intelligence',
    enCompact: 'AI',
  },
  '人机交互与普适计算': {
    zhCompact: '人机交互',
    enFull: 'Human-Computer Interaction & Pervasive Computing',
    enCompact: 'HCI & Pervasive',
  },
  '交叉/综合/新兴': {
    zhCompact: '交叉/新兴',
    enFull: 'Interdisciplinary / Comprehensive / Emerging',
    enCompact: 'Interdisciplinary',
  },
}

const CAS_MAJOR_MAP: Record<string, string> = {
  '计算机科学': 'Computer Science',
  '工程技术': 'Engineering & Technology',
  '数学': 'Mathematics',
  '医学': 'Medicine',
  '地球科学': 'Geosciences',
  '地学': 'Geosciences',
  '心理学': 'Psychology',
  '教育学': 'Education',
  '物理与天体物理': 'Physics & Astrophysics',
  '物理': 'Physics & Astrophysics',
  '生物学': 'Biology',
  '生物': 'Biology',
  '社会学': 'Sociology',
  '管理学': 'Management',
}

const CAS_SUB_MAP: Record<string, string> = {
  '人体工程学': 'ERGONOMICS',
  '人文科学': 'HUMANITIES, MULTIDISCIPLINARY',
  '人类学': 'ANTHROPOLOGY',
  '仪器仪表': 'INSTRUMENTS & INSTRUMENTATION',
  '光学': 'OPTICS',
  '化学：综合': 'CHEMISTRY, MULTIDISCIPLINARY',
  '医学：信息': 'MEDICAL INFORMATICS',
  '卫生保健与服务': 'HEALTH CARE SCIENCES & SERVICES',
  '听力学与言语病理学': 'AUDIOLOGY & SPEECH-LANGUAGE PATHOLOGY',
  '图书情报与档案管理': 'INFORMATION SCIENCE & LIBRARY SCIENCE',
  '地球化学与地球物理': 'GEOCHEMISTRY & GEOPHYSICS',
  '地理学': 'GEOGRAPHY',
  '声学': 'ACOUSTICS',
  '学科教育': 'EDUCATION, SCIENTIFIC DISCIPLINES',
  '工程：制造': 'ENGINEERING, MANUFACTURING',
  '工程：化工': 'ENGINEERING, CHEMICAL',
  '工程：土木': 'ENGINEERING, CIVIL',
  '工程：宇航': 'ENGINEERING, AEROSPACE',
  '工程：工业': 'ENGINEERING, INDUSTRIAL',
  '工程：机械': 'ENGINEERING, MECHANICAL',
  '工程：生物医学': 'ENGINEERING, BIOMEDICAL',
  '工程：电子与电气': 'ENGINEERING, ELECTRICAL & ELECTRONIC',
  '工程：综合': 'ENGINEERING, MULTIDISCIPLINARY',
  '应用数学': 'MATHEMATICS, APPLIED',
  '康复医学': 'REHABILITATION',
  '心理学：实验': 'PSYCHOLOGY, EXPERIMENTAL',
  '心理学：应用': 'PSYCHOLOGY, APPLIED',
  '心理学：数学': 'PSYCHOLOGY, MATHEMATICAL',
  '心理学：综合': 'PSYCHOLOGY, MULTIDISCIPLINARY',
  '成像科学与照相技术': 'IMAGING SCIENCE & PHOTOGRAPHIC TECHNOLOGY',
  '数学': 'MATHEMATICS',
  '数学与计算生物学': 'MATHEMATICAL & COMPUTATIONAL BIOLOGY',
  '数学跨学科应用': 'MATHEMATICS, INTERDISCIPLINARY APPLICATIONS',
  '机器人学': 'ROBOTICS',
  '材料科学：生物材料': 'MATERIALS SCIENCE, BIOMATERIALS',
  '核医学': 'RADIOLOGY, NUCLEAR MEDICINE & MEDICAL IMAGING',
  '法学': 'LAW',
  '物理：应用': 'PHYSICS, APPLIED',
  '生化研究方法': 'BIOCHEMICAL RESEARCH METHODS',
  '生物工程与应用微生物': 'BIOTECHNOLOGY & APPLIED MICROBIOLOGY',
  '电信学': 'TELECOMMUNICATIONS',
  '社会学': 'SOCIOLOGY',
  '社会科学：数理方法': 'SOCIAL SCIENCES, MATHEMATICAL METHODS',
  '神经科学': 'NEUROSCIENCES',
  '管理学': 'MANAGEMENT',
  '纳米科技': 'NANOSCIENCE & NANOTECHNOLOGY',
  '统计学与概率论': 'STATISTICS & PROBABILITY',
  '综合性期刊': 'MULTIDISCIPLINARY SCIENCES',
  '自动化与控制系统': 'AUTOMATION & CONTROL SYSTEMS',
  '自然地理': 'GEOGRAPHY, PHYSICAL',
  '计算机：人工智能': 'COMPUTER SCIENCE, ARTIFICIAL INTELLIGENCE',
  '计算机：信息系统': 'COMPUTER SCIENCE, INFORMATION SYSTEMS',
  '计算机：控制论': 'COMPUTER SCIENCE, CYBERNETICS',
  '计算机：理论方法': 'COMPUTER SCIENCE, THEORY & METHODS',
  '计算机：硬件': 'COMPUTER SCIENCE, HARDWARE & ARCHITECTURE',
  '计算机：跨学科应用': 'COMPUTER SCIENCE, INTERDISCIPLINARY APPLICATIONS',
  '计算机：软件工程': 'COMPUTER SCIENCE, SOFTWARE ENGINEERING',
  '语言与语言学': 'LANGUAGE & LINGUISTICS',
  '语言学': 'LINGUISTICS',
  '运筹学与管理科学': 'OPERATIONS RESEARCH & MANAGEMENT SCIENCE',
  '运输科技': 'TRANSPORTATION SCIENCE & TECHNOLOGY',
  '逻辑学': 'LOGIC',
  '遥感': 'REMOTE SENSING',
  '量子科技': 'QUANTUM SCIENCE & TECHNOLOGY',
  '音乐': 'MUSIC',
}

const SUBMISSION_STATUS_EN: Record<string, string> = {
  '待投稿': 'Planned',
  '已投稿': 'Submitted',
  '审稿中': 'Under Review',
  '返修': 'Revision',
  '录用': 'Accepted',
  '拒稿': 'Rejected',
}

const DIFFICULTY_EN: Record<string, string> = {
  '容易': 'Easy',
  '较易': 'Relatively Easy',
  '一般': 'Moderate',
  '较难': 'Challenging',
  '很难': 'Very Hard',
  '约稿形式': 'By Invitation',
}

export function formatDomain(domain: string, locale: Locale, compact = false): string {
  const mapped = DOMAIN_MAP[domain]
  if (!mapped) return domain
  if (locale === 'zh') return compact ? mapped.zhCompact : domain
  return compact ? mapped.enCompact : mapped.enFull
}

export function formatZoneNumber(zone: string, locale: Locale): string {
  const n = zone.match(/([1-4])/)?.[1]
  if (!n) return zone
  if (locale === 'zh') return `${n}区`
  return `Zone ${n}`
}

export function formatZoneBadgeLabel(
  zone: string,
  variant: 'cas' | 'xinrui' | 'jcr' | 'subject_jcr',
  locale: Locale,
  short = false,
): string {
  const n = zone.match(/([1-4])/)?.[1]
  if (variant === 'jcr') {
    if (!n) return zone
    if (short) return `JCR Q${n}`
    return locale === 'en' ? `Best JCR Q${n}` : `最高 JCR Q${n}`
  }
  if (variant === 'subject_jcr') {
    const q = n ? `Q${n}` : zone
    return locale === 'en' ? `Subject ${q}` : `所选学科 ${q}`
  }
  const tier = formatZoneNumber(zone, locale)
  if (short) return tier
  if (variant === 'cas') return locale === 'en' ? `CAS ${tier}` : `中科院 ${tier}`
  return locale === 'en' ? `Xinrui ${tier}` : `新锐 ${tier}`
}

export function formatCASCategory(category: string | null | undefined, locale: Locale): string {
  if (!category) return ''
  const trimmed = category.trim()
  if (locale === 'zh') return trimmed
  if (CAS_MAJOR_MAP[trimmed]) return CAS_MAJOR_MAP[trimmed]
  if (CAS_SUB_MAP[trimmed]) return CAS_SUB_MAP[trimmed]
  // Strip trailing Chinese gloss from official bilingual CAS subcategory names:
  // e.g. "COMPUTER SCIENCE, THEORY & METHODS 计算机：理论方法"
  const bilingual = trimmed.match(/^([A-Z0-9, &/\-().]+?)\s+[^\x20-\x7E].*$/)
  if (bilingual) return bilingual[1].trim()
  return trimmed
}

export function formatCiteScoreCategory(category: string, locale: Locale): string {
  if (locale === 'zh') return category
  const match = category.match(/^大类[：:]\s*(.+?)\s+小类[：:]\s*(.+)$/)
  if (match) return `Major: ${match[1].trim()} · Sub: ${match[2].trim()}`
  return category.replace(/大类[：:]\s*/g, 'Major: ').replace(/小类[：:]\s*/g, 'Sub: ')
}

export function formatSubmissionStatus(status: string, locale: Locale): string {
  if (locale === 'zh') return status
  return SUBMISSION_STATUS_EN[status] || status
}

export function formatDifficulty(value: string, locale: Locale): string {
  if (locale === 'zh' || !value) return value
  return DIFFICULTY_EN[value.trim()] || value
}

export function formatReviewSpeed(raw: string | null | undefined, locale: Locale): string | null {
  if (!raw) return null
  if (locale === 'zh') return raw
  let out = raw.trim()
  out = out
    .replace(/期刊官网数据\s*[：:]\s*平均\s*/g, 'Official: ')
    .replace(/期刊官网数据\s*[：:]\s*/g, 'Official: ')
    .replace(/平均平均/g, '平均')
  out = out.replace(/来源\s*(.+?)官网\s*[：:]\s*/g, (_, pub: string) => `(${pub.trim()} Official: `)
  const hasOfficialParen = out.includes('Official: ') && out.includes('(')
  out = out
    .replace(/>\s*12\s*周[，,]?\s*或约稿/g, '>12 wks, or invited')
    .replace(/约稿[?？]周期不定/g, 'By invitation / variable')
    .replace(/较慢[,，]\s*/g, 'Slow, ')
    .replace(/偏慢[,，]\s*/g, 'Slightly slow, ')
    .replace(/一般[,，]\s*/g, 'Moderate, ')
    .replace(/较快[,，]\s*/g, 'Fast, ')
    .replace(/平均\s*([0-9.]+)\s*个?月/g, 'Avg. $1 mos')
    .replace(/平均\s*([0-9.]+)\s*周/g, 'Avg. $1 wks')
    .replace(/([0-9]+(?:\.[0-9]+)?(?:\s*[-~–]\s*[0-9]+(?:\.[0-9]+)?)?)\s*周/g, '$1 wks')
    .replace(/([0-9]+(?:\.[0-9]+)?(?:\s*[-~–]\s*[0-9]+(?:\.[0-9]+)?)?)\s*个?月/g, '$1 mos')
  if (hasOfficialParen && !out.endsWith(')')) out += ')'
  return out
}

const EDITION_ORDINALS: Record<string, string> = {
  '一': '1st', '1': '1st',
  '二': '2nd', '2': '2nd',
  '三': '3rd', '3': '3rd',
  '四': '4th', '4': '4th',
  '五': '5th', '5': '5th',
  '六': '6th', '6': '6th',
  '七': '7th', '7': '7th',
  '八': '8th', '8': '8th',
  '九': '9th', '9': '9th',
  '十': '10th', '10': '10th',
}

export function formatCatalogEdition(edition: string, locale: Locale, short = false): string {
  if (locale === 'zh' || !edition) return edition
  const match = edition.trim().match(/^第([一二三四五六七八九十\d]+)版$/)
  if (match && EDITION_ORDINALS[match[1]]) {
    return `${EDITION_ORDINALS[match[1]]} ${short ? 'Ed.' : 'Edition'}`
  }
  return edition
}

export function formatFormerName(text: string | null | undefined, locale: Locale): string {
  if (!text) return ''
  if (locale === 'zh') return text
  return text.replace(/\s*[（(]\s*原\s*([^）)]+?)\s*[）)]/g, ' (formerly $1)').trimStart()
}

const PUBLISHER_REPLACEMENTS: [string, string][] = [
  ['中国科学院信息工程研究所', 'IIE, CAS'],
  ['中国科技出版社', 'China Science & Technology Press'],
  ['北京航空航天大学', 'Beihang University'],
  ['浙江大学出版社', 'Zhejiang University Press'],
  ['清华大学出版社', 'Tsinghua University Press'],
  ['科学出版社', 'Science Press'],
]

export function formatPublisher(raw: string | null | undefined, locale: Locale): string {
  if (!raw) return ''
  if (locale === 'zh') return raw
  let out = formatFormerName(raw, locale)
  for (const [zh, en] of PUBLISHER_REPLACEMENTS) {
    out = out.replaceAll(zh, en)
  }
  return out
}

const UPPER_KEEP = new Set(['USA', 'UK', 'UAE'])
const LOWER_WORDS = new Set(['and', 'of', 'the'])

export function formatCountry(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (/^PEOPLES R CHINA$/i.test(trimmed)) return 'China'
  if (/^[A-Z\s&,-]+$/.test(trimmed)) {
    return trimmed
      .split(/\s+/)
      .map((word, idx) => {
        if (UPPER_KEEP.has(word)) return word
        const lower = word.toLowerCase()
        if (idx > 0 && LOWER_WORDS.has(lower)) return lower
        return lower.charAt(0).toUpperCase() + lower.slice(1)
      })
      .join(' ')
  }
  return trimmed
}

export function formatResearchArea(raw: string | null | undefined, locale: Locale): string | null {
  if (!raw) return null
  const cleaned = raw.trim().replace(/-+$/, '').trim()
  if (!cleaned) return null
  if (locale === 'zh') return cleaned
  const parts = cleaned.split('-').map(seg => seg.trim()).filter(Boolean)
  return parts.map(seg => CAS_MAJOR_MAP[seg] || CAS_SUB_MAP[seg] || seg).join(' - ')
}
