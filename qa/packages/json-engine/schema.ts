import Ajv from 'ajv';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import type { AnySchema, Options } from 'ajv';
import type { JsonValue } from '../contracts/index.ts';
import { parseStrictJson } from './parse.ts';
import { ownValue, parsePointer } from './pointer.ts';
import { SCHEMA_BYTE_LIMIT } from './types.ts';
import type { SchemaDraft, SchemaResult } from './types.ts';

const OPTIONS: Options = {
  strict: true, allErrors: false, coerceTypes: false, useDefaults: false,
  removeAdditional: false, ownProperties: true, validateFormats: true,
  logger: false,
  // No loadSchema, custom keywords, user code, or cross-document schema registry.
};
const FORMATS = ['date', 'date-time', 'email', 'uri', 'uuid'] as const;
const DRAFTS = new Map<string, SchemaDraft>([
  ['http://json-schema.org/draft-07/schema#', 'draft-07'],
  ['http://json-schema.org/draft-07/schema', 'draft-07'],
  ['https://json-schema.org/draft-07/schema#', 'draft-07'],
  ['https://json-schema.org/draft-07/schema', 'draft-07'],
  ['https://json-schema.org/draft/2020-12/schema', '2020-12'],
  ['https://json-schema.org/draft/2020-12/schema#', '2020-12'],
]);
const MAPS = new Set(['properties', 'patternProperties', '$defs', 'definitions', 'dependentSchemas']);
const SINGLES = new Set(['additionalProperties', 'unevaluatedProperties', 'propertyNames', 'contains', 'not', 'if', 'then', 'else', 'additionalItems', 'unevaluatedItems', 'contentSchema']);
const LISTS = new Set(['allOf', 'anyOf', 'oneOf', 'prefixItems']);
const SKIPPED_PROTO_MAPS = new Set(['properties', 'patternProperties', 'dependencies']);
const DYNAMIC_PROPERTY_TRACKING = new Set(['patternProperties', 'anyOf', 'oneOf', 'if', 'then', 'else', '$ref', '$dynamicRef', '$recursiveRef', 'dependencies', 'dependentSchemas']);

function prototypeNamedProperty(value: JsonValue): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const ownName = Object.keys(value).find((key) => Object.hasOwn(Object.prototype, key));
  if (ownName) return ownName;
  for (const child of Object.values(value)) {
    const nested = prototypeNamedProperty(child);
    if (nested) return nested;
  }
  return undefined;
}

/** Ajv's JSON Pointer resolver reads inherited properties. Verify every segment
 * against the actual containing schema resource before asking Ajv to compile.
 * Named anchors are separately resolved by Ajv's document-local registry.
 */
function checkOwnReference(reference: string, resources: Map<string, JsonValue>, schemaNodes: WeakSet<object>): void {
  const hash = reference.indexOf('#');
  if (hash < 0) return;
  const fragment = decodeURIComponent(reference.slice(hash + 1));
  if (fragment !== '' && !fragment.startsWith('/')) return;
  const resource = resources.get(reference.slice(0, hash));
  const target = resource === undefined ? { found: false } : ownValue(resource, parsePointer(fragment));
  if (!target.found) throw new Error(`无法解析文档内自有字段引用：${reference}；不沿原型链查找。`);
  if (typeof target.value !== 'boolean' && (!target.value || typeof target.value !== 'object' || Array.isArray(target.value))) throw new Error(`引用目标不是对象或布尔 Schema：${reference}`);
  if (target.value && typeof target.value === 'object' && !schemaNodes.has(target.value)) throw new Error(`当前只支持引用已按词汇表遍历的 Schema 位置，不支持引用 examples、const、enum 等数据对象：${reference}`);
}

function checkConstant(value: JsonValue): void {
  if (!value || typeof value !== 'object') return;
  if (!Array.isArray(value) && (Object.hasOwn(value, 'valueOf') || Object.hasOwn(value, 'toString') || (Object.hasOwn(value, 'constructor') && value.constructor !== null && typeof value.constructor === 'object'))) {
    throw new Error('当前 Ajv 常量比较器不支持含对象型 constructor、valueOf 或 toString 自有字段的对象 const/enum；请改用字段约束。');
  }
  Object.values(value).forEach(checkConstant);
}

function equalityLimitation(value: JsonValue, deep: boolean, stringUnique: boolean): boolean {
  if (!value || typeof value !== 'object') return false;
  if (!Array.isArray(value) && deep && (Object.hasOwn(value, 'valueOf') || Object.hasOwn(value, 'toString') || (Object.hasOwn(value, 'constructor') && value.constructor !== null && typeof value.constructor === 'object'))) return true;
  if (Array.isArray(value) && stringUnique && value.includes('__proto__')) return true;
  return Object.values(value).some((child) => equalityLimitation(child, deep, stringUnique));
}

/** Traverse schema locations only; a $ref inside a const/example is data. */
function inspectSchema(schema: JsonValue, visit: (node: Record<string, JsonValue>, parentBase: string) => string, parentBase: string): void {
  if (typeof schema === 'boolean') return;
  if (!schema || Array.isArray(schema) || typeof schema !== 'object') throw new Error('Schema 必须是对象或布尔值。');
  const base = visit(schema, parentBase);
  const inspect = (child: JsonValue) => inspectSchema(child, visit, base);
  for (const [key, value] of Object.entries(schema)) {
    if (SKIPPED_PROTO_MAPS.has(key) && value && typeof value === 'object' && Object.hasOwn(value, '__proto__')) {
      throw new Error(`当前 Ajv 会跳过 ${key}.__proto__；此 Schema 配置不受支持，未执行可能遗漏约束的校验。`);
    }
    if (key === 'const' || key === 'enum') checkConstant(value);
    if ((key === '$ref' || key === '$dynamicRef' || key === '$recursiveRef') && (typeof value !== 'string' || !value.startsWith('#'))) {
      throw new Error('仅支持当前文档内以 # 开头的本地引用，不加载远程或文件引用。');
    }
    if (key === '$async') throw new Error('本工具不支持异步 Schema 或自定义执行代码。');
    if (key === 'format' && (typeof value !== 'string' || !(FORMATS as readonly string[]).includes(value))) {
      throw new Error(`未启用的 format：${JSON.stringify(value)}。允许 date、date-time、email、uri、uuid。`);
    }
    if (MAPS.has(key) && value && typeof value === 'object' && !Array.isArray(value)) Object.values(value).forEach(inspect);
    else if (SINGLES.has(key)) inspect(value);
    else if ((LISTS.has(key) || key === 'items') && Array.isArray(value)) value.forEach(inspect);
    else if (key === 'items') inspect(value);
    else if (key === 'dependencies' && value && typeof value === 'object' && !Array.isArray(value)) {
      Object.values(value).forEach((dependency) => { if (!Array.isArray(dependency)) inspect(dependency); });
    }
  }
}

/** Called only by the compute Worker in the product; direct export supports engine tests. */
export function validateJsonSchema(dataText: string, schemaText: string, draft: SchemaDraft = '2020-12'): SchemaResult {
  const data = parseStrictJson(dataText);
  if (!data.ok) return data.issue.kind === 'resource'
    ? { status: 'incomplete', reason: 'resource', message: data.issue.message, input: 'data', issue: data.issue }
    : { status: 'json_error', input: 'data', issue: data.issue };
  const parsed = parseStrictJson(schemaText, SCHEMA_BYTE_LIMIT);
  if (!parsed.ok) return parsed.issue.kind === 'resource'
    ? { status: 'incomplete', reason: 'resource', message: parsed.issue.message, input: 'schema', issue: parsed.issue }
    : { status: 'json_error', input: 'schema', issue: parsed.issue };
  let source: 'declared' | 'selected' = 'selected';
  try {
    const schema = parsed.value;
    if (schema && typeof schema === 'object' && !Array.isArray(schema) && Object.hasOwn(schema, '$schema')) {
      const uri = schema.$schema;
      const declared = typeof uri === 'string' ? DRAFTS.get(uri) : undefined;
      if (!declared) throw new Error('不支持的 $schema；请选择 draft-07 或 2020-12。');
      if (declared !== draft) throw new Error(`$schema 声明 ${declared}，与所选 ${draft} 不一致。`);
      source = 'declared';
      // Ajv's draft-07 meta-schema has the canonical http ID. Normalize only
      // this metadata on a private clone, never user input or validation data.
      if (draft === 'draft-07') schema.$schema = 'http://json-schema.org/draft-07/schema#';
    }
    const ajv = draft === '2020-12' ? new Ajv2020(OPTIONS) : new Ajv(OPTIONS);
    addFormats(ajv, [...FORMATS]);
    const rootId = 'urn:local:local-schema';
    const localReferences: string[] = [];
    const resources = new Map<string, JsonValue>([[rootId, schema]]);
    const schemaNodes = new WeakSet<object>();
    let deepEquality = false; let stringUnique = false;
    let unevaluatedProperties = false; let dynamicPropertyTracking = false;
    inspectSchema(schema, (node, parentBase) => {
      schemaNodes.add(node);
      if ((node.const !== null && typeof node.const === 'object') || (Array.isArray(node.enum) && node.enum.some((item) => item !== null && typeof item === 'object'))) deepEquality = true;
      if (node.uniqueItems === true) {
        const itemsType = node.items && typeof node.items === 'object' && !Array.isArray(node.items) ? node.items.type : undefined;
        const itemTypes = typeof itemsType === 'string' ? [itemsType] : Array.isArray(itemsType) ? itemsType : [];
        if (itemTypes.length === 0 || itemTypes.includes('object') || itemTypes.includes('array')) deepEquality = true;
        if (itemTypes.length === 1 && itemTypes[0] === 'string') stringUnique = true;
      }
      const base = typeof node.$id === 'string' ? ajv.opts.uriResolver.resolve(parentBase, node.$id) : parentBase;
      // Fragment-only $id is an anchor inside the containing resource. It must
      // not replace that resource's root for subsequent JSON Pointer lookups.
      if (node === schema || (typeof node.$id === 'string' && base.split('#')[0] !== parentBase.split('#')[0])) resources.set(base.split('#')[0]!, node);
      for (const key of Object.keys(node)) {
        if (key === '$anchor') throw new Error('当前严格 Ajv 8.20.0 配置未启用 $anchor 命名锚点；此兼容形状不受支持，请使用受支持 Schema 位置的 JSON Pointer 引用。');
        if (key === 'unevaluatedProperties' && node[key] !== true) unevaluatedProperties = true;
        if (DYNAMIC_PROPERTY_TRACKING.has(key) && node[key] !== null && typeof node[key] === 'object' && Object.keys(node[key]).length > 0) dynamicPropertyTracking = true;
        if (key === '$ref' || key === '$dynamicRef' || key === '$recursiveRef') dynamicPropertyTracking = true;
        // Ajv skips compilation of unused $defs. Check its pinned vocabulary at
        // every real schema location, without treating const/examples as schemas.
        if (!Object.hasOwn(ajv.RULES.keywords, key)) throw new Error(`strict mode: unknown keyword ${JSON.stringify(key)}`);
        if ((key === '$ref' || key === '$dynamicRef' || key === '$recursiveRef') && typeof node[key] === 'string') localReferences.push(ajv.opts.uriResolver.resolve(base, node[key]));
      }
      return base;
    }, schema && typeof schema === 'object' && !Array.isArray(schema) && typeof schema.$id === 'string' ? '' : rootId);
    for (const reference of localReferences) checkOwnReference(reference, resources, schemaNodes);
    ajv.addSchema(schema as AnySchema, rootId);
    const validate = ajv.getSchema(rootId);
    if (!validate) throw new Error('Schema 无法编译。');
    for (const reference of localReferences) {
      const referenced = ajv.getSchema(reference);
      if (!referenced) throw new Error(`无法解析文档内引用：${reference}`);
      if (referenced.schema && typeof referenced.schema === 'object' && !schemaNodes.has(referenced.schema)) throw new Error(`引用目标不在受支持的 Schema 位置：${reference}`);
    }
    const prototypeName = unevaluatedProperties && dynamicPropertyTracking ? prototypeNamedProperty(data.value) : undefined;
    if (prototypeName) return {
      status: 'incomplete', reason: 'internal',
      message: `当前 Ajv 的 unevaluatedProperties 动态字段跟踪不支持此输入中的自有字段 ${JSON.stringify(prototypeName)}；可能与 Object.prototype 同名字段混淆，未给出通过或普通数据不符合结论。`,
    };
    if (equalityLimitation(data.value, deepEquality, stringUnique)) return {
      status: 'incomplete', reason: 'internal',
      message: '当前 Ajv 相等性比较在此输入上不受支持：对象型 constructor、valueOf/toString 自有字段，或 string uniqueItems 中的 __proto__ 值。未给出通过或普通数据不符合结论；请改用字段约束。',
    };
    let valid: boolean | Promise<unknown>;
    try { valid = validate(data.value); }
    catch { return { status: 'incomplete', reason: 'internal', message: '数据校验未完成（校验器运行异常）；未给出通过结论。' }; }
    if (typeof valid !== 'boolean') return { status: 'incomplete', reason: 'internal', message: '校验未返回同步结果。' };
    if (valid) return { status: 'valid', draft, draftSource: source, message: 'JSON 符合当前 Schema；输入未被修改。' };
    const error = validate.errors?.[0];
    if (!error) return { status: 'incomplete', reason: 'internal', message: '校验未完成：缺少错误详情。' };
    return { status: 'invalid_data', draft, draftSource: source, issue: {
      instancePath: error.instancePath, schemaPath: error.schemaPath,
      keyword: error.keyword, message: error.message ?? '数据不符合约束。',
    } };
  } catch (cause) {
    if (cause instanceof RangeError) return { status: 'incomplete', reason: 'resource', message: '当前 Ajv 未能在支持范围内编译此 Schema（例如嵌套 $id 资源或递归编译限制）；校验未完成，这不表示输入 JSON 或 Schema 语法错误。' };
    return { status: 'invalid_schema', message: cause instanceof Error ? cause.message : 'Schema 编译失败。' };
  }
}
