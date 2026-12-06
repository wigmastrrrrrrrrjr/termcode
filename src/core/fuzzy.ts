// Tiny fuzzy matcher used by quick open and command palette.
export interface FuzzyMatch {
  score: number
  indices: number[]
}

/**
 * A small subsequence matcher with the usual niceties: word starts and
 * consecutive runs score higher, so "ap" finds src/app.tsx before vendor/api.ts.
 */
export function fuzzyMatch(query: string, target: string): FuzzyMatch | null {
  if (!query) return { score: 0, indices: [] }
  const q = query.toLowerCase()
  const t = target.toLowerCase()
  let qi = 0
  let score = 0
  let streak = 0
  let last = -2
  const indices: number[] = []

  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] !== q[qi]) continue
    const separator = i === 0 || /[\/\\.\-_ ]/.test(t[i - 1]!)
    const camel = i > 0 && target[i - 1] === target[i - 1]!.toLowerCase() && target[i] !== target[i]!.toLowerCase()
    const consecutive = i === last + 1
    score += 10
    if (separator) score += 14
    if (camel) score += 6
    if (consecutive) {
      streak += 1
      // Consecutive runs should beat scattered word starts: typing "abc"
      // should find "abc.ts" before "a_b_c.ts".
      score += 12 + Math.min(streak * 3, 18)
    } else {
      streak = 0
      score -= Math.min(4, Math.floor((i - last - 1) / 3))
    }
    indices.push(i)
    last = i
    qi++
  }

  if (qi < q.length) return null
  // Prefer matches that stay close to the beginning and to the file name.
  score -= Math.floor(target.length / 8)
  const slash = target.lastIndexOf("/")
  if (indices.length && indices[0]! > slash && slash >= 0) score += 12
  return { score, indices }
}

export function rankByFuzzy<T>(items: T[], query: string, text: (item: T) => string): Array<{ item: T; indices: number[] }> {
  if (!query.trim()) return items.map((item) => ({ item, indices: [] }))
  const out: Array<{ item: T; indices: number[]; score: number }> = []
  for (const item of items) {
    const match = fuzzyMatch(query, text(item))
    if (!match) continue
    out.push({ item, indices: match.indices, score: match.score })
  }
  out.sort((a, b) => b.score - a.score)
  return out.map(({ item, indices }) => ({ item, indices }))
}
