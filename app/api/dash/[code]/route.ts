import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: { code: string } }) {
  const { data, error } = await supabaseAdmin()
    .from('client_dashboards').select('*').eq('dash_code', params.code).maybeSingle();
  if (error) return NextResponse.json({ error: 'Erro ao carregar' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 });
  return NextResponse.json(data);
}
