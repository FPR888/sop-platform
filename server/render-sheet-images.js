const XLSX = require('xlsx');
const JSZip = require('jszip');
const { createCanvas, loadImage } = require('canvas');
const fs = require('fs');
const path = require('path');

const excelPath = path.join(__dirname, '..', 'WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
const outputDir = path.join(__dirname, 'public', 'sop-docs', 'sheets');
const imagesDir = path.join(__dirname, 'public', 'sop-docs', 'images');

if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

const sheetDrawingMap = {
  6: 'drawing6', 7: 'drawing7', 8: 'drawing8', 9: 'drawing9', 10: 'drawing10',
  11: 'drawing11', 15: 'drawing15', 16: 'drawing16', 17: 'drawing17',
  18: 'drawing18', 19: 'drawing19', 20: 'drawing20', 21: 'drawing21'
};

const EMU_PER_PX = 9525;
const DEFAULT_COL_WIDTH = 64;
const DEFAULT_ROW_HEIGHT = 20;
const PADDING = 20;
const filteredImages = ['image2.jpeg', 'image3.png', 'image6.png', 'image7.png'];

function parseSpPrColors(spPr) {
  let fillColor = '#ffff00';
  let lineColor = '#0000FF';
  
  if (spPr.includes('<a:noFill/>')) {
    fillColor = null;
  } else {
    const fillMatch = spPr.match(/<a:solidFill>\s*<a:srgbClr val="([0-9A-Fa-f]{6})"/);
    if (fillMatch) fillColor = '#' + fillMatch[1];
  }
  
  const lnMatch = spPr.match(/<a:ln[^>]*>([\s\S]*?)<\/a:ln>/);
  if (lnMatch) {
    if (lnMatch[1].includes('<a:noFill/>')) {
      lineColor = null;
    } else {
      const lnFill = lnMatch[1].match(/<a:solidFill>\s*<a:srgbClr val="([0-9A-Fa-f]{6})"/);
      if (lnFill) lineColor = '#' + lnFill[1];
    }
  }
  
  return { fillColor, lineColor };
}

function parseAnchorPos(anchorXml, colWidths, rowHeights, innerXfrm) {
  if (innerXfrm) {
    const off = innerXfrm.match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
    const ext = innerXfrm.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
    if (off && ext) {
      return {
        x: Math.round(parseInt(off[1]) / EMU_PER_PX),
        y: Math.round(parseInt(off[2]) / EMU_PER_PX),
        w: Math.max(1, Math.round(parseInt(ext[1]) / EMU_PER_PX)),
        h: Math.max(1, Math.round(parseInt(ext[2]) / EMU_PER_PX))
      };
    }
  }
  
  const from = anchorXml.match(/<xdr:from>[\s\S]*?<xdr:col>(\d+)<\/xdr:col>[\s\S]*?<xdr:colOff>(\d+)<\/xdr:colOff>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>[\s\S]*?<xdr:rowOff>(\d+)<\/xdr:rowOff>/);
  if (!from) return null;
  
  const fc = parseInt(from[1]), fr = parseInt(from[3]);
  let x = parseInt(from[2]) / EMU_PER_PX;
  let y = parseInt(from[4]) / EMU_PER_PX;
  for (let c = 0; c < fc; c++) x += colWidths[c] || DEFAULT_COL_WIDTH;
  for (let r = 0; r < fr; r++) y += rowHeights[r] || DEFAULT_ROW_HEIGHT;
  
  let w = 0, h = 0;
  const to = anchorXml.match(/<xdr:to>[\s\S]*?<xdr:col>(\d+)<\/xdr:col>[\s\S]*?<xdr:colOff>(\d+)<\/xdr:colOff>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>[\s\S]*?<xdr:rowOff>(\d+)<\/xdr:rowOff>/);
  if (to) {
    let rx = parseInt(to[2]) / EMU_PER_PX, by = parseInt(to[4]) / EMU_PER_PX;
    for (let c = 0; c < parseInt(to[1]); c++) rx += colWidths[c] || DEFAULT_COL_WIDTH;
    for (let r = 0; r < parseInt(to[3]); r++) by += rowHeights[r] || DEFAULT_ROW_HEIGHT;
    w = rx - x; h = by - y;
  } else {
    const ext = anchorXml.match(/<xdr:ext cx="(\d+)" cy="(\d+)"/);
    if (!ext) {
      const aext = anchorXml.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
      if (aext) { w = parseInt(aext[1]) / EMU_PER_PX; h = parseInt(aext[2]) / EMU_PER_PX; }
    } else {
      w = parseInt(ext[1]) / EMU_PER_PX; h = parseInt(ext[2]) / EMU_PER_PX;
    }
  }
  
  return { x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) };
}

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let current = '';
  for (const ch of text) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function processSheet(zip, workbook, sheetNum, drawingName) {
  const sheet = workbook.Sheets[workbook.SheetNames[sheetNum]];
  const drawingXml = await zip.file(`xl/drawings/${drawingName}.xml`)?.async('string');
  if (!drawingXml) return null;
  
  const relsFile = zip.file(`xl/drawings/_rels/${drawingName}.xml.rels`);
  let imageMap = {};
  if (relsFile) {
    const rels = await relsFile.async('string');
    const relRe = /Id="rId(\d+)"[^>]*Target="\.\.\/media\/([^"]+)"/g;
    let m; while ((m = relRe.exec(rels)) !== null) imageMap[m[1]] = m[2];
  }
  
  const anchors = [];
  const anchorTagRe = /<xdr:twoCellAnchor[^>]*>([\s\S]*?)<\/xdr:twoCellAnchor>|<xdr:oneCellAnchor[^>]*>([\s\S]*?)<\/xdr:oneCellAnchor>/g;
  let am; while ((am = anchorTagRe.exec(drawingXml)) !== null) {
    anchors.push(am[1] || am[2]);
  }
  
  let maxCol = 0, maxRow = 0;
  for (const ax of anchors) {
    const f = ax.match(/<xdr:from>[\s\S]*?<xdr:col>(\d+)<\/xdr:col>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>/);
    if (f) { maxCol = Math.max(maxCol, parseInt(f[1]) + 5); maxRow = Math.max(maxRow, parseInt(f[2]) + 10); }
  }
  
  const colInfo = sheet['!cols'] || [], rowInfo = sheet['!rows'] || [];
  const cw = [], rh = [];
  for (let c = 0; c <= maxCol + 2; c++) { const ci = colInfo[c]; cw[c] = ci?.wpx || (ci?.wch ? ci.wch * 7 : DEFAULT_COL_WIDTH); }
  for (let r = 0; r <= maxRow + 2; r++) { const ri = rowInfo[r]; rh[r] = ri?.hpx || DEFAULT_ROW_HEIGHT; }
  
  const pics = [], shapes = [], conns = [];
  
  for (const ax of anchors) {
    const picM = ax.match(/<xdr:pic>[\s\S]*?<\/xdr:pic>/);
    const spM = ax.match(/<xdr:sp>([\s\S]*?)<\/xdr:sp>/);
    const cxnM = ax.match(/<xdr:cxnSp>([\s\S]*?)<\/xdr:cxnSp>/);
    
    let innerXfrm = null;
    if (spM) {
      const xfrmM = spM[1].match(/<a:xfrm>([\s\S]*?)<\/a:xfrm>/);
      if (xfrmM) innerXfrm = xfrmM[1];
    }
    
    const pos = parseAnchorPos(ax, cw, rh, innerXfrm);
    if (!pos) continue;
    
    if (picM) {
      const emb = picM[0].match(/r:embed="rId(\d+)"/);
      if (emb) {
        const fn = imageMap[emb[1]];
        if (fn && !filteredImages.includes(fn)) pics.push({ ...pos, imgFile: fn });
      }
    }
    
    if (spM) {
      const sc = spM[1];
      let text = '';
      const tb = sc.match(/<xdr:txBody>([\s\S]*?)<\/xdr:txBody>/);
      if (tb) { const tm = tb[1].matchAll(/<a:t>([^<]*)<\/a:t>/g); text = [...tm].map(x => x[1]).join(''); }
      
      const spPrM = sc.match(/<xdr:spPr[^>]*>([\s\S]*?)<\/xdr:spPr>/);
      const { fillColor, lineColor } = spPrM ? parseSpPrColors(spPrM[1]) : { fillColor: '#ffff00', lineColor: '#0000FF' };
      const geom = sc.match(/prstGeom prst="([^"]+)"/);
      const shapeType = geom ? geom[1] : 'rect';
      
      if (text || lineColor) shapes.push({ ...pos, text, fillColor, lineColor, shapeType });
    }
    
    if (cxnM) {
      const xfrmM = cxnM[1].match(/<a:xfrm>([\s\S]*?)<\/a:xfrm>/);
      const connPos = parseAnchorPos(ax, cw, rh, xfrmM ? xfrmM[1] : null);
      if (connPos) conns.push(connPos);
    }
  }
  
  if (pics.length === 0) return null;
  
  let minX = Infinity, minY = Infinity, maxX = 0, maxY = 0;
  const upd = p => { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x + p.w); maxY = Math.max(maxY, p.y + p.h); };
  pics.forEach(upd); shapes.forEach(upd); conns.forEach(upd);
  
  const cw2 = Math.ceil(maxX - minX) + PADDING * 2, ch2 = Math.ceil(maxY - minY) + PADDING * 2;
  const canvas = createCanvas(cw2, ch2);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw2, ch2);
  
  for (const p of pics) {
    const ip = path.join(imagesDir, p.imgFile);
    if (fs.existsSync(ip)) {
      try { const img = await loadImage(ip); ctx.drawImage(img, Math.round(p.x - minX + PADDING), Math.round(p.y - minY + PADDING), p.w, p.h); } catch(e) {}
    }
  }
  
  for (const s of shapes) {
    const lx = Math.round(s.x - minX + PADDING), ty = Math.round(s.y - minY + PADDING);
    if (s.fillColor) { ctx.fillStyle = s.fillColor; ctx.fillRect(lx, ty, s.w, s.h); }
    if (s.lineColor) { ctx.strokeStyle = s.lineColor; ctx.lineWidth = 2; ctx.strokeRect(lx, ty, s.w, s.h); }
    if (s.text) {
      const pad = 4;
      const availW = s.w - pad * 2;
      const availH = s.h - pad * 2;
      let fontSize = Math.min(22, Math.max(10, Math.round(availH * 0.7)));
      let lines;
      for (let trySize = fontSize; trySize >= 8; trySize--) {
        ctx.font = `bold ${trySize}px "Microsoft YaHei", "SimHei", sans-serif`;
        lines = wrapText(ctx, s.text, availW);
        const lineH = trySize * 1.2;
        const totalH = lines.length * lineH;
        if (totalH <= availH || trySize <= 9) { fontSize = trySize; break; }
      }
      ctx.font = `bold ${fontSize}px "Microsoft YaHei", "SimHei", sans-serif`;
      lines = wrapText(ctx, s.text, availW);
      ctx.fillStyle = '#0000FF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lineH = fontSize * 1.2;
      const totalTH = lines.length * lineH;
      const startY = ty + s.h / 2 - totalTH / 2 + lineH / 2;
      lines.forEach((ln, i) => ctx.fillText(ln, lx + s.w / 2, startY + i * lineH));
    }
  }
  
  ctx.strokeStyle = '#0000FF'; ctx.lineWidth = 1.5;
  for (const c of conns) {
    const x1 = Math.round(c.x - minX + PADDING), y1 = Math.round(c.y - minY + PADDING);
    const x2 = x1 + c.w, y2 = y1 + c.h;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    if (Math.abs(c.w) > 5 || Math.abs(c.h) > 5) {
      const ang = Math.atan2(c.h, c.w), al = 8;
      ctx.beginPath(); ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - al * Math.cos(ang - Math.PI/6), y2 - al * Math.sin(ang - Math.PI/6));
      ctx.lineTo(x2 - al * Math.cos(ang + Math.PI/6), y2 - al * Math.sin(ang + Math.PI/6));
      ctx.closePath(); ctx.fillStyle = '#0000FF'; ctx.fill();
    }
  }
  
  const out = path.join(outputDir, `sheet${sheetNum}.png`);
  fs.writeFileSync(out, canvas.toBuffer('image/png'));
  console.log(`  Sheet${sheetNum}: ${pics.length}p ${shapes.length}s ${conns.length}c -> ${cw2}x${ch2}`);
  return `/sop-docs/sheets/sheet${sheetNum}.png`;
}

async function main() {
  console.log('Rendering sheets with annotations (shapes, text labels, arrows)...');
  const buf = fs.readFileSync(excelPath);
  const zip = await JSZip.loadAsync(buf);
  const wb = XLSX.read(buf, { type: 'buffer', cellStyles: true });
  const result = {};
  for (const [sn, dn] of Object.entries(sheetDrawingMap)) {
    const n = parseInt(sn);
    console.log(`Sheet${n}: ${wb.SheetNames[n]}`);
    result[n] = await processSheet(zip, wb, n, dn);
  }
  fs.writeFileSync(path.join(__dirname, 'sheet-image-map.json'), JSON.stringify(result, null, 2));
  console.log('Done!');
}
main().catch(console.error);
