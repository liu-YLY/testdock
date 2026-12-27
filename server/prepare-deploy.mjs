import { readFile, writeFile } from 'node:fs/promises'

const target = process.argv[2]
if (target !== 'web' && target !== 'mock') throw Error('请选择 web 或 mock')
const databaseId = process.env.TESTDOCK_D1_ID
if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(databaseId))
  throw Error('缺少有效的 TESTDOCK_D1_ID')

const web = target === 'web'
const config = JSON.parse(await readFile(web ? 'server/site/cloud.json' : 'server/cloud.json', 'utf8'))
config.keep_vars = true
config.d1_databases = [
  { binding: web ? 'SESSIONS' : 'DB', database_name: 'testdock-mock', database_id: databaseId },
]
await writeFile(`.wrangler-${target}.json`, JSON.stringify(config, null, 2))
