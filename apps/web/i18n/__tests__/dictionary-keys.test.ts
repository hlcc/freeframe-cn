/**
 * Every literal translation key used in the app must have a Chinese entry, so
 * switching the language cannot silently leave a label in English.
 *
 * Parses the source with the TypeScript compiler API (same dependency the
 * project already builds with) and looks at the first argument of `t(...)`,
 * `tr(...)` and `tNow(...)` calls. Dynamic keys (`t(variable)`) are skipped —
 * those are raw enum values whose entries are checked by the call sites.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import { zhCN, zhCNContext } from '../zh-CN'

const ROOT = path.resolve(__dirname, '../..')
const TRANSLATORS = new Set(['t', 'tr', 'tNow'])

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '__tests__', '.next', '.git'].includes(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) sourceFiles(full, out)
    else if (
      /\.(tsx|ts)$/.test(entry.name) &&
      !/\.test\.|\.spec\.|\.d\.ts$/.test(entry.name) &&
      !full.includes(`${path.sep}i18n${path.sep}`)
    ) {
      out.push(full)
    }
  }
  return out
}

interface Use {
  file: string
  line: number
  key: string
  context: string | null
}

function collectUses(): Use[] {
  const uses: Use[] = []
  for (const file of sourceFiles(ROOT)) {
    const text = fs.readFileSync(file, 'utf8')
    if (!text.includes('t(') && !text.includes("t('") && !text.includes('t("')) continue
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

    const visit = (node: ts.Node): void => {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        TRANSLATORS.has(node.expression.text) &&
        node.arguments.length > 0
      ) {
        const first = node.arguments[0]
        if (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first)) {
          let context: string | null = null
          const third = node.arguments[2]
          if (third && ts.isStringLiteral(third)) context = third.text
          uses.push({
            file: path.relative(ROOT, file),
            line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1,
            key: first.text,
            context,
          })
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }
  return uses
}

describe('translation dictionary coverage', () => {
  it('has a Chinese entry for every literal t() key in the source', () => {
    const missing = collectUses().filter((use) => {
      if (use.context && zhCNContext[use.key]?.[use.context] !== undefined) return false
      return zhCN[use.key] === undefined
    })
    // Report line by line so a failure is actionable.
    const report = missing
      .map((use) => `${use.file}:${use.line}  ${JSON.stringify(use.key)}`)
      .join('\n')
    expect(missing, `Missing Chinese entries:\n${report}`).toEqual([])
  })
})
