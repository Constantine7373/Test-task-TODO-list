// Positive lengths retain UTF-16 units, negative lengths delete them, strings insert text.
// An omitted tail is retained. Offsets use the same units as selectionStart in <input>.
export type TextEdit = (number | string)[]

export function diffText(before: string, after: string, caret = after.length): TextEdit {
  if (before === after) return []
  let tail = 0
  const limit = Math.min(before.length, after.length)
  while (tail < limit && tail < after.length - caret && before[before.length - tail - 1] === after[after.length - tail - 1]) tail++
  let start = 0
  while (start < limit - tail && before[start] === after[start]) start++
  while (tail < limit - start && before[before.length - tail - 1] === after[after.length - tail - 1]) tail++
  // Keep a supplementary character whole when replacing emoji with a common surrogate.
  if (start && splitsSurrogate(before, start)) start--
  if (tail && splitsSurrogate(before, before.length - tail)) tail--
  const result: TextEdit = []
  if (start) result.push(start)
  const inserted = after.slice(start, after.length - tail)
  if (inserted) result.push(inserted)
  const removed = before.length - start - tail
  if (removed) result.push(-removed)
  return result
}

function splitsSurrogate(value: string, offset: number) {
  const left = value.charCodeAt(offset - 1)
  const right = value.charCodeAt(offset)
  return left >= 0xD800 && left <= 0xDBFF && right >= 0xDC00 && right <= 0xDFFF
}

export function applyText(value: string, edit: TextEdit) {
  let offset = 0
  let result = ''
  for (const part of edit) {
    if (typeof part === 'string') result += part
    else {
      if (part > 0) result += value.slice(offset, offset + part)
      offset += Math.abs(part)
    }
  }
  return result + value.slice(offset)
}

export function moveCaret(position: number, edit: TextEdit) {
  let remaining = position
  let result = 0
  for (const part of edit) {
    if (typeof part === 'string') result += part.length
    else {
      const length = Math.abs(part)
      if (part > 0) result += Math.min(length, remaining)
      if (remaining < length) return result
      remaining -= length
    }
  }
  return result + remaining
}
