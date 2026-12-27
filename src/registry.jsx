import { tools } from '../lib/tools-config'
import {
  History,
  LayoutGrid,
  Star,
  ContactRound,
  Braces,
  GitCompareArrows,
  Clock3,
  Workflow,
  Table2,
  FileCheck2,
  FlaskConical,
  CodeXml,
  Binary,
  Repeat2,
  Image as ImageIcon,
  Network,
} from 'lucide-react'
import React from 'react'
const Data = React.lazy(() => import('./Data'))
const Time = React.lazy(() => import('./Time'))
const JsonTool = React.lazy(() => import('./JsonTool'))
const Tables = React.lazy(() => import('./Tables'))
const Mock = React.lazy(() => import('./Mock'))
const pages = {
  data: [
    '测试资料生成',
    '数据准备',
    Data,
    '按国家和模板生成合成资料。选中记录可复制地址、导出批次或连同规则交给 Schema 校验。',
  ],
  time: ['时间边界', '数据准备', Time, '输入带偏移的时间或时间戳，检查边界前后。试试纽约夏令时切换。'],
  format: ['JSON 格式化', '检查与对比', JsonTool, '选择缩进或压缩，结果可继续校验、对比。仅调整空白。'],
  schema: [
    'Schema 校验',
    '检查与对比',
    JsonTool,
    '左侧放待检数据，右侧放规则。支持 Draft-07 和 2020-12，以及文档内部引用。',
  ],
  diff: [
    'JSON 对比',
    '检查与对比',
    JsonTool,
    '可按业务键匹配数组。点击差异行的「提取」获取原始值，也可输入 JSON Pointer 指定路径，例如 /items/0/id。',
  ],
  csv: [
    'CSV / TSV 对账',
    '检查与对比',
    Tables,
    '单表可直接转 JSON，所有值保留为字符串。对账时请导入两份带表头的 UTF-8 文件，选择 1–5 个共有列作为业务键。',
  ],
  mock: [
    '接口模拟',
    '接口联调',
    Mock,
    '本地模拟和 HTTP 调用分别计数。切到「云端 Mock」创建地址后，可在本机终端用 cURL 真实调用。默认手动刷新，可限时监听。暂停监听仅停止查询，暂停调用会阻止新请求。复制恢复码可在刷新后重新管理。',
  ],
}
const core = Object.keys(pages)
const extra = {
  home: ['工具总览', LayoutGrid],
  stars: ['我的收藏', Star],
  recent: ['最近使用', History],
}
const groups = [
  ['测试与联调', core, '#087c71', FlaskConical],
  [
    '文本与代码',
    ['textdiff', 'json2code', 'yaml', 'markdown', 'sql', 'xml', 'beautifier', 'regex'],
    '#4a61b0',
    CodeXml,
  ],
  [
    '编码与摘要',
    ['base64', 'url', 'html-entities', 'unicode', 'jwt', 'hash', 'hmac', 'aes', 'rsa', 'key-gen'],
    '#94539d',
    Binary,
  ],
  [
    '生成与转换',
    ['uuid', 'password', 'qrcode', 'timestamp', 'date-calc', 'cron', 'base-converter', 'unit', 'color'],
    '#ab5b20',
    Repeat2,
  ],
  ['图片处理', ['image-base64', 'exif', 'image-convert'], '#b54965', ImageIcon],
  ['网络与系统', ['port-check', 'cidr', 'chmod'], '#2879a1', Network],
]
const index = Object.fromEntries(tools.map((t) => [t.id, t]))
const short = {
  password: '生成指定长度的随机测试密码',
  data: '生成多地区地址、联系人、订单',
  format: '美化、压缩与严格语法检查',
  schema: '用 JSON Schema 验证数据',
  diff: '核对结构差异，按路径提取字段',
  csv: '单表转 JSON，或按联合键对账',
  time: '生成临界时刻前后的时间样本',
  mock: '模拟重试或创建 HTTP 测试地址',
  textdiff: '逐行查看两段文本的增删',
  hash: '计算 SHA 系列与 MD5 摘要',
  yaml: '在 YAML 与 JSON 之间转换',
  timestamp: '秒与毫秒转换，查看不同时区',
  'port-check': '解析网址，查看本地端口检测命令',
  json2code: '从 JSON 生成类型与数据模型',
  base64: '对文本进行编码或还原',
  jwt: '读取头部、载荷和过期时间',
  regex: '查找匹配片段和捕获组',
  uuid: '批量生成不同版本的 UUID',
  url: '转义或还原 URL 中的特殊字符',
}
const renamed = {
  textdiff: '文本对比',
  hash: '哈希摘要',
  timestamp: '时间戳转换',
  'port-check': '网址与端口',
  url: 'URL 编解码',
  base64: 'Base64 编解码',
  jwt: 'JWT 解码',
  exif: '图片元数据',
  json2code: 'JSON 转代码',
}
const icons = {
  home: LayoutGrid,
  stars: Star,
  recent: History,
  data: ContactRound,
  format: Braces,
  diff: GitCompareArrows,
  time: Clock3,
  mock: Workflow,
  csv: Table2,
  schema: FileCheck2,
}
const details = {}
for (const [group, ids, color] of groups)
  for (const id of ids) {
    const t = core.includes(id) ? null : index[id === 'textdiff' ? 'diff' : id]
    if (!core.includes(id)) {
      pages[id] = [renamed[id] || t.name, group, null, short[id] || t.description]
      icons[id] = t.icon
    }
    details[id] = {
      color,
      group,
      description: short[id] || t?.description || pages[id][3],
      component: t?.component,
    }
  }
const all = Object.keys(details)
for (const [k, [name]] of Object.entries(extra))
  pages[k] = [name, '', null, '用搜索定位工具，点星标收藏。编辑内容只保留到本次页面关闭或刷新。']
const keys = Object.keys(pages)
const aliases = {
  'port-check': '网址解析 端口检测命令 localhost',
  mock: 'mock http api 接口模拟 响应 重试 本地模拟 云端 服务端 curl 监听 限流',
  data: 'faker 模拟数据 测试数据 造数 订单 地址',
  time: '时间边界 夏令时 dst',
  diff: 'json diff 结构对比 提取字段 JSON Pointer',
  textdiff: '文本 文件 diff',
  hash: 'sha256 sha-256 sha1 md5',
  schema: 'json schema 验证',
  timestamp: 'unix timestamp',
  csv: 'csv tsv 表格 文件 csv转json tsv转json 表格转json',
  qrcode: 'qr 二维码',
  exif: 'exif 图片信息',
}

// Reading by task, including common Chinese names for English acronyms.
const readings = {
  data: 'ce shi zi liao sheng cheng zao shu',
  time: 'shi jian bian jie',
  format: 'json ge shi hua',
  schema: 'schema jiao yan',
  diff: 'json dui bi',
  csv: 'csv tsv dui zhang',
  mock: 'jie kou mo ni',
  textdiff: 'wen ben dui bi',
  json2code: 'json zhuan dai ma',
  yaml: 'yaml zhuan json',
  markdown: 'markdown yu lan',
  sql: 'sql ge shi hua',
  xml: 'xml gong ju',
  beautifier: 'html css js mei hua',
  regex: 'zheng ze ce shi',
  base64: 'base64 bian jie ma',
  url: 'url bian jie ma',
  'html-entities': 'html shi ti',
  unicode: 'unicode zhuan yi',
  jwt: 'jwt jie ma',
  hash: 'ha xi zhai yao',
  hmac: 'hmac sheng cheng qi',
  aes: 'aes jia jie mi',
  rsa: 'rsa jia jie mi',
  'key-gen': 'mi yao sheng cheng qi',
  uuid: 'uuid sheng cheng',
  password: 'mi ma sheng cheng qi',
  qrcode: 'er wei ma sheng cheng',
  timestamp: 'shi jian chuo zhuan huan',
  'date-calc': 'ri qi ji suan qi',
  cron: 'cron biao da shi',
  'base-converter': 'jin zhi zhuan huan',
  unit: 'dan wei zhuan huan',
  color: 'yan se zhuan huan',
  'image-base64': 'tu pian zhuan base64',
  exif: 'tu pian yuan shu ju',
  'image-convert': 'tu pian ge shi zhuan huan',
  'port-check': 'wang zhi yu duan kou',
  cidr: 'ip zi wang ji suan',
  chmod: 'chmod quan xian ji suan',
}
const normalize = (value) => value.toLowerCase().replace(/[\s_/-]/g, '')
const terms = all.map((id) => {
  const syllables = (readings[id] || id).split(' ')
  const native = core.includes(id) ? null : index[id === 'textdiff' ? 'diff' : id]
  const names = [pages[id][0], id, syllables.join(''), syllables.map((s) => s[0]).join('')].map(normalize)
  const words = [
    ...names,
    aliases[id] || '',
    details[id].group,
    details[id].description,
    ...(native?.keywords || []),
  ].map(normalize)
  return { id, names, words }
})
function search(v) {
  const q = normalize(v)
  const rank = ({ names }) => (names.some((n) => n === q) ? 0 : names.some((n) => n.startsWith(q)) ? 1 : 2)
  return terms
    .filter((t) => t.words.some((w) => w.includes(q)))
    .sort((a, b) => rank(a) - rank(b))
    .map((t) => t.id)
}
export { pages, core, all, keys, groups, extra, index, details, icons, search }
