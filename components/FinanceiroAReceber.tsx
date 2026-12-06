'use client';

import { useState, type ReactNode } from 'react';

/* A receber — junta as receitas PJ não recebidas de TODOS os meses num lugar só.
   Antes, ao copiar o mês, a pendência antiga ficava escondida no mês velho.
   Uma linha por lançamento, agrupada por vencimento, com baixa direto na lista. */

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MESES_LONGOS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const fmt = (n: number) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const fmtK = (n: number) => n >= 1000 ? `R$ ${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : fmt(n);
const nrm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const mesLabel = (k: string) => { const [y, m] = k.split('-'); return `${MESES[+m - 1]}/${y.slice(2)}`; };
const dataCurta = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

// Régua de cobrança por dias de atraso
function acaoCobranca(dias: number) {
  if (dias <= 5) return { txt: 'Lembrete gentil no WhatsApp', cor: '#F0BE4B' };
  if (dias <= 15) return { txt: 'Cobrar e mandar link de pagamento', cor: '#F0BE4B' };
  if (dias <= 30) return { txt: 'Ligar e avisar que as entregas pausam', cor: '#FF8A4C' };
  return { txt: 'Pausar entregas e propor acordo', cor: 'var(--danger)' };
}

type Item = { monthKey: string; idx: number; cliente: string; valor: number; dias: number; venc: Date; semDia: boolean };

export default function FinanceiroAReceber({ db, eurRate, onMarcarRecebido }: {
  db: Record<string, any>;
  eurRate: number;
  onMarcarRecebido: (monthKey: string, idx: number, recebido: boolean) => void;
}) {
  const [copiado, setCopiado] = useState<string | null>(null);
  // Clique sem querer: o primeiro clique só pede confirmação
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const hoje = new Date();
  const d0 = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const fimSemana = new Date(d0.getTime() + 7 * 86400000);
  const mesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
  const toBRL = (r: any) => (parseFloat(r.valor) || 0) * (r.moeda === 'EUR' ? eurRate : 1);

  const itens: Item[] = [];
  Object.keys(db).filter(k => /^\d{4}-\d{2}$/.test(k) && k <= mesAtual).forEach(k => {
    const [y, m] = k.split('-').map(Number);
    (db[k]?.['rec-pj'] || []).forEach((r: any, idx: number) => {
      const valor = toBRL(r);
      if (r.recebido || valor <= 0) return;
      // Sem dia de pagamento: considera o último dia do mês
      const semDia = !Number(r.dia);
      const dia = Number(r.dia) || new Date(y, m, 0).getDate();
      const venc = new Date(y, m - 1, dia);
      const dias = Math.floor((d0.getTime() - venc.getTime()) / 86400000);
      itens.push({ monthKey: k, idx, cliente: (r.cliente || 'Sem nome').trim(), valor, dias, venc, semDia });
    });
  });

  // Progresso do mês atual
  const recMes = (db[mesAtual]?.['rec-pj'] || []).filter((r: any) => toBRL(r) > 0);
  const totalMes = recMes.reduce((s: number, r: any) => s + toBRL(r), 0);
  const recebidoMes = recMes.filter((r: any) => r.recebido).reduce((s: number, r: any) => s + toBRL(r), 0);
  const pct = totalMes > 0 ? Math.round((recebidoMes / totalMes) * 100) : 0;

  const porVenc = (a: Item, b: Item) => a.venc.getTime() - b.venc.getTime() || b.valor - a.valor;
  const atrasados = itens.filter(i => i.dias > 0 && !(i.semDia && i.monthKey === mesAtual)).sort((a, b) => b.dias - a.dias || b.valor - a.valor);
  const semDia = itens.filter(i => i.semDia && i.monthKey === mesAtual);
  const futuros = itens.filter(i => i.dias <= 0 && !(i.semDia && i.monthKey === mesAtual));
  const semana = futuros.filter(i => i.venc <= fimSemana).sort(porVenc);
  const depois = futuros.filter(i => i.venc > fimSemana).sort(porVenc);
  const soma = (arr: Item[]) => arr.reduce((s, i) => s + i.valor, 0);
  const totalAtraso = soma(atrasados);

  const copiarMensagem = (cliente: string) => {
    const doCliente = atrasados.filter(i => nrm(i.cliente) === nrm(cliente));
    const total = soma(doCliente);
    const linhas = doCliente.map(i => `• ${mesLabel(i.monthKey)}: ${fmt(i.valor)}`).join('\n');
    const plural = doCliente.length > 1;
    const msg = `Oi! Tudo bem? Passando para avisar que ${plural ? 'constam em aberto estes pagamentos' : 'consta em aberto este pagamento'}:\n${linhas}\n${plural ? `Total: ${fmt(total)}\n` : ''}\nConsegue me mandar o comprovante ou a previsão de pagamento? Obrigada!`;
    navigator.clipboard?.writeText(msg).then(() => {
      setCopiado(cliente);
      setTimeout(() => setCopiado(null), 2000);
    });
  };

  const btnRecebi = (i: Item) => {
    const key = i.monthKey + i.idx;
    const conf = confirmando === key;
    return (
      <button
        onClick={() => {
          if (!conf) { setConfirmando(key); setTimeout(() => setConfirmando(c => c === key ? null : c), 4000); return; }
          setConfirmando(null);
          onMarcarRecebido(i.monthKey, i.idx, true);
        }}
        onBlur={() => conf && setConfirmando(null)}
        style={conf
          ? { background: '#22C55E', border: '1px solid #22C55E', color: '#0b1a10', borderRadius: 6, padding: '5px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }
          : { background: 'transparent', border: '1px solid var(--line)', color: 'var(--text-soft)', borderRadius: 6, padding: '5px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
      >{conf ? 'Confirmar recebimento?' : 'Recebi'}</button>
    );
  };

  const linha = (i: Item, detalhe: ReactNode, extra?: ReactNode) => (
    <div key={i.monthKey + i.idx} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: '1px solid var(--line-soft)', flexWrap: 'wrap' }}>
      <div style={{ flex: '1 1 180px', minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.cliente}</div>
        <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 2 }}>{detalhe}</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
        <span style={{ fontFamily: 'JetBrains Mono,monospace', fontSize: 14, fontWeight: 600, minWidth: 80, textAlign: 'right' }}>{fmt(i.valor)}</span>
        {extra}
        {btnRecebi(i)}
      </div>
    </div>
  );

  const grupo = (titulo: string, cor: string, lista: Item[], render: (i: Item) => ReactNode) => lista.length > 0 && (
    <div className="block" style={{ borderLeft: `3px solid ${cor}` }}>
      <div className="block-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div className="block-title">{titulo} <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>({lista.length})</span></div>
        <div style={{ fontFamily: 'JetBrains Mono,monospace', fontWeight: 600, color: cor }}>{fmt(soma(lista))}</div>
      </div>
      <div className="block-body" style={{ paddingTop: 0 }}>{lista.map(render)}</div>
    </div>
  );

  const [, mAtual] = mesAtual.split('-').map(Number);
  const recebidosMes = (db[mesAtual]?.['rec-pj'] || [])
    .map((r: any, idx: number) => ({ idx, cliente: (r.cliente || 'Sem nome').trim(), valor: toBRL(r), recebido: r.recebido }))
    .filter((r: any) => r.recebido && r.valor > 0)
    .sort((a: any, b: any) => a.cliente.localeCompare(b.cliente));

  return (
    <section>
      <h2 className="section-title">A receber</h2>
      <p className="section-sub">O que falta entrar, por data de vencimento</p>

      <div className="block">
        <div className="block-body">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <div style={{ fontSize: 13, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '.06em' }}>{MESES_LONGOS[mAtual - 1]}</div>
            <div style={{ fontSize: 14 }}><b>{fmtK(recebidoMes)}</b> <span style={{ color: 'var(--text-dim)' }}>de {fmtK(totalMes)} · {pct}%</span></div>
          </div>
          <div style={{ height: 10, borderRadius: 99, background: 'var(--bg-2)', border: '1px solid var(--line)', overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: '#22C55E', borderRadius: 99, transition: 'width .3s' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 12, marginTop: 16 }}>
            <div><div style={{ fontSize: 11, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Recebido</div><div style={{ fontSize: 20, fontWeight: 700, color: '#22C55E' }}>{fmtK(recebidoMes)}</div></div>
            <div><div style={{ fontSize: 11, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Falta receber</div><div style={{ fontSize: 20, fontWeight: 700, color: 'var(--warn)' }}>{fmtK(soma(itens))}</div></div>
            <div><div style={{ fontSize: 11, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Atrasado</div><div style={{ fontSize: 20, fontWeight: 700, color: totalAtraso > 0 ? 'var(--danger)' : 'var(--text-dim)' }}>{fmtK(totalAtraso)}</div></div>
          </div>
        </div>
      </div>

      {itens.length === 0 && <div className="empty">Tudo recebido. 🎉</div>}

      {grupo('🔴 Atrasados', 'var(--danger)', atrasados, i => {
        const acao = acaoCobranca(i.dias);
        const key = nrm(i.cliente);
        return linha(i,
          <span><span style={{ color: acao.cor, fontWeight: 600 }}>{i.dias}d de atraso</span> · {mesLabel(i.monthKey)} · venceu {dataCurta(i.venc)} · {acao.txt}</span>,
          <button className="btn" title="Copiar mensagem de cobrança" style={{ fontSize: 12, padding: '5px 8px' }} onClick={() => copiarMensagem(i.cliente)}>
            {copiado === i.cliente || nrm(copiado || '') === key ? '✓' : '📋'}
          </button>
        );
      })}

      {grupo(`🟡 Esta semana (até ${dataCurta(fimSemana)})`, 'var(--warn)', semana, i =>
        linha(i, <span>{i.dias === 0 ? 'vence hoje' : `dia ${i.venc.getDate()} · em ${-i.dias}d`}{i.monthKey !== mesAtual ? ` · ${mesLabel(i.monthKey)}` : ''}</span>)
      )}

      {grupo('⚪ Próximas semanas', 'var(--line)', depois, i =>
        linha(i, <span>dia {i.venc.getDate()} · em {-i.dias}d</span>)
      )}

      {grupo('⚪ Sem dia definido', 'var(--line)', semDia, i =>
        linha(i, <span>{mesLabel(i.monthKey)} · sem dia de pagamento</span>)
      )}
      {recebidosMes.length > 0 && (
        <div className="block" style={{ borderLeft: '3px solid #22C55E' }}>
          <div className="block-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div className="block-title">✅ Recebidos em {MESES_LONGOS[mAtual - 1].toLowerCase()} <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>({recebidosMes.length})</span></div>
            <div style={{ fontFamily: 'JetBrains Mono,monospace', fontWeight: 600, color: '#22C55E' }}>{fmt(recebidoMes)}</div>
          </div>
          <div className="block-body" style={{ paddingTop: 0 }}>
            {recebidosMes.map((r: any) => (
              <div key={r.idx} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: '1px solid var(--line-soft)', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 180px', minWidth: 0, fontSize: 14, color: 'var(--text-soft)' }}>{r.cliente}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
                  <span style={{ fontFamily: 'JetBrains Mono,monospace', fontSize: 14, color: '#22C55E', minWidth: 80, textAlign: 'right' }}>{fmt(r.valor)}</span>
                  <button className="btn" title="Voltar para a receber" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => onMarcarRecebido(mesAtual, r.idx, false)}>↩ Desfazer</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
