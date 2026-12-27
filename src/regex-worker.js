// Reuse the tool worker timeout. Transfer offsets instead of cloning a match object per row.
self.onmessage = ({ data: { pattern, flags, text } }) => {
  let regex
  try {
    regex = new RegExp(pattern, flags)
  } catch (e) {
    postMessage({ kind: 'error', message: e.message })
    return
  }
  const offsets = []
  let end = 0
  let highlightedText = ''
  let match
  while ((match = regex.exec(text))) {
    const start = match.index
    highlightedText += text.slice(end, start) + '【' + match[0] + '】'
    end = start + match[0].length
    offsets.push(start, end)
    if (!regex.global) break
    if (start === end) regex.lastIndex++
  }
  highlightedText += text.slice(end)
  const ranges = Uint32Array.from(offsets)
  postMessage({ result: { ranges, highlightedText } }, [ranges.buffer])
}
