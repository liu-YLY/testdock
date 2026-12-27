export type TimeInput = 'iso' | 'seconds' | 'milliseconds';
type Position = 'before' | 'at' | 'after';

const explicitIso = /^(\d{4}-\d{2}-\d{2})[Tt ](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?([Zz]|[+-]\d{2}:\d{2})$/;
const minEpoch = Date.parse('0000-01-01T00:00:00.000Z');
const maxEpoch = Date.parse('9999-12-31T23:59:59.999Z');

function withinRange(milliseconds: number): number {
  if (!Number.isSafeInteger(milliseconds) || milliseconds < minEpoch || milliseconds > maxEpoch) {
    throw new Error('时间超出 0000–9999 年的 UTC 范围。');
  }
  return milliseconds;
}

export function parseInstant(input: string, kind: TimeInput): number {
  const value = input.trim();
  if (kind !== 'iso') {
    const match = /^([+-]?)(\d{1,16})(?:\.(\d{1,3}))?$/.exec(value);
    if (!match || (kind === 'milliseconds' && match[3])) {
      throw new Error(kind === 'milliseconds' ? '请输入整数 Unix 毫秒。' : '请输入 Unix 秒，最多 3 位小数。');
    }
    const [, sign, whole, fraction] = match;
    const magnitude = kind === 'seconds' ? BigInt(whole!) * 1000n + BigInt((fraction ?? '').padEnd(3, '0')) : BigInt(whole!);
    return withinRange(Number(sign === '-' ? -magnitude : magnitude));
  }
  const match = explicitIso.exec(value);
  if (!match) throw new Error('请输入带时区的 ISO 时间，例如 2026-11-18T00:00:00Z 或 2026-11-18T08:00:00+08:00。');
  const [, day, hour, minute, second, fraction, offset] = match;
  const midnight = new Date(`${day}T00:00:00.000Z`);
  if (!Number.isFinite(midnight.valueOf()) || midnight.toISOString().slice(0, 10) !== day
    || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59
    || (offset!.length > 1 && (Number(offset!.slice(1, 3)) > 23 || Number(offset!.slice(4)) > 59))) {
    throw new Error('日期、时间或时区偏移无效。');
  }
  return withinRange(Date.parse(`${day}T${hour}:${minute}:${second}.${(fraction ?? '').padEnd(3, '0')}${offset!.toUpperCase()}`));
}

function unixSeconds(milliseconds: number): string {
  const absolute = Math.abs(milliseconds);
  const remainder = absolute % 1000;
  const fraction = remainder ? '.' + String(remainder).padStart(3, '0').replace(/0+$/, '') : '';
  return `${milliseconds < 0 ? '-' : ''}${Math.floor(absolute / 1000)}${fraction}`;
}

export function timeBoundaries(input: string, kind: TimeInput, step: number, zone: string) {
  const instant = parseInstant(input, kind);
  if (!Number.isSafeInteger(step) || step <= 0) throw new Error('请选择正数时间间隔。');
  const timeZone = zone.trim();
  if (!/^[A-Za-z][A-Za-z0-9_+/-]{0,79}$/.test(timeZone)) throw new Error('请输入有效的 IANA 时区，例如 Asia/Singapore。');
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('zh-CN', {
      timeZone, era: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3,
      hourCycle: 'h23', timeZoneName: 'shortOffset',
    });
  } catch {
    throw new Error('当前浏览器无法识别此时区，请检查 IANA 时区名称。');
  }
  const positions: Position[] = ['before', 'at', 'after'];
  const samples = positions.map((position, index) => {
    const milliseconds = withinRange(instant + (index - 1) * step);
    return {
      position, iso: new Date(milliseconds).toISOString(), unixSeconds: unixSeconds(milliseconds),
      unixMilliseconds: milliseconds, zoned: formatter.format(milliseconds),
    };
  });
  return { timeZone, stepMilliseconds: step, samples };
}
