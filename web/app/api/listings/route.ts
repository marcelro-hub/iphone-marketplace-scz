import { NextResponse } from 'next/server'
import { loadListings } from '@/lib/data'

export async function GET() {
  const data = await loadListings()
  return NextResponse.json(data)
}
