import { javascriptLanguage } from '@codemirror/lang-javascript'
import { cssLanguage } from '@codemirror/lang-css'
import { htmlLanguage } from '@codemirror/lang-html'
import { StandardSQL, PostgreSQL, MSSQL, MySQL, MariaSQL, SQLite, type SQLDialect } from '@codemirror/lang-sql'

const dialects: Record<string, SQLDialect> = {
  postgresql: PostgreSQL,
  redshift: PostgreSQL,
  tsql: MSSQL,
  mysql: MySQL,
  mariadb: MariaSQL,
  sqlite: SQLite,
}
const languages = { javascript: javascriptLanguage, css: cssLanguage, html: htmlLanguage }

// Compress whitespace between tokens. Quoted content, template strings and
// whitespace in HTML text nodes must stay byte-for-byte intact.
export function compactCode(source: string, lang: keyof typeof languages | 'sql', dialect = 'sql') {
  const language = lang === 'sql' ? (dialects[dialect] ?? StandardSQL).language : languages[lang]
  let end = 0
  let output = ''
  let separator = ''
  language.parser.parse(source).iterate({
    enter(node) {
      if (node.type.isError) throw Error('无法识别部分语法，请检查输入或语言设置。')
      const { name, from, to } = node
      const literal = ['TemplateString', 'RegExp', 'CallLiteral', 'NumberLiteral'].includes(name)
      const embedded = lang === 'html' && (name === 'Script' || name === 'StyleSheet')
      if (!literal && !embedded && node.node.firstChild) return
      const token = source.slice(from, to)
      const gap = source.slice(end, from)
      end = to
      if (lang === 'html') {
        output += gap.replace(/\s+/g, ' ')
        if (name !== 'Comment' || !token.startsWith('<!--') || token.startsWith('<!--[if')) output += token
        return false
      }
      const comment = name === 'LineComment' || name === 'BlockComment' || name === 'Comment'
      const keepHint = /^\/\*[!+]/.test(token)
      if (comment && !keepHint) {
        separator = lang === 'javascript' && /[\r\n\u2028\u2029]/.test(separator + gap + token) ? '\n' : ' '
        return false
      }
      output += (separator + gap).replace(/\s+/g, (space) =>
        lang === 'javascript' && /[\r\n\u2028\u2029]/.test(space) ? '\n' : ' ',
      )
      output += token
      separator = ''
      return false
    },
  })
  return (output + source.slice(end)).trim()
}
