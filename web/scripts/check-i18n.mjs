// FR-14: fail if a translation key exists in one language file but not the other,
// or if a translation is empty. Run: npm run check:i18n
import { readFileSync } from 'node:fs'

const LANGS = ['kk', 'ru']
const dir = new URL('../src/i18n/', import.meta.url)

/** {"a": {"b": "x"}} -> Map { "a.b" => "x" } */
function flatten(obj, prefix = '', out = new Map()) {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value !== null && typeof value === 'object') flatten(value, path, out)
    else out.set(path, value)
  }
  return out
}

const files = Object.fromEntries(
  LANGS.map((lang) => [lang, flatten(JSON.parse(readFileSync(new URL(`${lang}.json`, dir))))]),
)
const allKeys = new Set(LANGS.flatMap((lang) => [...files[lang].keys()]))

const errors = []
for (const lang of LANGS) {
  for (const key of allKeys) {
    if (!files[lang].has(key)) errors.push(`Missing in ${lang}.json: ${key}`)
    else if (typeof files[lang].get(key) !== 'string' || files[lang].get(key).trim() === '')
      errors.push(`Empty or non-string in ${lang}.json: ${key}`)
  }
}

if (errors.length > 0) {
  console.error(errors.join('\n'))
  console.error(`\ni18n check failed: ${errors.length} problem(s).`)
  process.exit(1)
}
console.log(`i18n check passed: ${allKeys.size} keys in ${LANGS.join(', ')}.`)
