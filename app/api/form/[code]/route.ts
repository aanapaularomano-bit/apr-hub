import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

const FIELDS = [
  'nome_socio', 'nome_empresa', 'email', 'whatsapp', 'site_instagram', 'cnpj', 'cpf_socio', 'rg',
  'endereco_cep', 'profissao', 'estado_civil', 'dia_pagamento', 'produto_servico', 'publico_alvo',
  'orcamento_trafego', 'objetivos', 'concorrentes', 'historico', 'dados_bancarios', 'tipo_cobranca', 'observacoes',
] as const;

export async function GET(_req: Request, { params }: { params: { code: string } }) {
  const { data, error } = await supabaseAdmin()
    .from('client_forms').select(['status', ...FIELDS].join(',')).eq('form_code', params.code).maybeSingle();
  if (error) return NextResponse.json({ error: 'Erro ao carregar' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 });
  return NextResponse.json(data);
}

export async function POST(req: Request, { params }: { params: { code: string } }) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 });
  const update: Record<string, string> = {};
  for (const f of FIELDS) if (typeof body[f] === 'string') update[f] = body[f].slice(0, 5000);
  const { data, error } = await supabaseAdmin()
    .from('client_forms')
    .update({ ...update, status: 'preenchido', updated_at: new Date().toISOString() })
    .eq('form_code', params.code).select('id');
  if (error) return NextResponse.json({ error: 'Erro ao salvar' }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
