import license from '../LICENSE?raw'
import notices from '../licenses/THIRD_PARTY_NOTICES?raw'
const texts = import.meta.glob('../licenses/*.txt', { eager: true, query: '?raw', import: 'default' })
export default function Notice() {
  return (
    <>
      {import.meta.env.PROD && (
        <a className="underline" href="/dependencies.txt" download>
          下载构建依赖许可
        </a>
      )}
      <pre className="notice">{[license, notices, ...Object.values(texts)].join('\n\n')}</pre>
    </>
  )
}
