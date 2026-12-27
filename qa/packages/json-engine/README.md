# JSON 工作台引擎

本模块提供严格 JSON 解析、格式化、Schema 和语义对比。`format.ts`、`schema.ts`、`diff.ts` 由独立 URL 的 `json-compute.worker.ts` 导入，不提供主线程执行回退。本机 HTTP Mock 也通过 parseStrictJson 校验响应正文。

## 稳定接口

- `parseStrictJson(text, byteLimit = DATA_BYTE_LIMIT): ParseResult`：成功返回 `value`、UTF-8 字节数；失败返回 `kind/code/message/offset/byteOffset/line/column`。`offset` 和列按 UTF-16 单元计，`byteOffset` 按 UTF-8 字节计；行列从 1 开始。大小上限是整个输入的资源错误，位置从输入起点报告。
- `validateJsonSchema(dataText, schemaText, draft = '2020-12'): SchemaResult`：`valid`、`invalid_data`、`invalid_schema`、`json_error` 或 `incomplete`。通过／不符合结果携带实际 Draft 及 `declared/selected` 来源；数据不符合只返回首个问题及 `instancePath/schemaPath/keyword/message`。
- `compareJson(leftText, rightText, { ignore, arrayKey? }): DiffResult`：`identical`、`equal_under_ignore`、`changed`、`config_error`、`json_error` 或 `incomplete`。有报告时提供 `conditions`、`ignores`、`differences`、`complete`、`outcome` 和工具／引擎版本。
- `createJsonJobClient(environment)`：`start(task, { private, epoch, onResult })` 返回递增任务 ID；`cancel(publish = true)` 终止 Worker；`isRunning()` 反映当前任务。环境需要 `createWorker` 和 `isPrivateEpochCurrent`，测试可注入单调时钟和计时器。请求只含 `jobId/task`，不向计算上下文发送凭证、交接标签或私有会话元数据。
- `parsePointer`、`toPointer`、`ownValue`：精确 JSON Pointer 与自有字段查找，不沿原型链或数组非索引属性遍历。

所有常量和公开结果类型由 `types.ts` 导出；入口 `index.ts` 汇总接口。UI 的运行路径使用分别导入，避免把 Ajv 和 jsondiffpatch 拉入主页面。

## 解析与数值

每份 JSON 数据 2 MiB，Schema 256 KiB，最多 100 层对象／数组。严格拒绝 JSON5、注释、单引号、尾随逗号、额外顶层值和解码后重复字段名。对象使用普通原型和 `Object.defineProperty` 构造，`__proto__` 作为真实自有字段保留；不会调用原型 setter 或修改全局原型。

先根据数字词法判断数学整数是否在安全范围内，再转换为 Number；例如 `9007199254740993`、`9007199254740993.0`、`90071992547409930e-1` 均拒绝。普通非整数遵循 JavaScript Number 精度，可能舍入或下溢；不提供任意精度承诺。null、缺失、空串、0 和字符串 "0" 各自保留。

文件导入先检查原文件字节大小，再使用 fatal UTF-8 解码；不修复非法 UTF-8，也不静默删除 BOM。粘贴和导入后的语法检查均在 Worker 内进行。

## 格式化

`formatJson(source, indent = 2)` 支持 `0`（压缩）、`2`、`4` 和 Tab。先用现有严格解析器验证，再处理原始文本中的空白，不通过对象重新序列化；因此字段顺序、负零、指数和小数写法、字符串转义均保留。返回 `formatted/text/bytes/lines/indent`，错误使用现有 `json_error/config_error/incomplete` 类型。

输出按 UTF-8 逐块计数，超过 8 MiB 即停止，不返回部分文本。页面高亮预览限制为 1,000 行／80,000 字符；复制和下载使用完整结果。格式化也受现有输入、深度、严格数值和 Worker 超时约束。结果只留当前内存会话，不接收自动私有交接。

## Schema 规则及明确限制

使用固定的 Ajv 8.20.0 和 ajv-formats 3.0.1，两个 Draft 使用独立的新实例。`strict/ownProperties/validateFormats` 开启，`allErrors/coerceTypes/useDefaults/removeAdditional` 关闭；不配置 loadSchema、用户关键字或用户代码。只启用 date、date-time、email、uri、uuid。根 `$schema` 必须为支持的 Draft，并与选择一致；缺失时使用选择。draft-07 的 https 元数据别名仅在私有解析副本中规范成 Ajv 的 canonical http ID，不改写用户文本。

只接受 `#` 开头的文档内部引用，实际兼容范围由以下预检和严格 Ajv 编译共同限定，不承诺任意文档内部引用均可执行。JSON Pointer 在交给 Ajv 编译之前先按当前 `$id` 所属文档资源逐段检查自有字段，含 URI 解码及 ~0/~1 转义，不沿原型链解析；引用缺失的 constructor、__proto__、toString 等字段是 Schema 配置错误，真实存在的同名定义仍可引用。对象型引用目标还必须是词汇表遍历已检查的真正 Schema 节点，布尔 Schema 目标可直接使用。对 examples、const、enum 等数据对象的引用可能符合 JSON Schema 标准，但本工具明确不支持这些未预检对象作为 Schema 执行，返回带说明的配置不支持结果。

按真正的 Schema 位置遍历（properties、$defs、items、条件等），使用已固定 Ajv 的词汇表检查未知关键字，并检查包括未使用 $defs 在内的格式与引用；const、enum、examples 等普通数据内容不会整体改当作 Schema。draft-07 中仅改变 fragment 的 `$id` 是同一资源内的锚点，不覆盖根资源，因此 `#/definitions/n` 等引用仍指向原文根下的真实位置。Schema 编译／配置不支持、输入 JSON 错误、数据不符合和未完成是不同结果；配置不支持不等于标准语法无效，校验器运行异常也不归为普通数据不符合。

以下是已用源码与回归测试确认的依赖限制；不产生可能遗漏约束的“通过”：

1. Ajv 的 `allSchemaProperties` 会过滤 `properties.__proto__`、`patternProperties.__proto__`；legacy `dependencies` 的拆分函数也会跳过同名触发项（字段依赖数组、Schema 依赖或布尔依赖都受影响）。这些实际 Schema 配置在两个已支持 Draft 中均返回 `invalid_schema`，说明不支持。`patternProperties` 的限制仅为字面映射键 `"__proto__"`，例如正则 `"^__proto__$"` 仍可正确校验。已确认正常工作的 `$defs.__proto__`、`definitions.__proto__`、`dependentRequired.__proto__` 和 `dependentSchemas.__proto__` 保留支持；const/enum 的普通数据内容不应用这些 Schema 映射限制。
2. Ajv 的 const/enum/uniqueItems 使用 fast-deep-equal。含对象型自有 `constructor` 的相等对象可能被判为不相等；自有 `valueOf` 或 `toString` 可能抛异常。含这些字段的对象常量 const/enum 返回 `invalid_schema`；涉及对象相等性约束时，数据中出现这些危险形状返回 `incomplete/internal` 并解释不支持。检测保守覆盖数据树，因此某个实际上未走到的 Schema 分支也可能触发此未完成结果。普通字符串／数字／null 型 constructor 字段仍可用于结构约束和 const/enum。
3. Ajv 的 string `uniqueItems` 优化使用普通 `{}` 索引，会漏掉重复 `"__proto__"` 值。当 Schema 含此优化形状且数据数组出现该值时返回 `incomplete/internal`；不会错误通过。普通未优化的 uniqueItems、其他字符串值及常规模板继续校验。
4. Ajv 的动态 evaluated-properties 对象可能把继承的 Object.prototype 字段视为已经处理，例如 patternProperties `"^x": true` 加 unevaluatedProperties false 会漏查数据的自有 constructor、__proto__、toString、hasOwnProperty 等字段。Schema 实际含 unevaluatedProperties 约束及可能的动态属性跟踪（模式、条件／联合分支、Schema 依赖或引用）时，数据树出现 Object.prototype 同名自有字段会返回 `incomplete/internal` 并解释不支持。此检测保守覆盖相关 Schema 分支与数据树；不涉及这种动态跟踪的普通字段约束和静态 unevaluatedProperties 仍可校验，不把这些字段名全面禁用。
5. 当前严格 Ajv 配置未注册普通 `$anchor` 关键字，返回明确的配置不支持说明，不承诺普通命名锚点可用。未更换 Ajv 词汇表或执行模型。某些嵌套独立 `$id` 资源的内部引用会使原始 Ajv 编译抛 RangeError，例如根 id 为 `https://example.test/root`，`$defs.child` 的 id 为 `child`、内部 `$ref` 为 `#/$defs/n`，而根引用 `#/$defs/child`。这类编译资源／引擎限制返回 `incomplete/resource` 并说明校验未完成，不把有效形状的 Schema 误称为语法无效，也不向用户暴露原始调用栈错误。并非所有嵌套 id 均被拒绝；只在编译确实失败时返回该结果。

这些限制属于当前版本的明确不支持；没有重实现 Ajv，也没有把合法 JSON 误报成语法错误。需要这些形状时可采用适当字段约束，或在后续版本更换经过验证的比较实现。

## Diff 语义

jsondiffpatch 0.7.7 实际执行深层及有序数组 Diff。对象字段顺序不影响结果；数组顺序参与比较。默认对象数组按位置匹配，值相同的原始数组元素可识别移动。选定的一个数组只对其直接元素使用主键哈希，其他数组（包括同样有 id 的嵌套数组）不套用该规则。主键必须是非空字符串或安全整数，类型参与匹配，任一侧缺失／重复／不支持即为配置错误，不回退位置匹配。

先在原文验证主键并建立匹配，再过滤副本。精确忽略路径以左侧为基准；键数组下的左索引解析为主键，再将相对路径用于右侧匹配项。新右侧元素不借用其他项的规则；整项删除仍是删除；左侧路径不存在时记录 unhit，不猜右侧索引。覆盖配置数组、主键或其祖先的实际命中是配置冲突。没有主键规则时，两侧分别按各自原始索引过滤；数组元素被过滤后仍保留原始索引映射。

每项差异有 `added/removed/modified/moved`、原始 `leftPath/rightPath` 及存在的一侧 `before/after`。键数组的移动列出所有匹配项原始索引的变化（包括插入造成的索引变化），而非仅展示库选择的一组最小移动；库仍负责匹配、添加、删除和字段修改。before/after 为原始输入值，因此整项删除或移动的值可能包含已忽略的子字段；忽略是比较条件，不是导出脱敏。

jsondiffpatch 的 children collector 向 `{}` 写入 `__proto__` 会把它作为 delta 原型，且 `_t` 是数组标记。因此适配层在私有副本中可逆编码**所有**对象字段名，再将结果还原为原始 JSON Pointer。回归测试直接证明原库 `__proto__` delta 无自有键，并证明适配后该字段及 constructor/prototype/_t 的变更都可见。没有调用 patch/reverse 或 HTML formatter，也没有忽略异常字段。

## 在测栈中运行

页面通过 [useWorker](../../../src/useWorker.js) 创建独立的计算任务，切换页面、取消或超过 5 秒会终止任务。主线程也可以单独执行严格解析，例如提交 Mock 规则前的校验。

[回归测试](../../../tests/contracts.mjs) 覆盖合成资料与 Schema 的一致性、重复键和数值边界。安装和验证命令见[根目录说明](../../../README.md)。
