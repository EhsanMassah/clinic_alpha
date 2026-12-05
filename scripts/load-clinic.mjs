/** Loads src/config/clinic.ts in Node (it has no runtime imports) for build scripts. */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { transform } from 'esbuild'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export async function loadTsModule(relativePath) {
  const source = readFileSync(resolve(root, relativePath), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'esm' })
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
}

export async function loadClinic() {
  return (await loadTsModule('src/config/clinic.ts')).CLINIC
}

/** Every fact with its dotted path. */
export function allFacts(node, path = []) {
  if (!node || typeof node !== 'object') return []
  if ('status' in node && 'essential' in node && 'label' in node) return [{ path: path.join('.'), fact: node }]
  return Object.entries(node).flatMap(([key, child]) => allFacts(child, [...path, key]))
}

export const isVerified = (fact) => fact.status === 'verified' && fact.value !== null && fact.value !== undefined
