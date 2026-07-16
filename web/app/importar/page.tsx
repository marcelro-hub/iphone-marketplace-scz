'use client'
import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { UploadCloud, FileSpreadsheet } from 'lucide-react'

interface Result {
  filas: number; importados: number; omitidos: number
  conModelo: number; conBateria: number; conPrecio: number; aRevisar: number
}

export default function ImportPage() {
  const router = useRouter()
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  async function upload() {
    if (!file) return
    setUploading(true); setError(''); setResult(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/listings/import', { method: 'POST', body: fd })
      const data = await res.json()
      if (data.error) { setError(data.error); setUploading(false); return }
      setResult(data)
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
      router.refresh()
    } catch {
      setError('Error al subir el archivo')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-800">Importar Excel / CSV</h1>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <label
          className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-xl p-8 cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/40 transition-colors"
        >
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={e => { setFile(e.target.files?.[0] ?? null); setResult(null); setError('') }}
          />
          {file ? (
            <>
              <FileSpreadsheet className="w-8 h-8 text-emerald-600" />
              <span className="text-sm font-medium text-slate-700">{file.name}</span>
              <span className="text-xs text-slate-400">{(file.size / 1024).toFixed(0)} KB</span>
            </>
          ) : (
            <>
              <UploadCloud className="w-8 h-8 text-slate-400" />
              <span className="text-sm text-slate-500">Hacé clic para elegir un archivo</span>
            </>
          )}
        </label>

        {error && <div className="text-sm bg-red-50 text-red-700 rounded-lg px-3 py-2">{error}</div>}

        <button
          onClick={upload}
          disabled={!file || uploading}
          className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium px-5 py-2 rounded-lg"
        >
          {uploading ? 'Procesando...' : 'Importar a la base de datos'}
        </button>

        {result && (
          <div className="bg-emerald-50 rounded-lg p-4 text-sm">
            <p className="font-semibold text-emerald-800 mb-2">✓ Importación completada</p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-slate-700">
              <span>Filas en el archivo:</span><span className="font-medium">{result.filas}</span>
              <span>Importados a la base:</span><span className="font-medium text-emerald-700">{result.importados}</span>
              <span>Omitidos (sin iPhone):</span><span className="font-medium">{result.omitidos}</span>
              <span>Con modelo detectado:</span><span className="font-medium">{result.conModelo}</span>
              <span>Con batería detectada:</span><span className="font-medium">{result.conBateria}</span>
              <span>Con precio válido:</span><span className="font-medium">{result.conPrecio}</span>
              <span>A revisar:</span><span className="font-medium text-amber-600">{result.aRevisar}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
