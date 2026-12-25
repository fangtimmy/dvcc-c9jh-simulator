import { cp, rm } from 'node:fs/promises'

await rm('dist', { recursive: true, force: true })

const result = await Bun.build({
  entrypoints: ['index.html'],
  outdir: 'dist',
  minify: true,
  splitting: true,
})

if (!result.success) {
  for (const log of result.logs) console.error(log)
  process.exit(1)
}

await cp('public', 'dist', { recursive: true })

for (const output of result.outputs) {
  console.log(`${output.path.replace(`${process.cwd()}/`, '')}  ${(output.size / 1024).toFixed(2)} kB`)
}
