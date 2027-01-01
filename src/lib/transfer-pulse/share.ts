import { shareLines, type Snapshot } from './metrics.ts'
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export function shareImage(s: Snapshot) {
  const lines = shareLines(s).flatMap(
    (line, i) =>
      line.match(
        i === 0 ? /.{1,44}(?:\s|$)|.{1,44}/gu : /.{1,68}(?:\s|$)|.{1,68}/gu,
      ) ?? [line],
  )
  const height = 115 + lines.length * 29
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="820" height="' +
    height +
    '" viewBox="0 0 820 ' +
    height +
    '">' +
    '<rect width="100%" height="100%" fill="#fafaf7"/><rect width="100%" height="10" fill="#00a862"/>' +
    '<g font-family="Arial,sans-serif" fill="#172b26"><text x="28" y="52" font-size="20" font-weight="bold">Fan Pulse · Transfer desk</text>' +
    lines
      .map(
        (line, i) =>
          '<text x="28" y="' +
          (95 + i * 29) +
          '" font-size="' +
          (i === 0 ? 25 : 18) +
          '">' +
          escape(line.trim()) +
          '</text>',
      )
      .join('') +
    '</g></svg>'
  )
}
