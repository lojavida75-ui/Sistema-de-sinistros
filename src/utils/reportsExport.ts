import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { formatDateBR } from './storage';
import {
  formatCurrencyBRL,
  type EnrichedClaimReportRow,
  type ReportAnalyticsSnapshot,
  type ReportFilters,
  type ReportTabKey,
} from './reportsEngine';

const TAB_LABELS: Record<ReportTabKey, string> = {
  geral: 'Andamento Geral de Sinistros',
  companhias: 'Ranking e Tempo Medio por Companhia',
  funil: 'Funil de Etapas e Sinistros Parados',
  pendencias: 'Pendencias de Documentos e Boletos',
  mensal: 'Evolucao Mensal e Sinistralidade por Tipo',
  cobrancas: 'Cobrancas, Responsaveis e Oficinas',
};

function sanitizePdfText(value: string): string {
  return value
    .replace(/[—–]/g, '-')
    .replace(/·/g, '|')
    .replace(/[•]/g, '*')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerFileDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatFiltersDescription(filters: ReportFilters, referenceDateYmd: string): string {
  const parts: string[] = [];
  const scopeLabel =
    filters.statusScope === 'em_andamento'
      ? 'Em andamento'
      : filters.statusScope === 'encerrados'
      ? 'Encerrados'
      : 'Todos';
  parts.push(`Situação: ${scopeLabel}`);
  parts.push(`Data atual ref.: ${formatDateBR(referenceDateYmd)}`);
  if (filters.insurer !== 'Todas') parts.push(`Cia: ${filters.insurer}`);
  if (filters.policyType !== 'Todos') parts.push(`Ramo: ${filters.policyType}`);
  if (filters.occurrenceType !== 'Todos') parts.push(`Tipo: ${filters.occurrenceType}`);
  if (filters.stage !== 'Todas') parts.push(`Etapa: ${filters.stage}`);
  if (filters.dateFrom || filters.dateTo) {
    const fieldLabel =
      filters.dateField === 'aviso'
        ? 'Aviso'
        : filters.dateField === 'sinistro'
        ? 'Sinistro'
        : 'Entrada';
    parts.push(
      `Período (${fieldLabel}): ${filters.dateFrom ? formatDateBR(filters.dateFrom) : '...'} a ${
        filters.dateTo ? formatDateBR(filters.dateTo) : '...'
      }`
    );
  }
  if (filters.searchQuery.trim()) parts.push(`Busca: "${filters.searchQuery.trim()}"`);
  return parts.join(' | ');
}

interface TabularExportData {
  title: string;
  headers: string[];
  colWeights: number[];
  rows: string[][];
}

function buildTabularExport(
  activeTab: ReportTabKey,
  rows: EnrichedClaimReportRow[],
  analytics: ReportAnalyticsSnapshot,
  referenceDateYmd: string
): TabularExportData {
  switch (activeTab) {
    case 'companhias':
      return {
        title: TAB_LABELS.companhias,
        headers: [
          'Companhia',
          'Total',
          'Em Andam.',
          'Encerrados',
          'Sem Aviso',
          'Media Dias (Aviso)',
          'Max Dias',
          'SLA Atraso',
          'No Prazo %',
          'Docs Pend.',
          'Parados',
        ],
        colWeights: [2.4, 0.7, 0.9, 0.9, 0.9, 1.3, 0.8, 0.9, 0.9, 0.9, 0.8],
        rows: analytics.insurerRankings.map((r) => [
          r.insurer,
          String(r.total),
          String(r.active),
          String(r.closed),
          String(r.awaitingNotice),
          r.avgDaysSinceNotice !== null ? `${r.avgDaysSinceNotice}d` : '-',
          r.maxDaysSinceNotice !== null ? `${r.maxDaysSinceNotice}d` : '-',
          String(r.slaOverdue),
          r.slaCompliancePct !== null ? `${r.slaCompliancePct}%` : '-',
          String(r.pendingDocsClaims),
          String(r.stalled),
        ]),
      };

    case 'funil':
      return {
        title: TAB_LABELS.funil,
        headers: [
          'Etapa do Funil',
          'Sinistros',
          'Participacao',
          'Media Dias (Aviso)',
          'Media Dias (Entrada)',
          'SLA em Atraso',
        ],
        colWeights: [2.8, 1, 1, 1.4, 1.4, 1.2],
        rows: analytics.stageFunnel.map((s) => [
          s.stage,
          String(s.count),
          `${s.sharePct}%`,
          s.avgDaysSinceNotice !== null ? `${s.avgDaysSinceNotice}d` : '-',
          s.avgDaysSinceEntry !== null ? `${s.avgDaysSinceEntry}d` : '-',
          String(s.slaOverdueCount),
        ]),
      };

    case 'pendencias':
      return {
        title: TAB_LABELS.pendencias,
        headers: [
          'Protocolo',
          'Segurado',
          'Companhia',
          'Ramo / Tipo',
          'Docs (Rec/Tot)',
          'Pendencias Checklist',
          'Boleto',
          'Dias (Aviso)',
        ],
        colWeights: [1.1, 1.8, 1.3, 1.5, 1.0, 2.3, 1.0, 1.0],
        rows: rows
          .filter((r) => r.docsPendingCount > 0 || r.boletoStatus !== 'Pago')
          .map((r) => [
            r.claim.protocol,
            r.claim.clientName,
            r.insurer,
            `${r.policyType} - ${r.effectiveTypeLabel}`,
            `${r.docsReceived}/${r.docsTotal}`,
            r.missingDocsLabels.length > 0 ? r.missingDocsLabels.slice(0, 3).join(', ') : 'Completo',
            r.boletoStatus,
            r.daysSinceNotice !== null ? `${r.daysSinceNotice}d` : 'Aguard. aviso',
          ]),
      };

    case 'mensal':
      return {
        title: TAB_LABELS.mensal,
        headers: [
          'Tipo de Ocorrencia / Cobertura',
          'Total',
          'Em Andam.',
          'Encerrados',
          'Participacao',
          'Media Dias (Aviso)',
          'Prejuizo Estimado',
        ],
        colWeights: [2.6, 0.8, 0.9, 0.9, 1.0, 1.3, 1.5],
        rows: analytics.occurrenceTypeBreakdown.map((t) => [
          t.label,
          String(t.count),
          String(t.active),
          String(t.closed),
          `${t.sharePct}%`,
          t.avgDaysSinceNotice !== null ? `${t.avgDaysSinceNotice}d` : '-',
          t.totalEstimatedLoss > 0 ? formatCurrencyBRL(t.totalEstimatedLoss) : '-',
        ]),
      };

    case 'cobrancas':
      return {
        title: TAB_LABELS.cobrancas,
        headers: [
          'Responsavel / Oficina',
          'Categoria',
          'Total Sinistros',
          'Em Andam.',
          'Encerrados',
          'Atrasos / Parados',
          'Cobrancas',
          'Media Dias (Aviso)',
        ],
        colWeights: [2.2, 1.1, 1.0, 0.9, 0.9, 1.2, 1.0, 1.3],
        rows: [
          ...analytics.responsibles.map((resp) => [
            resp.responsible,
            'Responsavel',
            String(resp.total),
            String(resp.active),
            String(resp.closed),
            `${resp.overdueSteps} atras. / ${resp.stalled} par.`,
            String(resp.chargesCount),
            resp.avgDaysSinceNotice !== null ? `${resp.avgDaysSinceNotice}d` : '-',
          ]),
          ...analytics.workshops.map((shop) => [
            `${shop.shopName} (${shop.city})`,
            'Oficina',
            String(shop.totalClaims),
            String(shop.activeClaims),
            String(shop.closedClaims),
            `${shop.overdueClaims} atraso(s)`,
            '-',
            shop.avgDaysSinceNotice !== null ? `${shop.avgDaysSinceNotice}d` : '-',
          ]),
        ],
      };

    case 'geral':
    default:
      return {
        title: TAB_LABELS.geral,
        headers: [
          'Protocolo / N Cia',
          'Segurado',
          'Companhia',
          'Ramo / Tipo',
          'Dt. Sinistro',
          'Dt. Entrada',
          'Dt. Aviso Cia',
          'Dt. Atual / Enc.',
          'Dias (Aviso)',
          'Etapa',
          'SLA / Status',
        ],
        colWeights: [1.3, 1.7, 1.2, 1.6, 0.95, 0.95, 0.95, 1.0, 0.95, 1.4, 1.2],
        rows: rows.map((r) => [
          r.claim.insurerClaimNumber
            ? `${r.claim.protocol} (${r.claim.insurerClaimNumber})`
            : r.claim.protocol,
          r.claim.vehiclePlate
            ? `${r.claim.clientName} [${r.claim.vehiclePlate}]`
            : r.claim.clientName,
          r.insurer,
          `${r.policyType} - ${r.effectiveTypeLabel}`,
          formatDateBR(r.occurrenceDateYmd),
          formatDateBR(r.entryDateYmd),
          r.notifiedDateYmd ? formatDateBR(r.notifiedDateYmd) : 'Aguard. aviso',
          r.isClosed
            ? `${formatDateBR(r.endOrRefDateYmd)} (Enc.)`
            : formatDateBR(referenceDateYmd),
          r.daysSinceNotice !== null
            ? `${r.daysSinceNotice}d`
            : `Sem aviso (${r.daysSinceEntry}d ent.)`,
          r.claim.stage,
          r.sla.label,
        ]),
      };
  }
}

export function exportReportToCsv(
  activeTab: ReportTabKey,
  rows: EnrichedClaimReportRow[],
  analytics: ReportAnalyticsSnapshot,
  filters: ReportFilters,
  referenceDateYmd: string
): string {
  const data = buildTabularExport(activeTab, rows, analytics, referenceDateYmd);
  const lines: string[] = [];

  lines.push(escapeCsvCell(`SinistroFlow - Dilamar Corretora | ${data.title}`));
  lines.push(escapeCsvCell(formatFiltersDescription(filters, referenceDateYmd)));
  lines.push('');
  lines.push(data.headers.map(escapeCsvCell).join(';'));
  for (const row of data.rows) {
    lines.push(row.map(escapeCsvCell).join(';'));
  }

  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const fileName = `relatorio-sinistros-${activeTab}-${referenceDateYmd}.csv`;
  triggerFileDownload(blob, fileName);
  return fileName;
}

export async function exportReportToPdf(
  activeTab: ReportTabKey,
  rows: EnrichedClaimReportRow[],
  analytics: ReportAnalyticsSnapshot,
  filters: ReportFilters,
  referenceDateYmd: string
): Promise<string> {
  const data = buildTabularExport(activeTab, rows, analytics, referenceDateYmd);
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Landscape A4
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const marginX = 32;
  const marginTop = 34;
  const marginBottom = 34;
  const contentWidth = pageWidth - marginX * 2;

  const totalWeight = data.colWeights.reduce((acc, w) => acc + w, 0);
  const colWidths = data.colWeights.map((w) => (w / totalWeight) * contentWidth);

  const truncateToWidth = (text: string, maxWidth: number, fontSize: number, bold = false) => {
    const clean = sanitizePdfText(text);
    const font = bold ? fontBold : fontRegular;
    if (font.widthOfTextAtSize(clean, fontSize) <= maxWidth) return clean;
    let out = clean;
    while (out.length > 3 && font.widthOfTextAtSize(`${out}...`, fontSize) > maxWidth) {
      out = out.slice(0, -1);
    }
    return `${out}...`;
  };

  const pages: ReturnType<PDFDocument['addPage']>[] = [];
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  pages.push(page);
  let y = pageHeight - marginTop;

  const drawTableHeader = () => {
    const headerH = 22;
    page.drawRectangle({
      x: marginX,
      y: y - headerH,
      width: contentWidth,
      height: headerH,
      color: rgb(0.06, 0.09, 0.16),
    });

    let x = marginX;
    for (let i = 0; i < data.headers.length; i += 1) {
      const label = truncateToWidth(data.headers[i], colWidths[i] - 6, 7.5, true);
      page.drawText(label, {
        x: x + 3,
        y: y - 14.5,
        size: 7.5,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
      x += colWidths[i];
    }
    y -= headerH;
  };

  // Document Header (Page 1)
  page.drawText(sanitizePdfText('Dilamar Corretora · SinistroFlow'), {
    x: marginX,
    y,
    size: 9,
    font: fontBold,
    color: rgb(0.39, 0.45, 0.55),
  });
  y -= 18;
  page.drawText(sanitizePdfText(data.title), {
    x: marginX,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  y -= 15;
  page.drawText(
    truncateToWidth(formatFiltersDescription(filters, referenceDateYmd), contentWidth, 8.5),
    {
      x: marginX,
      y,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.35, 0.41, 0.5),
    }
  );
  y -= 14;

  // Compact 4-KPI Summary Strip
  const kpiHeight = 36;
  const kpiBoxW = contentWidth / 4;
  const kpiItems = [
    {
      label: 'Sinistros no recorte',
      value: `${analytics.kpis.total} (${analytics.kpis.activeCount} ativos · ${analytics.kpis.closedCount} enc.)`,
    },
    {
      label: 'Media dias (desde aviso)',
      value:
        analytics.kpis.avgDaysSinceNotice !== null
          ? `${analytics.kpis.avgDaysSinceNotice} dias (mediana ${analytics.kpis.medianDaysSinceNotice ?? '-'}d)`
          : 'Sem avisos no recorte',
    },
    {
      label: 'Atrasos SLA / Sem aviso',
      value: `${analytics.kpis.slaOverdueCount} atraso(s) · ${analytics.kpis.awaitingNoticeCount} aguard. aviso`,
    },
    {
      label: 'Pendencias (Docs / Parados)',
      value: `${analytics.kpis.pendingDocsClaimsCount} docs pend. · ${analytics.kpis.stalledCount} parado(s)`,
    },
  ];

  page.drawRectangle({
    x: marginX,
    y: y - kpiHeight,
    width: contentWidth,
    height: kpiHeight,
    borderColor: rgb(0.84, 0.87, 0.91),
    borderWidth: 0.75,
    color: rgb(0.97, 0.98, 0.99),
  });

  kpiItems.forEach((item, idx) => {
    const bx = marginX + idx * kpiBoxW;
    if (idx > 0) {
      page.drawLine({
        start: { x: bx, y },
        end: { x: bx, y: y - kpiHeight },
        thickness: 0.75,
        color: rgb(0.84, 0.87, 0.91),
      });
    }
    page.drawText(sanitizePdfText(item.label), {
      x: bx + 8,
      y: y - 13,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.39, 0.45, 0.55),
    });
    page.drawText(truncateToWidth(item.value, kpiBoxW - 14, 9.5, true), {
      x: bx + 8,
      y: y - 27,
      size: 9.5,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
  });

  y -= kpiHeight + 14;
  drawTableHeader();

  const rowH = 19;
  for (let rIdx = 0; rIdx < data.rows.length; rIdx += 1) {
    if (y - rowH < marginBottom + 16) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      pages.push(page);
      y = pageHeight - marginTop;
      drawTableHeader();
    }

    if (rIdx % 2 === 1) {
      page.drawRectangle({
        x: marginX,
        y: y - rowH,
        width: contentWidth,
        height: rowH,
        color: rgb(0.97, 0.98, 0.99),
      });
    }

    const row = data.rows[rIdx];
    let x = marginX;
    for (let cIdx = 0; cIdx < row.length; cIdx += 1) {
      const cellText = truncateToWidth(row[cIdx] ?? '', colWidths[cIdx] - 6, 7.5);
      page.drawText(cellText, {
        x: x + 3,
        y: y - 13,
        size: 7.5,
        font: fontRegular,
        color: rgb(0.12, 0.16, 0.23),
      });
      x += colWidths[cIdx];
    }

    page.drawLine({
      start: { x: marginX, y: y - rowH },
      end: { x: marginX + contentWidth, y: y - rowH },
      thickness: 0.4,
      color: rgb(0.89, 0.91, 0.94),
    });

    y -= rowH;
  }

  if (data.rows.length === 0) {
    page.drawText('Nenhum registro encontrado para os filtros aplicados.', {
      x: marginX + 8,
      y: y - 16,
      size: 9,
      font: fontRegular,
      color: rgb(0.45, 0.5, 0.58),
    });
  }

  const generatedStr = new Date().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  pages.forEach((p, idx) => {
    p.drawText(
      sanitizePdfText(
        `Gerado em ${generatedStr} · Dilamar Corretora / SinistroFlow · Pagina ${idx + 1} de ${pages.length}`
      ),
      {
        x: marginX,
        y: 16,
        size: 7.5,
        font: fontRegular,
        color: rgb(0.47, 0.53, 0.6),
      }
    );
  });

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
  const fileName = `relatorio-sinistros-${activeTab}-${referenceDateYmd}.pdf`;
  triggerFileDownload(blob, fileName);
  return fileName;
}

export function buildWhatsAppReportSummary(
  activeTab: ReportTabKey,
  rows: EnrichedClaimReportRow[],
  analytics: ReportAnalyticsSnapshot,
  filters: ReportFilters,
  referenceDateYmd: string
): string {
  const { kpis } = analytics;
  const lines: string[] = [];

  lines.push(`*RELATÓRIO DE SINISTROS — DILAMAR CORRETORA*`);
  lines.push(`Visão: *${TAB_LABELS[activeTab]}*`);
  lines.push(`Data de referência: ${formatDateBR(referenceDateYmd)}`);
  if (filters.insurer !== 'Todas') lines.push(`Companhia: ${filters.insurer}`);
  if (filters.policyType !== 'Todos') lines.push(`Ramo: ${filters.policyType}`);
  lines.push('');

  lines.push(`*RESUMO GERAL*`);
  lines.push(`• Total no recorte: *${kpis.total}* (${kpis.activeCount} em andamento · ${kpis.closedCount} encerrados)`);
  lines.push(
    `• Média em andamento (desde aviso à cia): *${
      kpis.avgDaysSinceNotice !== null ? `${kpis.avgDaysSinceNotice} dias` : '—'
    }*${kpis.maxDaysSinceNotice !== null ? ` (máx. ${kpis.maxDaysSinceNotice}d)` : ''}`
  );
  lines.push(`• SLA em atraso: *${kpis.slaOverdueCount}* · Aguardando aviso: *${kpis.awaitingNoticeCount}*`);
  lines.push(`• Docs pendentes: *${kpis.pendingDocsClaimsCount}* · Parados: *${kpis.stalledCount}*`);
  if (kpis.totalEstimatedLoss > 0) {
    lines.push(`• Prejuízo estimado informado: *${formatCurrencyBRL(kpis.totalEstimatedLoss)}*`);
  }

  if (analytics.insurerRankings.length > 0) {
    lines.push('');
    lines.push(`*POR COMPANHIA (TOP 6)*`);
    analytics.insurerRankings.slice(0, 6).forEach((ins) => {
      const avgStr = ins.avgDaysSinceNotice !== null ? `média ${ins.avgDaysSinceNotice}d` : 'sem aviso';
      const atrasoStr = ins.slaOverdue > 0 ? ` · ${ins.slaOverdue} atraso(s)` : '';
      lines.push(`• ${ins.insurer}: *${ins.total}* (${ins.active} ativos · ${avgStr}${atrasoStr})`);
    });
  }

  if (activeTab === 'geral' && rows.length > 0) {
    lines.push('');
    lines.push(`*MAIOR TEMPO EM ANDAMENTO (TOP 8)*`);
    const topSlow = [...rows]
      .sort((a, b) => (b.daysSinceNotice ?? -1) - (a.daysSinceNotice ?? -1))
      .slice(0, 8);
    topSlow.forEach((r) => {
      const daysTxt =
        r.daysSinceNotice !== null
          ? `*${r.daysSinceNotice}d* (aviso ${formatDateBR(r.notifiedDateYmd)})`
          : `Aguard. aviso (entrada ${formatDateBR(r.entryDateYmd)})`;
      lines.push(`• ${r.claim.clientName} (${r.insurer} · ${r.policyType}) — ${daysTxt} · ${r.claim.stage}`);
    });
  } else if (activeTab === 'funil' && analytics.stalledRows.length > 0) {
    lines.push('');
    lines.push(`*SINISTROS PARADOS (TOP 8)*`);
    analytics.stalledRows.slice(0, 8).forEach((r) => {
      lines.push(
        `• ${r.claim.clientName} (${r.insurer}) — *${r.stalledDays}d sem mov.* · ${r.claim.stage}`
      );
    });
  } else if (activeTab === 'pendencias') {
    if (analytics.pendingDocsRows.length > 0) {
      lines.push('');
      lines.push(`*DOCUMENTAÇÃO PENDENTE (TOP 8)*`);
      analytics.pendingDocsRows.slice(0, 8).forEach((r) => {
        lines.push(
          `• ${r.claim.clientName} (${r.insurer}) — ${r.docsReceived}/${r.docsTotal} docs · Faltam: ${r.missingDocsLabels
            .slice(0, 2)
            .join(', ')}`
        );
      });
    }
    if (analytics.pendingBoletoRows.length > 0) {
      lines.push('');
      lines.push(`*BOLETOS PENDENTES / NÃO LOCALIZADOS*`);
      analytics.pendingBoletoRows.slice(0, 6).forEach((r) => {
        lines.push(`• ${r.claim.clientName} (${r.insurer}) — Boleto: *${r.boletoStatus}*`);
      });
    }
  } else if (activeTab === 'mensal' && analytics.occurrenceTypeBreakdown.length > 0) {
    lines.push('');
    lines.push(`*PRINCIPAIS TIPOS DE SINISTRO*`);
    analytics.occurrenceTypeBreakdown.slice(0, 6).forEach((t) => {
      lines.push(`• ${t.label}: *${t.count}* (${t.sharePct}%)`);
    });
  } else if (activeTab === 'cobrancas' && analytics.workshops.length > 0) {
    lines.push('');
    lines.push(`*OFICINAS COM SINISTROS*`);
    analytics.workshops.slice(0, 6).forEach((w) => {
      lines.push(`• ${w.shopName}: *${w.activeClaims}* ativos (${w.totalClaims} total)`);
    });
  }

  return lines.join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
