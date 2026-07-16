// Normalización de colores: mapea traducciones/errores ("lila", "morado",
// "purple") a la familia de color, y luego al nombre OFICIAL según el modelo.

// Sinónimos → token de familia (orden: más específico primero).
const SYN: [RegExp, string][] = [
  [/desert titanium|titanio (?:del )?desierto|titanio arena/, 'titdesert'],
  [/natural titanium|titanio natural/, 'titnatural'],
  [/white titanium|titanio blanco/, 'titwhite'],
  [/black titanium|titanio negro/, 'titblack'],
  [/blue titanium|titanio azul/, 'titblue'],
  [/deep purple|morado oscuro/, 'purple'],
  [/space black|negro espacial/, 'dark'],
  [/space gr[ae]y|gris espacial/, 'dark'],
  [/grafito|graphite/, 'dark'],
  [/midnight green|verde noche|verde medianoche/, 'midnightgreen'],
  [/midnight|medianoche/, 'midnight'],
  [/starlight|luz estelar|blanco estelar/, 'starlight'],
  [/sierra blue|azul sierra/, 'sierrablue'],
  [/pacific blue|azul pac[íi]fico/, 'pacificblue'],
  [/mist blue|azul niebla/, 'mistblue'],
  [/deep blue|azul oscuro/, 'deepblue'],
  [/alpine green|verde alpino/, 'alpinegreen'],
  [/sage|verde salvia/, 'sage'],
  [/teal|verde azulado|cian/, 'teal'],
  [/ultramarine|ultramarino|ultramar/, 'ultramarine'],
  [/cosmic orange|naranja c[óo]smico|naranja/, 'orange'],
  [/lavender|lavanda/, 'lavender'],
  [/coral/, 'coral'],
  [/amarillo|yellow/, 'yellow'],
  [/lila|p[uú]rpura|purpura|violeta|morado|purple/, 'purple'],
  [/rosa|pink/, 'pink'],
  [/(?:product\s*)?red|\brojo\b/, 'red'],
  [/dorado|oro|\bgold\b/, 'gold'],
  [/plata|plateado|silver/, 'silver'],
  [/negro|black/, 'black'],
  [/blanco|white/, 'white'],
  [/verde|green/, 'green'],
  [/azul|blue/, 'blue'],
]

// Nombre oficial genérico de cada familia (cuando el modelo no necesita override).
const GENERIC: Record<string, string> = {
  titdesert: 'Desert Titanium', titnatural: 'Natural Titanium', titwhite: 'White Titanium',
  titblack: 'Black Titanium', titblue: 'Blue Titanium',
  purple: 'Purple', dark: 'Space Black', midnight: 'Midnight', starlight: 'Starlight',
  sierrablue: 'Sierra Blue', pacificblue: 'Pacific Blue', mistblue: 'Mist Blue', deepblue: 'Deep Blue',
  alpinegreen: 'Alpine Green', midnightgreen: 'Midnight Green', sage: 'Sage', teal: 'Teal',
  ultramarine: 'Ultramarine', orange: 'Cosmic Orange', lavender: 'Lavender', coral: 'Coral',
  yellow: 'Yellow', pink: 'Pink', red: '(PRODUCT)RED', gold: 'Gold', silver: 'Silver',
  black: 'Black', white: 'White', green: 'Green', blue: 'Blue',
}

// Overrides por modelo: familia → nombre oficial real de ese modelo.
const M: Record<string, Record<string, string>> = {}
const set = (models: string[], map: Record<string, string>) => models.forEach(m => (M[m] = map))

set(['iPhone X', 'iPhone XS', 'iPhone XS Max'], { dark: 'Space Gray', black: 'Space Gray' })
set(['iPhone 11 Pro', 'iPhone 11 Pro Max'], { dark: 'Space Gray', black: 'Space Gray', green: 'Midnight Green', midnightgreen: 'Midnight Green' })
set(['iPhone 12 Pro', 'iPhone 12 Pro Max'], { dark: 'Graphite', black: 'Graphite', blue: 'Pacific Blue', pacificblue: 'Pacific Blue' })
set(['iPhone 13', 'iPhone 13 Mini'], { black: 'Midnight', dark: 'Midnight' })
set(['iPhone 13 Pro', 'iPhone 13 Pro Max'], { dark: 'Graphite', black: 'Graphite', blue: 'Sierra Blue', sierrablue: 'Sierra Blue', green: 'Alpine Green', alpinegreen: 'Alpine Green' })
set(['iPhone 14', 'iPhone 14 Plus'], { black: 'Midnight', dark: 'Midnight' })
set(['iPhone 14 Pro', 'iPhone 14 Pro Max'], { dark: 'Space Black', black: 'Space Black', purple: 'Deep Purple' })
set(['iPhone 15 Pro', 'iPhone 15 Pro Max'], { titnatural: 'Natural Titanium', titblue: 'Blue Titanium', titwhite: 'White Titanium', titblack: 'Black Titanium', dark: 'Black Titanium', black: 'Black Titanium', blue: 'Blue Titanium', white: 'White Titanium', silver: 'Natural Titanium' })
set(['iPhone 16 Pro', 'iPhone 16 Pro Max'], { titnatural: 'Natural Titanium', titwhite: 'White Titanium', titblack: 'Black Titanium', titdesert: 'Desert Titanium', dark: 'Black Titanium', black: 'Black Titanium', white: 'White Titanium', gold: 'Desert Titanium' })

function familyOf(text: string): string | null {
  const t = text.toLowerCase()
  for (const [re, fam] of SYN) if (re.test(t)) return fam
  return null
}

/** Color oficial del modelo a partir de texto libre (traducciones/errores). */
export function normalizeColor(model: string | null, text: string): string | null {
  const fam = familyOf(text)
  if (!fam) return null
  const m = model ? M[model] : null
  return (m && m[fam]) || GENERIC[fam] || null
}
