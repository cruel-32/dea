import { DataModel, Diagram, TableEntity } from '../types/model';

export function getTableHeight(table: TableEntity, modelType: 'physical' | 'logical' | 'conceptual'): number {
  if (modelType === 'conceptual') return 64;
  return 40 + Math.max(1, table.columns.length) * 28 + 12;
}

export function autoLayoutTables(diagram: Diagram): TableEntity[] {
  const tables = diagram.tables;
  if (tables.length === 0) return tables;

  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const t of tables) {
    inDegree.set(t.id, 0);
    adj.set(t.id, []);
  }
  for (const r of diagram.relations) {
    if (r.sourceTableId === r.targetTableId) continue;
    adj.get(r.sourceTableId)?.push(r.targetTableId);
    inDegree.set(r.targetTableId, (inDegree.get(r.targetTableId) ?? 0) + 1);
  }

  const levels = new Map<string, number>();
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) {
      queue.push(id);
      levels.set(id, 0);
    }
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currLvl = levels.get(curr) ?? 0;
    for (const nxt of adj.get(curr) ?? []) {
      const nextLvl = Math.max(levels.get(nxt) ?? 0, currLvl + 1);
      levels.set(nxt, nextLvl);
      const rem = (inDegree.get(nxt) ?? 1) - 1;
      inDegree.set(nxt, rem);
      if (rem === 0) queue.push(nxt);
    }
  }

  for (const t of tables) {
    if (!levels.has(t.id)) levels.set(t.id, 0);
  }

  const grouped = new Map<number, TableEntity[]>();
  for (const t of tables) {
    const lvl = levels.get(t.id) ?? 0;
    const list = grouped.get(lvl) ?? [];
    list.push(t);
    grouped.set(lvl, list);
  }

  const colWidth = 340;
  const startX = 80;
  const startY = 80;
  const positioned = new Map<string, { x: number; y: number }>();

  const sortedLevels = [...grouped.keys()].sort((a, b) => a - b);
  sortedLevels.forEach((lvl, colIdx) => {
    const group = grouped.get(lvl) ?? [];
    let yCursor = startY;
    for (const t of group) {
      positioned.set(t.id, {
        x: startX + colIdx * colWidth,
        y: yCursor,
      });
      yCursor += getTableHeight(t, 'physical') + 48;
    }
  });

  return tables.map((t) => {
    const pos = positioned.get(t.id);
    return pos ? { ...t, x: pos.x, y: pos.y } : t;
  });
}

export function exportDiagramAsSvg(diagram: Diagram, modelType: 'physical' | 'logical' | 'conceptual'): string {
  const padding = 60;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const t of diagram.tables) {
    const h = getTableHeight(t, modelType);
    minX = Math.min(minX, t.x);
    minY = Math.min(minY, t.y);
    maxX = Math.max(maxX, t.x + t.width);
    maxY = Math.max(maxY, t.y + h);
  }

  for (const v of diagram.views || []) {
    minX = Math.min(minX, v.x);
    minY = Math.min(minY, v.y);
    maxX = Math.max(maxX, v.x + v.width);
    maxY = Math.max(maxY, v.y + 120);
  }

  if (!isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 800;
    maxY = 500;
  }

  const width = Math.max(400, maxX - minX + padding * 2);
  const height = Math.max(300, maxY - minY + padding * 2);
  const ox = -minX + padding;
  const oy = -minY + padding;

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const tableMap = new Map(diagram.tables.map((t) => [t.id, t]));

  const relSvg = diagram.relations
    .map((r) => {
      const s = tableMap.get(r.sourceTableId);
      const t = tableMap.get(r.targetTableId);
      if (!s || !t) return '';
      const sh = getTableHeight(s, modelType);
      const th = getTableHeight(t, modelType);
      const sx = s.x + s.width / 2 + ox;
      const sy = s.y + sh / 2 + oy;
      const tx = t.x + t.width / 2 + ox;
      const ty = t.y + th / 2 + oy;
      const dash = r.identifying ? '' : 'stroke-dasharray="6,4"';
      return `<line x1="${sx}" y1="${sy}" x2="${tx}" y2="${ty}" stroke="#64748b" stroke-width="2" ${dash} />`;
    })
    .join('\n');

  const tableSvg = diagram.tables
    .map((t) => {
      const x = t.x + ox;
      const y = t.y + oy;
      const h = getTableHeight(t, modelType);
      const title = modelType === 'physical' ? t.name : t.logicalName || t.name;
      const cols =
        modelType === 'conceptual'
          ? ''
          : t.columns
              .map((c, idx) => {
                const cy = y + 40 + idx * 28 + 18;
                const badge = c.isPrimaryKey ? 'PK ' : c.isForeignKey ? 'FK ' : '';
                const cName = modelType === 'logical' ? c.logicalName || c.name : c.name;
                const typeStr = c.length ? `${c.type}(${c.length})` : c.type;
                return `
                  <text x="${x + 12}" y="${cy}" fill="#e2e8f0" font-size="12" font-family="Inter, sans-serif">${esc(badge + cName)}</text>
                  <text x="${x + t.width - 12}" y="${cy}" fill="#94a3b8" font-size="11" text-anchor="end" font-family="JetBrains Mono, monospace">${esc(typeStr)}</text>
                `;
              })
              .join('');

      return `
        <g>
          <rect x="${x}" y="${y}" width="${t.width}" height="${h}" rx="8" fill="#1e293b" stroke="#334155" stroke-width="1.5"/>
          <rect x="${x}" y="${y}" width="${t.width}" height="36" rx="8" fill="${t.color}"/>
          <text x="${x + 12}" y="${y + 23}" fill="#ffffff" font-weight="600" font-size="13" font-family="Inter, sans-serif">${esc(title)}</text>
          ${cols}
        </g>
      `;
    })
    .join('\n');

  const viewSvg = (diagram.views || [])
    .map((v) => {
      const x = v.x + ox;
      const y = v.y + oy;
      return `
        <g>
          <rect x="${x}" y="${y}" width="${v.width}" height="108" rx="8" fill="#1e293b" stroke="#06b6d4" stroke-dasharray="5,3" stroke-width="1.5"/>
          <rect x="${x}" y="${y}" width="${v.width}" height="32" rx="8" fill="${v.color}"/>
          <text x="${x + 12}" y="${y + 21}" fill="#ffffff" font-weight="600" font-size="12" font-family="Inter, sans-serif">VIEW: ${esc(v.name)}</text>
          <text x="${x + 12}" y="${y + 54}" fill="#94a3b8" font-size="10.5" font-family="JetBrains Mono, monospace">${esc(v.sql.slice(0, 38))}</text>
        </g>
      `;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#0f172a"/>
  ${relSvg}
  ${tableSvg}
  ${viewSvg}
</svg>`;
}

export async function exportDiagramAsPngBlob(
  diagram: Diagram,
  modelType: 'physical' | 'logical' | 'conceptual'
): Promise<Blob> {
  const svgString = exportDiagramAsSvg(diagram, modelType);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('PNG conversion failed'));
      }, 'image/png');
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export function buildPrintableReportHtml(model: DataModel, diagram: Diagram): string {
  const svg = exportDiagramAsSvg(diagram, model.modelType);
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const tablesHtml = diagram.tables
    .map(
      (t) => `
      <div class="section">
        <h3>${esc(t.name)} <span class="muted">(${esc(t.logicalName || '-')})</span></h3>
        ${t.comment ? `<p class="comment">${esc(t.comment)}</p>` : ''}
        <table>
          <thead>
            <tr><th>컬럼명</th><th>논리명</th><th>타입</th><th>키</th><th>NN</th><th>기본값</th></tr>
          </thead>
          <tbody>
            ${t.columns
              .map(
                (c) => `<tr>
                <td><strong>${esc(c.name)}</strong></td>
                <td>${esc(c.logicalName || '-')}</td>
                <td><code>${esc(c.length ? `${c.type}(${c.length})` : c.type)}</code></td>
                <td>${[c.isPrimaryKey ? 'PK' : '', c.isForeignKey ? 'FK' : ''].filter(Boolean).join(', ') || '-'}</td>
                <td>${c.isNotNull ? 'Y' : ''}</td>
                <td><code>${esc(c.defaultValue || '-')}</code></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
    )
    .join('');

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${esc(model.name)} — Data Dictionary Report</title>
<style>
  body { font-family: 'Noto Sans KR', sans-serif; color: #0f172a; margin: 28px; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  .meta { color: #64748b; font-size: 12px; margin-bottom: 18px; }
  .diagram-box { border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; margin-bottom: 24px; }
  .diagram-box svg { width: 100%; height: auto; display: block; }
  .section { margin-bottom: 20px; page-break-inside: avoid; }
  h3 { margin: 0 0 6px; font-size: 15px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  .muted { color: #64748b; font-weight: 400; font-size: 13px; }
  .comment { font-size: 12px; color: #475569; margin: 0 0 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; }
</style>
</head>
<body>
  <h1>${esc(model.name)} — ${esc(diagram.name)}</h1>
  <div class="meta">Dialect: ${esc(model.dialect.toUpperCase())} | Tables: ${diagram.tables.length} | Views: ${(diagram.views || []).length} | Relations: ${diagram.relations.length}</div>
  <div class="diagram-box">${svg}</div>
  <h2>데이터 사전 (Data Dictionary)</h2>
  ${tablesHtml}
</body>
</html>`;
}
