import Papa from 'papaparse';
import { CSV_LIMIT, MAX_KEYS } from './limits.ts';

const MAX_ROWS = 10_000;
const MAX_COLUMNS = 100;
const MAX_CELLS = 200_000;

export type Side = 'left' | 'right';
export type Delimiter = 'auto' | ',' | '\t' | ';';
export type TableInput = { text: string; delimiter: Delimiter };
type Table = { headers: string[]; rows: { number: number; values: string[] }[] };
type Row = Table['rows'][number];
type RowIssue = { side: Side; kind: 'empty'; numbers: number[] } | { side: Side; kind: 'duplicate'; key: string[]; numbers: number[] };
type CellChange = { column: string; left: string; right: string };
export type RowChange =
  | { kind: Side; key: string[]; row: Row }
  | { kind: 'changed'; key: string[]; leftNumber: number; rightNumber: number; cells: CellChange[] };
export type Reconciliation = {
  keys: string[];
  headers: Record<Side, string[]>;
  onlyColumns: Record<Side, string[]>;
  rowCounts: Record<Side, number>;
  comparedColumns: number;
  unchanged: number;
  counts: Record<RowChange['kind'], number>;
  issues: RowIssue[];
  changes: RowChange[];
};

export function parseTable(input: TableInput): Table {
  if (!input.text.trim()) throw new Error('请粘贴或导入含表头的数据。');
  if (new TextEncoder().encode(input.text).byteLength > CSV_LIMIT) throw new Error('输入超过 2 MiB。');

  // Positional rows preserve exact text, duplicate headers and spreadsheet IDs.
  const parsed = Papa.parse<string[]>(input.text, {
    delimiter: input.delimiter === 'auto' ? '' : input.delimiter,
    delimitersToGuess: [',', '\t', ';'],
    dynamicTyping: false,
    preview: MAX_ROWS + 2,
  });
  const quoteError = parsed.errors.find((entry) => entry.type === 'Quotes');
  if (quoteError) throw new Error(`第 ${(quoteError.row ?? 0) + 1} 条记录的引号格式无效。`);
  const [headers = [], ...records] = parsed.data;
  if (!headers.length || headers.some((header) => !header.trim())) throw new Error('表头存在空列名。');
  if (headers.length > MAX_COLUMNS) throw new Error(`最多支持 ${MAX_COLUMNS} 列。`);
  if (new Set(headers).size !== headers.length) throw new Error('表头存在重复列名，请先改为唯一列名。');

  const rows: Row[] = [];
  for (const [index, values] of records.entries()) {
    // A final line terminator is represented as a synthetic empty record.
    if (index === records.length - 1 && values.length === 1 && values[0] === '' && /[\r\n]$/.test(input.text)) continue;
    if (values.length !== headers.length) {
      throw new Error(`第 ${index + 2} 条记录有 ${values.length} 列，表头有 ${headers.length} 列。请检查分隔符或原始数据。`);
    }
    rows.push({ number: index + 2, values });
  }
  if (rows.length > MAX_ROWS || parsed.meta.truncated) throw new Error(`每份表最多支持 ${MAX_ROWS.toLocaleString()} 条数据记录。`);
  if (rows.length * headers.length > MAX_CELLS) throw new Error('每份表最多支持 20 万个数据单元格。');
  return { headers, rows };
}

export function readTables(left: TableInput, right: TableInput): Record<Side, Table> {
  const read = (side: Side, input: TableInput) => {
    try { return parseTable(input); }
    catch (error) { throw new Error(`${side === 'left' ? '基准表' : '对照表'}：${(error as Error).message}`); }
  };
  return { left: read('left', left), right: read('right', right) };
}

function indexRows(table: Table, keys: string[], side: Side, issues: RowIssue[]) {
  const columns = keys.map((key) => table.headers.indexOf(key));
  const groups = new Map<string, { key: string[]; rows: Row[] }>();
  const empty: number[] = [];
  for (const row of table.rows) {
    const key = columns.map((column) => row.values[column]!);
    if (key.some((cell) => !cell.trim())) {
      empty.push(row.number);
      continue;
    }
    const id = JSON.stringify(key);
    const group = groups.get(id);
    if (group) group.rows.push(row);
    else groups.set(id, { key, rows: [row] });
  }
  if (empty.length) issues.push({ side, kind: 'empty', numbers: empty });
  for (const group of groups.values()) {
    if (group.rows.length > 1) issues.push({ side, kind: 'duplicate', key: group.key, numbers: group.rows.map((row) => row.number) });
  }
  return groups;
}

export function reconcile(tables: Record<Side, Table>, keys: string[]): Reconciliation {
  const { left, right } = tables;
  if (!keys.length || keys.length > MAX_KEYS || new Set(keys).size !== keys.length
    || keys.some((key) => !left.headers.includes(key) || !right.headers.includes(key))) {
    throw new Error(`请选择 1–${MAX_KEYS} 个两份表都有的业务键列。`);
  }
  const columns = left.headers.flatMap((column, leftIndex) => {
    const rightIndex = right.headers.indexOf(column);
    return rightIndex < 0 || keys.includes(column) ? [] : [{ column, leftIndex, rightIndex }];
  });
  const issues: RowIssue[] = [];
  const leftRows = indexRows(left, keys, 'left', issues);
  const rightRows = indexRows(right, keys, 'right', issues);
  const changes: RowChange[] = [];
  const counts = { left: 0, right: 0, changed: 0 };
  let unchanged = 0;
  for (const [id, group] of leftRows) {
    const match = rightRows.get(id);
    if (group.rows.length > 1 || (match && match.rows.length > 1)) continue;
    const row = group.rows[0]!;
    if (!match) {
      changes.push({ kind: 'left', key: group.key, row });
      counts.left++;
      continue;
    }
    const other = match.rows[0]!;
    const cells = columns.flatMap(({ column, leftIndex, rightIndex }) => {
      const leftValue = row.values[leftIndex]!;
      const rightValue = other.values[rightIndex]!;
      return leftValue === rightValue ? [] : [{ column, left: leftValue, right: rightValue }];
    });
    if (!cells.length) unchanged++;
    else {
      changes.push({ kind: 'changed', key: group.key, leftNumber: row.number, rightNumber: other.number, cells });
      counts.changed++;
    }
  }
  for (const [id, group] of rightRows) {
    if (leftRows.has(id) || group.rows.length > 1) continue;
    changes.push({ kind: 'right', key: group.key, row: group.rows[0]! });
    counts.right++;
  }
  return {
    keys, headers: { left: left.headers, right: right.headers }, rowCounts: { left: left.rows.length, right: right.rows.length },
    onlyColumns: { left: left.headers.filter((column) => !right.headers.includes(column)), right: right.headers.filter((column) => !left.headers.includes(column)) },
    comparedColumns: columns.length, unchanged, counts, issues, changes,
  };
}
