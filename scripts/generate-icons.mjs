/**
 * Gera os ícones do PWA a partir de um único SVG.
 * Rode com: npm run icons
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

const OUT = join(process.cwd(), 'public', 'icons')

const logo = (size, padding) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3b6ee0"/>
      <stop offset="100%" stop-color="#1f3f9e"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${padding ? 0 : 112}" fill="url(#g)"/>
  <g transform="translate(256 256) scale(${padding ? 0.72 : 0.86}) translate(-256 -256)">
    <!-- Carroceria -->
    <rect x="116" y="150" width="280" height="190" rx="32" fill="#fff"/>
    <!-- Janelas -->
    <rect x="146" y="180" width="100" height="66" rx="12" fill="#1f3f9e"/>
    <rect x="266" y="180" width="100" height="66" rx="12" fill="#1f3f9e"/>
    <!-- Faixa -->
    <rect x="116" y="268" width="280" height="20" fill="#3b6ee0"/>
    <!-- Rodas -->
    <circle cx="172" cy="352" r="30" fill="#fff"/>
    <circle cx="172" cy="352" r="13" fill="#1f3f9e"/>
    <circle cx="340" cy="352" r="30" fill="#fff"/>
    <circle cx="340" cy="352" r="13" fill="#1f3f9e"/>
    <!-- Traços de velocidade -->
    <rect x="46" y="196" width="54" height="16" rx="8" fill="#fff" opacity="0.75"/>
    <rect x="26" y="238" width="74" height="16" rx="8" fill="#fff" opacity="0.5"/>
    <rect x="56" y="280" width="44" height="16" rx="8" fill="#fff" opacity="0.3"/>
  </g>
</svg>`

await mkdir(OUT, { recursive: true })

const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, maskable: true },
]

for (const { file, size, maskable } of targets) {
  await sharp(Buffer.from(logo(size, maskable)))
    .resize(size, size)
    .png()
    .toFile(join(OUT, file))
  console.log(`✓ icons/${file}`)
}

await writeFile(join(OUT, 'logo.svg'), logo(512, false).trim())
console.log('✓ icons/logo.svg')
