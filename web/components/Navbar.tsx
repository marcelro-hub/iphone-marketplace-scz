'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Settings } from 'lucide-react'
import RefreshButton from './RefreshButton'

const links = [
  { href: '/',          label: 'Dashboard' },
  { href: '/listings',  label: 'Anuncios'  },
  { href: '/agregar',   label: 'Agregar'   },
  { href: '/importar',  label: 'Importar'  },
  { href: '/review',    label: 'Revisión'  },
]

export default function Navbar() {
  const path = usePathname()
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
      <div className="max-w-7xl mx-auto px-4 flex items-center gap-6 h-14">
        <span className="font-bold text-slate-800 text-sm tracking-tight">📱 iPhone SCZ</span>
        <nav className="flex gap-1">
          {links.map(l => (
            <Link
              key={l.href}
              href={l.href}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                path === l.href
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <RefreshButton />
          <Link href="/configuracion" title="Configuración"
            className={`p-1.5 rounded-md transition-colors ${path === '/configuracion' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
            <Settings className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </header>
  )
}
