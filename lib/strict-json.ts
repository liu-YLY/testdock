import { parseStrictJson } from '@/qa/packages/json-engine/parse'
export function readJson(text: string) {
  const result = parseStrictJson(text)
  if (!result.ok) throw new Error(result.issue.message)
  return result.value
}
