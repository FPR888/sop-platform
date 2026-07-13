const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');
const XLSX = require('xlsx');
const JSZip = require('jszip');

const app = express();
const PORT = process.env.PORT || 3102;

// canvas 为原生模块，部署环境可能安装失败；使用可选加载保证服务启动
let createCanvas = null;
let loadImage = null;
try {
  const canvasLib = require('canvas');
  createCanvas = canvasLib.createCanvas;
  loadImage = canvasLib.loadImage;
} catch (e) {
  console.warn('[warn] canvas 原生模块加载失败，SOP导入/渲染功能将不可用:', e.message);
}

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/sop-docs', express.static(path.join(__dirname, 'public', 'sop-docs')));

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

let db;

function initDatabase() {
  db.run(`CREATE TABLE IF NOT EXISTS sops (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    document_no TEXT,
    version TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sop_id INTEGER NOT NULL,
    order_index INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    standard_content TEXT,
    warnings TEXT,
    device_params TEXT,
    image_url TEXT,
    images TEXT,
    pdf_page INTEGER,
    pdf_url TEXT,
    has_hotspot INTEGER DEFAULT 0,
    station_no TEXT,
    FOREIGN KEY (sop_id) REFERENCES sops(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS hotspots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    step_id INTEGER NOT NULL,
    x REAL NOT NULL,
    y REAL NOT NULL,
    radius REAL DEFAULT 30,
    hint TEXT,
    FOREIGN KEY (step_id) REFERENCES steps(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sop_id INTEGER NOT NULL,
    type TEXT DEFAULT 'single',
    question TEXT NOT NULL,
    options TEXT,
    answer TEXT NOT NULL,
    explanation TEXT,
    difficulty INTEGER DEFAULT 1,
    interactive_data TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sop_id) REFERENCES sops(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS exam_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sop_id INTEGER NOT NULL UNIQUE,
    question_count INTEGER DEFAULT 5,
    pass_score INTEGER DEFAULT 60,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sop_id) REFERENCES sops(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sop_id INTEGER NOT NULL,
    user_name TEXT DEFAULT '匿名学员',
    mode TEXT DEFAULT 'study',
    score INTEGER DEFAULT 0,
    total_questions INTEGER DEFAULT 0,
    correct_count INTEGER DEFAULT 0,
    total_steps INTEGER DEFAULT 0,
    correct_steps INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sop_id) REFERENCES sops(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    question_id INTEGER,
    step_id INTEGER,
    user_answer TEXT,
    is_correct INTEGER DEFAULT 0,
    attempts INTEGER DEFAULT 0,
    completed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session_id) REFERENCES sessions(id),
    FOREIGN KEY (question_id) REFERENCES questions(id),
    FOREIGN KEY (step_id) REFERENCES steps(id)
  )`);

  try {
    const cols = [];
    const stmt = db.prepare('PRAGMA table_info(steps)');
    while (stmt.step()) {
      const obj = stmt.getAsObject();
      cols.push(obj.name);
    }
    stmt.free();
    if (!cols.includes('standard_content')) {
      db.run('ALTER TABLE steps ADD COLUMN standard_content TEXT');
    }
    if (!cols.includes('warnings')) {
      db.run('ALTER TABLE steps ADD COLUMN warnings TEXT');
    }
    if (!cols.includes('device_params')) {
      db.run('ALTER TABLE steps ADD COLUMN device_params TEXT');
    }
  } catch (e) {
  }

  try {
    const cols = [];
    const stmt = db.prepare('PRAGMA table_info(questions)');
    while (stmt.step()) {
      const obj = stmt.getAsObject();
      cols.push(obj.name);
    }
    stmt.free();
    if (!cols.includes('interactive_data')) {
      db.run('ALTER TABLE questions ADD COLUMN interactive_data TEXT');
    }
  } catch (e) {
  }

  saveDatabase();
}

function saveDatabase() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(path.join(__dirname, 'database.sqlite'), buffer);
}

async function extractImagesFromXlsx(filePath) {
  const imageBaseUrl = '/sop-docs/images/';
  const imagesDir = path.join(__dirname, 'public', 'sop-docs', 'images');
  const sheetsDir = path.join(__dirname, 'public', 'sop-docs', 'sheets');
  if (!fs.existsSync(sheetsDir)) fs.mkdirSync(sheetsDir, { recursive: true });
  if (!fs.existsSync(imagesDir)) fs.mkdirSync(imagesDir, { recursive: true });
  
  const EMU_PER_PX = 9525; const SCALE = 2;
  const DEFAULT_COL_WIDTH = 64;
  const DEFAULT_ROW_HEIGHT = 20;
  const PADDING = 20;
  const SMALL_IMAGE_THRESHOLD = 50;

  function parseSpPrColors(spPr) {
    const spPrNoLn = spPr.replace(/<a:ln[^>]*>[\s\S]*?<\/a:ln>/g, '').replace(/<a:ln[^>]*\/>/g, '');
    let fillColor = null;
    let lineColor = '#0000FF';
    
    if (spPrNoLn.includes('<a:noFill/>')) {
      fillColor = null;
    } else {
      const fm = spPrNoLn.match(/<a:solidFill>\s*<a:srgbClr val="([0-9A-Fa-f]{6})"/);
      if (fm) fillColor = '#' + fm[1];
    }
    
    const lnMatch = spPr.match(/<a:ln[^>]*>([\s\S]*?)<\/a:ln>/);
    if (lnMatch) {
      if (lnMatch[1].includes('<a:noFill/>')) {
        lineColor = null;
      } else {
        const lf = lnMatch[1].match(/<a:solidFill>\s*<a:srgbClr val="([0-9A-Fa-f]{6})"/);
        if (lf) lineColor = '#' + lf[1];
      }
    }
    
    return { fillColor, lineColor };
  }

  function parsePosFromAnchor(ax, cw, rh) {
    const from = ax.match(/<xdr:from>[\s\S]*?<xdr:col>(\d+)<\/xdr:col>[\s\S]*?<xdr:colOff>(\d+)<\/xdr:colOff>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>[\s\S]*?<xdr:rowOff>(\d+)<\/xdr:rowOff>/);
    if (!from) return null;
    let x = parseInt(from[2])/EMU_PER_PX, y = parseInt(from[4])/EMU_PER_PX;
    for (let c=0;c<parseInt(from[1]);c++) x += cw[c]||DEFAULT_COL_WIDTH;
    for (let r=0;r<parseInt(from[3]);r++) y += rh[r]||DEFAULT_ROW_HEIGHT;
    let w=0,h=0;
    const to = ax.match(/<xdr:to>[\s\S]*?<xdr:col>(\d+)<\/xdr:col>[\s\S]*?<xdr:colOff>(\d+)<\/xdr:colOff>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>[\s\S]*?<xdr:rowOff>(\d+)<\/xdr:rowOff>/);
    if (to) {
      let rx=parseInt(to[2])/EMU_PER_PX, by=parseInt(to[4])/EMU_PER_PX;
      for (let c=0;c<parseInt(to[1]);c++) rx += cw[c]||DEFAULT_COL_WIDTH;
      for (let r=0;r<parseInt(to[3]);r++) by += rh[r]||DEFAULT_ROW_HEIGHT;
      w=rx-x; h=by-y;
    } else {
      const ext = ax.match(/<xdr:ext cx="(\d+)" cy="(\d+)"/) || ax.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
      if (ext) { w=parseInt(ext[1])/EMU_PER_PX; h=parseInt(ext[2])/EMU_PER_PX; }
    }
    return { x:Math.round(x), y:Math.round(y), w:Math.max(1,Math.round(w)), h:Math.max(1,Math.round(h)) };
  }

  function parsePosFromXfrm(xfrmContent) {
    const off = xfrmContent.match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
    const ext = xfrmContent.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
    if (!off || !ext) return null;
    return {
      x: Math.round(parseInt(off[1])/EMU_PER_PX),
      y: Math.round(parseInt(off[2])/EMU_PER_PX),
      w: Math.max(1, Math.round(parseInt(ext[1])/EMU_PER_PX)),
      h: Math.max(1, Math.round(parseInt(ext[2])/EMU_PER_PX))
    };
  }

  function wrapText(ctx, text, maxW) {
    const lines = []; let cur = '';
    for (const ch of text) {
      if (ctx.measureText(cur+ch).width > maxW && cur.length > 0) { lines.push(cur); cur = ch; }
      else cur += ch;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  const result = {};
  
  try {
    const data = fs.readFileSync(filePath);
    const zip = await JSZip.loadAsync(data);
    const workbook = XLSX.read(data, { type: 'buffer', cellStyles: true });
    
    // 自动发现所有有drawing的sheet，并检测隐藏sheet
    const sheetDrawingMap = {};
    const hiddenSheets = new Set();
    if (workbook.Workbook && workbook.Workbook.Sheets) {
      workbook.Workbook.Sheets.forEach((ws, idx) => {
        if (ws && ws.Hidden) hiddenSheets.add(idx);
      });
    }
    for (let i = 0; i < workbook.SheetNames.length; i++) {
      const relPath = `xl/worksheets/_rels/sheet${i+1}.xml.rels`;
      const relFile = zip.file(relPath);
      if (!relFile) continue;
      const relContent = await relFile.async('string');
      const dm = relContent.match(/Type="[^"]*\/drawing"[^>]*Target="\.\.\/drawings\/(drawing\d+)\.xml"/);
      if (dm) {
        sheetDrawingMap[i] = dm[1];
      }
    }
    
    const sheetData = {};

    for (const [sheetNum, drawingName] of Object.entries(sheetDrawingMap)) {
      const sn = parseInt(sheetNum);
      const sheet = workbook.Sheets[workbook.SheetNames[sn]];
      
      const drawingRelPath = `xl/drawings/_rels/${drawingName}.xml.rels`;
      const drawingRelFile = zip.file(drawingRelPath);
      const drawingXmlFile = zip.file(`xl/drawings/${drawingName}.xml`);
      
      if (!drawingRelFile || !drawingXmlFile) {
        result[sn] = [];
        continue;
      }
      
      const drawingRelContent = await drawingRelFile.async('string');
      const drawingXml = await drawingXmlFile.async('string');
      
      const imageMap = {};
      const imgRefs = [];
      const imgMatches = drawingRelContent.matchAll(/Id="rId(\d+)"[^>]*Target="\.\.\/media\/([^"]+)"/g);
      for (const im of imgMatches) {
        const fn = im[2];
        imageMap[im[1]] = fn;
        const imgFile = zip.file(`xl/media/${fn}`);
        if (imgFile) {
          fs.writeFileSync(path.join(imagesDir, fn), await imgFile.async('nodebuffer'));
          imgRefs.push(imageBaseUrl + fn);
        }
      }
      result[sn] = imgRefs;
      
      const anchors = [];
      const acRe = /<xdr:twoCellAnchor[^>]*>([\s\S]*?)<\/xdr:twoCellAnchor>|<xdr:oneCellAnchor[^>]*>([\s\S]*?)<\/xdr:oneCellAnchor>/g;
      let am; while ((am = acRe.exec(drawingXml)) !== null) anchors.push(am[1]||am[2]);
      
      let maxCol=0, maxRow=0;
      for (const ax of anchors) {
        const f = ax.match(/<xdr:from>[\s\S]*?<xdr:col>(\d+)<\/xdr:col>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>/);
        if (f) { maxCol=Math.max(maxCol,parseInt(f[1])+5); maxRow=Math.max(maxRow,parseInt(f[2])+10); }
      }
      const colInfo = sheet['!cols']||[], rowInfo = sheet['!rows']||[];
      const cw=[], rh=[];
      for (let c=0;c<=maxCol+2;c++){const ci=colInfo[c];cw[c]=ci?.wpx||(ci?.wch?ci.wch*7:DEFAULT_COL_WIDTH);}
      for (let r=0;r<=maxRow+2;r++){const ri=rowInfo[r];rh[r]=ri?.hpx||DEFAULT_ROW_HEIGHT;}
      
      const pics=[], shapes=[], conns=[];
      for (const ax of anchors) {
        const picM = ax.match(/<xdr:pic>[\s\S]*?<\/xdr:pic>/);
        const spM = ax.match(/<xdr:sp>([\s\S]*?)<\/xdr:sp>/);
        const cxnM = ax.match(/<xdr:cxnSp>([\s\S]*?)<\/xdr:cxnSp>/);
        
        let pos = null;
        if (picM) {
          pos = parsePosFromAnchor(ax, cw, rh);
        }
        if (spM || cxnM) {
          const content = spM ? spM[1] : cxnM[1];
          const xfrmM = content.match(/<a:xfrm[^>]*>([\s\S]*?)<\/a:xfrm>/);
          if (xfrmM) {
            pos = parsePosFromXfrm(xfrmM[1]);
          }
          if (!pos) {
            pos = parsePosFromAnchor(ax, cw, rh);
          }
        }
        if (!pos) continue;
        
        if (picM) {
          const emb = picM[0].match(/r:embed="rId(\d+)"/);
          if (emb) { const fn = imageMap[emb[1]]; if (fn) pics.push({...pos, imgFile:fn}); }
        }
        if (spM) {
          const sc = spM[1];
          let text = '';
          const tb = sc.match(/<xdr:txBody>([\s\S]*?)<\/xdr:txBody>/);
          if (tb) { const tm = tb[1].matchAll(/<a:t>([^<]*)<\/a:t>/g); text = [...tm].map(x=>x[1]).join(''); }
          const prstM = sc.match(/prstGeom prst="(\w+)"/);
          const prst = prstM ? prstM[1] : 'rect';
          const spPrM = sc.match(/<xdr:spPr[^>]*>([\s\S]*?)<\/xdr:spPr>/);
          const colors = spPrM ? parseSpPrColors(spPrM[1]) : { fillColor: null, lineColor:'#0000FF' };
          const isSmallArrow = !text && /Arrow$/.test(prst) && pos.w < 100 && pos.h < 100;
          const isTinyShape = !text && pos.w < 20 && pos.h < 20 && !colors.fillColor;
          if (!isSmallArrow && !isTinyShape && (text || colors.lineColor)) shapes.push({...pos, text, ...colors, prst});
        }
        if (cxnM) {
          if (pos) conns.push(pos);
        }
      }
      
      sheetData[sn] = { pics, shapes, conns };
    }

    const imgFileFreq = {};
    const contentSheetCount = Object.values(sheetData).filter(d => d.pics.length >= 4).length || 1;
    for (const data of Object.values(sheetData)) {
      const fileSet = new Set(data.pics.map(p => p.imgFile));
      for (const fn of fileSet) {
        imgFileFreq[fn] = (imgFileFreq[fn] || 0) + 1;
      }
    }
    const DECORATIVE_FREQ_THRESHOLD = Math.max(3, Math.floor(contentSheetCount * 0.5));
    const DECORATIVE_LOGOS = new Set(
      Object.entries(imgFileFreq)
        .filter(([fn, freq]) => freq >= DECORATIVE_FREQ_THRESHOLD)
        .map(([fn]) => fn)
    );
    console.log(`  检测到${DECORATIVE_LOGOS.size}张重复装饰图片/logo`);

    for (const [sn, data] of Object.entries(sheetData)) {
      const sheetNum = parseInt(sn);
      let { pics, shapes, conns } = data;
      
      if (pics.length === 0) continue;
      
      const filteredPics = pics.filter(p => {
        if (p.w < SMALL_IMAGE_THRESHOLD || p.h < SMALL_IMAGE_THRESHOLD) return false;
        if (DECORATIVE_LOGOS.has(p.imgFile)) return false;
        return true;
      });
      if (filteredPics.length === 0) continue;
      const finalPics = filteredPics;
      
      // 封面/目录页过滤：少量图片且少标注的sheet跳过；隐藏sheet全部跳过；名称含"取消/尺寸检查"的跳过
      if (finalPics.length < 4 && shapes.length < 3) continue;
      if (hiddenSheets.has(sheetNum)) continue;
      const snName = workbook.SheetNames[sheetNum] || '';
      if (/取消|作废|废止|尺寸检查/.test(snName)) continue;
      
      // 智能多行紧凑布局：检测图片簇，簇间大间隙时移到下一行，簇内压缩水平间隙
      const GAP_THRESHOLD = 200;
      const COMPACT_PAD = 60;
      const ROW_GAP = 80;
      const MULTI_ROW_GAP = 350;
      const sortedPics = [...finalPics].sort((a,b) => (a.x + a.w/2) - (b.x + b.w/2));
      // 第一步：检测图片簇
      const clusters = [];
      for (const pic of sortedPics) {
        if (clusters.length === 0) {
          clusters.push({ minX: pic.x, maxX: pic.x + pic.w, minY: pic.y, maxY: pic.y + pic.h, pics: [pic] });
        } else {
          const last = clusters[clusters.length - 1];
          const gap = pic.x - last.maxX;
          if (gap > MULTI_ROW_GAP) {
            clusters.push({ minX: pic.x, maxX: pic.x + pic.w, minY: pic.y, maxY: pic.y + pic.h, pics: [pic] });
          } else {
            if (gap > GAP_THRESHOLD) {
              clusters.push({ minX: pic.x, maxX: pic.x + pic.w, minY: pic.y, maxY: pic.y + pic.h, pics: [pic] });
            } else {
              last.minX = Math.min(last.minX, pic.x);
              last.maxX = Math.max(last.maxX, pic.x + pic.w);
              last.minY = Math.min(last.minY, pic.y);
              last.maxY = Math.max(last.maxY, pic.y + pic.h);
              last.pics.push(pic);
            }
          }
        }
      }
      // 第二步：将簇分配到行（小间隙同行，大间隙换行）
      const rows = [];
      for (let i = 0; i < clusters.length; i++) {
        const cl = clusters[i];
        const clWidth = cl.maxX - cl.minX;
        const prevGap = i > 0 ? cl.minX - clusters[i-1].maxX : 0;
        if (i === 0 || prevGap > MULTI_ROW_GAP) {
          rows.push({ clusters: [cl], minY: cl.minY, maxY: cl.maxY });
        } else {
          const lastRow = rows[rows.length - 1];
          lastRow.clusters.push(cl);
          lastRow.minY = Math.min(lastRow.minY, cl.minY);
          lastRow.maxY = Math.max(lastRow.maxY, cl.maxY);
        }
      }
      // 第三步：计算每个簇的水平偏移（同行内压缩间隙）和垂直偏移（换行下移）
      const clusterShiftX = new Map();
      const clusterShiftY = new Map();
      const baseMinX = clusters[0].minX;
      let currentRowTop = 0;
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        if (r === 0) {
          currentRowTop = row.minY;
        }
        let prevMaxX = 0;
        for (let ci = 0; ci < row.clusters.length; ci++) {
          const cl = row.clusters[ci];
          let sx = 0, sy = 0;
          if (r === 0 && ci === 0) {
            sx = 0;
          } else if (ci === 0) {
            sx = cl.minX - baseMinX;
          } else {
            const gap = cl.minX - prevMaxX;
            sx = clusterShiftX.get(row.clusters[ci-1]) + Math.max(0, gap - COMPACT_PAD);
          }
          sy = currentRowTop - cl.minY;
          clusterShiftX.set(cl, sx);
          clusterShiftY.set(cl, sy);
          for (const p of cl.pics) {
            p.x -= sx;
            p.y += sy;
          }
          prevMaxX = cl.maxX - sx;
        }
        const rowH = row.maxY - row.minY;
        currentRowTop += rowH + ROW_GAP;
      }
      // 第四步：为shapes和conns分配偏移（找到所属簇并跟随移动）
      function getClusterForElem(elem) {
        const cx = elem.x + elem.w / 2;
        const cy = elem.y + elem.h / 2;
        let best = null, bestDist = Infinity;
        for (const cl of clusters) {
          const clCx = (cl.minX + cl.maxX) / 2;
          const clCy = (cl.minY + cl.maxY) / 2;
          const dx = cx - clCx, dy = cy - clCy;
          const dist = dx*dx + dy*dy;
          if (elem.x + elem.w >= cl.minX - 50 && elem.x <= cl.maxX + 50) {
            if (dist < bestDist) { bestDist = dist; best = cl; }
          }
        }
        if (!best) {
          for (const cl of clusters) {
            const clCx = (cl.minX + cl.maxX) / 2;
            const clCy = (cl.minY + cl.maxY) / 2;
            const dx = cx - clCx, dy = cy - clCy;
            const dist = dx*dx + dy*dy;
            if (dist < bestDist) { bestDist = dist; best = cl; }
          }
        }
        return best;
      }
      for (const sh of shapes) {
        const cl = getClusterForElem(sh);
        if (cl) { sh.x -= clusterShiftX.get(cl) || 0; sh.y += clusterShiftY.get(cl) || 0; }
      }
      for (const c of conns) {
        const cl = getClusterForElem(c);
        if (cl) { c.x -= clusterShiftX.get(cl) || 0; c.y += clusterShiftY.get(cl) || 0; }
      }
      
      let picMinX=Infinity, picMinY=Infinity, picMaxX=0, picMaxY=0;
      const pupd = p => { picMinX=Math.min(picMinX,p.x); picMinY=Math.min(picMinY,p.y); picMaxX=Math.max(picMaxX,p.x+p.w); picMaxY=Math.max(picMaxY,p.y+p.h); };
      finalPics.forEach(pupd);
      const PAD = 60;
      let minX = picMinX - PAD, minY = picMinY - PAD, maxX = picMaxX + PAD, maxY = picMaxY + PAD;
      const cupd = p => { minX=Math.min(minX,p.x); minY=Math.min(minY,p.y); maxX=Math.max(maxX,p.x+p.w); maxY=Math.max(maxY,p.y+p.h); };
      shapes.forEach(cupd); conns.forEach(cupd);
      
      const CW = Math.ceil((maxX-minX+PADDING*2)*SCALE), CH = Math.ceil((maxY-minY+PADDING*2)*SCALE);
      if (!createCanvas || !loadImage) {
        console.warn(`[warn] canvas 不可用，跳过 sheet${sn} 合成图渲染`);
        continue;
      }
      const canvas = createCanvas(CW, CH);
      const ctx = canvas.getContext('2d');
      ctx.scale(SCALE, SCALE);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,CW/SCALE,CH/SCALE);
      
      for (const p of finalPics) {
        try { const img = await loadImage(path.join(imagesDir, p.imgFile)); ctx.drawImage(img, Math.round(p.x-minX+PADDING), Math.round(p.y-minY+PADDING), p.w, p.h); } catch(e){}
      }
      for (const s of shapes) {
        const lx = Math.round(s.x-minX+PADDING), ty = Math.round(s.y-minY+PADDING);
        if (s.text && s.fillColor === null) { ctx.fillStyle = '#ffff00'; ctx.fillRect(lx,ty,s.w,s.h); }
        else if (s.fillColor) { ctx.fillStyle = s.fillColor; ctx.fillRect(lx,ty,s.w,s.h); }
        if (s.lineColor) { ctx.strokeStyle = s.lineColor; ctx.lineWidth = 2; ctx.strokeRect(lx,ty,s.w,s.h); }
        if (s.text) {
          const pad=4, aw=s.w-pad*2, ah=s.h-pad*2;
          let fs = Math.min(22, Math.max(10, Math.round(ah*0.7)));
          let lines;
          for (let ts=fs; ts>=8; ts--) {
            ctx.font = `bold ${ts}px "Microsoft YaHei","SimHei",sans-serif`;
            lines = wrapText(ctx, s.text, aw);
            if (lines.length*ts*1.2 <= ah || ts<=9) { fs=ts; break; }
          }
          ctx.font = `bold ${fs}px "Microsoft YaHei","SimHei",sans-serif`;
          lines = wrapText(ctx, s.text, aw);
          ctx.fillStyle='#0000FF'; ctx.textAlign='center'; ctx.textBaseline='middle';
          const lh=fs*1.2, th=lines.length*lh;
          const sy = ty+s.h/2-th/2+lh/2;
          lines.forEach((ln,i) => ctx.fillText(ln, lx+s.w/2, sy+i*lh));
        }
      }
      ctx.strokeStyle='#0000FF'; ctx.lineWidth=1.5;
      for (const c of conns) {
        const x1=Math.round(c.x-minX+PADDING), y1=Math.round(c.y-minY+PADDING), x2=x1+c.w, y2=y1+c.h;
        ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
        if (Math.abs(c.w)>5||Math.abs(c.h)>5) {
          const ang=Math.atan2(c.h,c.w), al=8;
          ctx.beginPath(); ctx.moveTo(x2,y2);
          ctx.lineTo(x2-al*Math.cos(ang-Math.PI/6), y2-al*Math.sin(ang-Math.PI/6));
          ctx.lineTo(x2-al*Math.cos(ang+Math.PI/6), y2-al*Math.sin(ang+Math.PI/6));
          ctx.closePath(); ctx.fillStyle='#0000FF'; ctx.fill();
        }
      }
      
      const outPath = path.join(sheetsDir, `sheet${sn}.png`);
      fs.writeFileSync(outPath, canvas.toBuffer('image/png'));
      console.log(`  渲染sheet${sn}合成图: ${finalPics.length}张图片 ${shapes.length}个标注 ${conns.length}条连线 -> ${CW}x${CH}`);
    }
  } catch (err) {
    console.error('提取图片失败:', err);
  }
  
  return result;
}


async function startServer() {
  const SQL = await initSqlJs();
  const dbPath = path.join(__dirname, 'database.sqlite');
  
  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }
  
  initDatabase();

  function queryAll(sql, params = []) {
    const stmt = db.prepare(sql);
    if (params.length > 0) {
      stmt.bind(params);
    }
    const result = [];
    while (stmt.step()) {
      result.push(stmt.getAsObject());
    }
    stmt.free();
    return result;
  }

  function queryOne(sql, params = []) {
    const stmt = db.prepare(sql);
    if (params.length > 0) {
      stmt.bind(params);
    }
    let result = null;
    if (stmt.step()) {
      result = stmt.getAsObject();
    }
    stmt.free();
    return result;
  }

  function execute(sql, params = []) {
    const stmt = db.prepare(sql);
    if (params.length > 0) {
      stmt.bind(params);
    }
    stmt.step();
    const lastID = execLastInsertRowid();
    const changes = db.getRowsModified();
    stmt.free();
    saveDatabase();
    return {
      changes,
      lastID
    };
  }

  function execLastInsertRowid() {
    const stmt = db.prepare('SELECT last_insert_rowid() as id');
    let result = null;
    if (stmt.step()) {
      result = stmt.getAsObject();
    }
    stmt.free();
    return result ? result.id : null;
  }

  function parseStringOrArray(str) {
    if (!str) return [];
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {}
    return str.split('\n').filter(line => line.trim());
  }

  app.get('/api/sops', (req, res) => {
    try {
      const sops = queryAll('SELECT * FROM sops ORDER BY created_at DESC');
      const result = sops.map(sop => {
        const stepCount = queryOne('SELECT COUNT(*) as count FROM steps WHERE sop_id = ?', [sop.id]);
        const questionCount = queryOne('SELECT COUNT(*) as count FROM questions WHERE sop_id = ?', [sop.id]);
        return {
          ...sop,
          step_count: stepCount ? stepCount.count : 0,
          question_count: questionCount ? questionCount.count : 0
        };
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/sops/:id', (req, res) => {
    try {
      const sopId = req.params.id;
      const sop = queryOne('SELECT * FROM sops WHERE id = ?', [sopId]);
      if (!sop) return res.status(404).json({ error: 'SOP not found' });

      const steps = queryAll('SELECT * FROM steps WHERE sop_id = ? ORDER BY order_index', [sopId]);
      
      if (steps.length === 0) {
        return res.json({ ...sop, steps: [] });
      }

      const stepIds = steps.map(s => s.id);
      const placeholders = stepIds.map(() => '?').join(',');
      const hotspots = queryAll(`SELECT * FROM hotspots WHERE step_id IN (${placeholders})`, stepIds);
      
      const stepsWithHotspots = steps.map(step => ({
        ...step,
        images: step.images ? JSON.parse(step.images) : [],
        warnings: parseStringOrArray(step.warnings),
        device_params: parseStringOrArray(step.device_params),
        hotspots: hotspots.filter(h => h.step_id === step.id)
      }));
      
      res.json({ ...sop, steps: stepsWithHotspots });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/sops', (req, res) => {
    try {
      const { title, description, document_no, version } = req.body;
      const result = execute(
        'INSERT INTO sops (title, description, document_no, version) VALUES (?, ?, ?, ?)',
        [title, description || '', document_no || '', version || '']
      );
      const sopId = result.lastID;
      
      execute(
        'INSERT INTO exam_settings (sop_id, question_count, pass_score) VALUES (?, 5, 60)',
        [sopId]
      );
      
      res.json({ id: sopId, title, description, document_no, version });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/sops/:id', (req, res) => {
    try {
      const { title, description, document_no, version } = req.body;
      const result = execute(
        'UPDATE sops SET title = ?, description = ?, document_no = ?, version = ? WHERE id = ?',
        [title, description || '', document_no || '', version || '', req.params.id]
      );
      res.json({ updated: result.changes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/sops/:id', (req, res) => {
    try {
      const result = execute('DELETE FROM sops WHERE id = ?', [req.params.id]);
      res.json({ deleted: result.changes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/sops/:id/steps', (req, res) => {
    try {
      const { title, description, standard_content, warnings, device_params, image_url, images, order_index, has_hotspot, station_no } = req.body;
      const result = execute(
        'INSERT INTO steps (sop_id, title, description, standard_content, warnings, device_params, image_url, images, order_index, has_hotspot, station_no) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [req.params.id, title, description || '', standard_content || '', warnings ? JSON.stringify(warnings) : null, device_params ? JSON.stringify(device_params) : null, image_url || '', images ? JSON.stringify(images) : null, order_index, has_hotspot === 1 ? 1 : 0, station_no || '']
      );
      res.json({ id: result.lastID });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/steps/:id', (req, res) => {
    try {
      const { title, description, standard_content, warnings, device_params, image_url, images, has_hotspot, station_no } = req.body;
      const result = execute(
        'UPDATE steps SET title = ?, description = ?, standard_content = ?, warnings = ?, device_params = ?, image_url = ?, images = ?, has_hotspot = ?, station_no = ? WHERE id = ?',
        [title, description || '', standard_content || '', warnings ? JSON.stringify(warnings) : null, device_params ? JSON.stringify(device_params) : null, image_url || '', images ? JSON.stringify(images) : null, has_hotspot === 1 ? 1 : 0, station_no || '', req.params.id]
      );
      res.json({ updated: result.changes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/steps/:id', (req, res) => {
    try {
      const result = execute('DELETE FROM steps WHERE id = ?', [req.params.id]);
      res.json({ deleted: result.changes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/steps/:id/hotspots', (req, res) => {
    try {
      const { x, y, radius, hint } = req.body;
      const result = execute(
        'INSERT INTO hotspots (step_id, x, y, radius, hint) VALUES (?, ?, ?, ?, ?)',
        [req.params.id, x, y, radius || 30, hint || '']
      );
      res.json({ id: result.lastID });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/hotspots/:id', (req, res) => {
    try {
      const result = execute('DELETE FROM hotspots WHERE id = ?', [req.params.id]);
      res.json({ deleted: result.changes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/sops/:sopId/questions', (req, res) => {
    try {
      const rows = queryAll(
        'SELECT * FROM questions WHERE sop_id = ? ORDER BY created_at DESC',
        [req.params.sopId]
      );
      const result = rows.map(r => ({
        ...r,
        options: r.options ? JSON.parse(r.options) : [],
        interactive_data: r.interactive_data ? JSON.parse(r.interactive_data) : null
      }));
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/sops/:sopId/questions', (req, res) => {
    try {
      const { type, question, options, answer, explanation, difficulty, interactive_data } = req.body;
      const result = execute(
        'INSERT INTO questions (sop_id, type, question, options, answer, explanation, difficulty, interactive_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [req.params.sopId, type || 'single', question, JSON.stringify(options || []), answer, explanation || '', difficulty || 1, interactive_data ? JSON.stringify(interactive_data) : null]
      );
      res.json({ id: result.lastID });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/questions/:id', (req, res) => {
    try {
      const { type, question, options, answer, explanation, difficulty, interactive_data } = req.body;
      const result = execute(
        'UPDATE questions SET type = ?, question = ?, options = ?, answer = ?, explanation = ?, difficulty = ?, interactive_data = ? WHERE id = ?',
        [type || 'single', question, JSON.stringify(options || []), answer, explanation || '', difficulty || 1, interactive_data ? JSON.stringify(interactive_data) : null, req.params.id]
      );
      res.json({ updated: result.changes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/questions/:id', (req, res) => {
    try {
      const result = execute('DELETE FROM questions WHERE id = ?', [req.params.id]);
      res.json({ deleted: result.changes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/sops/:sopId/exam/questions', (req, res) => {
    try {
      const count = parseInt(req.query.count) || 10;
      const sopId = req.params.sopId;
      
      const imageTypes = ['hotspot', 'sequence'];
      const scenarioType = ['scenario'];
      const matchType = ['match'];
      const basicTypes = ['single', 'judge', 'multiple', 'sort'];
      
      function shuffle(arr) {
        const a = [...arr];
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      }
      
      function getByType(type) {
        return queryAll(
          'SELECT * FROM questions WHERE sop_id = ? AND type = ? ORDER BY RANDOM()',
          [sopId, type]
        );
      }
      
      function getByTypes(types) {
        const placeholders = types.map(() => '?').join(',');
        return queryAll(
          `SELECT * FROM questions WHERE sop_id = ? AND type IN (${placeholders}) ORDER BY RANDOM()`,
          [sopId, ...types]
        );
      }
      
      let selected = [];
      const selectedIds = new Set();
      
      // 70%图片题（hotspot+sequence）、13%情景题、12%配对题、5%基础题（判断/单选）
      const imagePool = getByTypes(imageTypes);
      const scenarioPool = getByTypes(scenarioType);
      const matchPool = getByTypes(matchType);
      const basicPool = getByTypes(basicTypes);
      
      const maxImage = Math.min(imagePool.length, Math.round(count * 0.60));
      const maxScenario = Math.min(scenarioPool.length, Math.round(count * 0.20));
      const maxMatch = Math.min(matchPool.length, Math.round(count * 0.10));
      let maxBasic = count - maxImage - maxScenario - maxMatch;
      if (maxBasic < 0) maxBasic = 0;
      
      const pickFromPool = (pool, num) => {
        let picked = 0;
        const shuffled = shuffle(pool);
        for (const q of shuffled) {
          if (picked >= num) break;
          if (!selectedIds.has(q.id)) {
            selected.push(q);
            selectedIds.add(q.id);
            picked++;
          }
        }
        return picked;
      };
      
      pickFromPool(imagePool, maxImage);
      pickFromPool(scenarioPool, maxScenario);
      pickFromPool(matchPool, maxMatch);
      
      if (maxBasic > 0) {
        const picked = pickFromPool(basicPool, maxBasic);
        if (picked < maxBasic) {
          pickFromPool(imagePool, maxBasic - picked);
        }
      }
      
      if (selected.length < count) {
        const allRemaining = queryAll(
          'SELECT * FROM questions WHERE sop_id = ? ORDER BY RANDOM()',
          [sopId]
        );
        for (const q of allRemaining) {
          if (selected.length >= count) break;
          if (!selectedIds.has(q.id)) {
            selected.push(q);
            selectedIds.add(q.id);
          }
        }
      }
      
      selected = shuffle(selected).slice(0, count);
      
      const result = selected.map(r => ({
        ...r,
        options: r.options ? JSON.parse(r.options) : [],
        interactive_data: r.interactive_data ? JSON.parse(r.interactive_data) : null
      }));
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/sops/:sopId/exam-settings', (req, res) => {
    try {
      const row = queryOne(
        'SELECT * FROM exam_settings WHERE sop_id = ?',
        [req.params.sopId]
      );
      if (!row) {
        return res.json({ sop_id: req.params.sopId, question_count: 5, pass_score: 60 });
      }
      res.json(row);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/sops/:sopId/exam-settings', (req, res) => {
    try {
      const { question_count, pass_score } = req.body;
      const existing = queryOne(
        'SELECT id FROM exam_settings WHERE sop_id = ?',
        [req.params.sopId]
      );
      
      if (existing) {
        const result = execute(
          'UPDATE exam_settings SET question_count = ?, pass_score = ?, updated_at = CURRENT_TIMESTAMP WHERE sop_id = ?',
          [question_count || 5, pass_score || 60, req.params.sopId]
        );
        res.json({ updated: result.changes });
      } else {
        const result = execute(
          'INSERT INTO exam_settings (sop_id, question_count, pass_score) VALUES (?, ?, ?)',
          [req.params.sopId, question_count || 5, pass_score || 60]
        );
        res.json({ id: result.lastID });
      }
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 重置题库：使用无标注原图，图片实操+顺序题70% / 情景15% / 配对12% / 基础3%
  app.post('/api/sops/:sopId/reset-questions', (req, res) => {
    try {
      const sopId = req.params.sopId;
      
      execute('DELETE FROM questions WHERE sop_id = ?', [sopId]);
      
      const img = (name) => `/sop-docs/images/${name}`;
      
      const richQuestions = [
        // ========== 图片实操题 hotspot（12道）- 场景化、需思考 ==========
        {
          type: 'hotspot',
          question: '早班开机时发现设备所有指示灯都不亮、触摸屏也黑屏，首先应检查并操作哪个部件？',
          options: [], answer: '',
          explanation: '设备完全无电，首先检查总电源开关——黄色底座上的红色旋钮，旋至ON位置接通设备总电源',
          difficulty: 2,
          interactive_data: { image_url: img('image24.png'), tolerance: 20, hotspots: [{ x: 50, y: 28, radius: 20 }] }
        },
        {
          type: 'hotspot',
          question: '工控机系统启动完成、操作软件加载完毕后，要让设备开始自动生产作业，应该按哪个按钮？',
          options: [], answer: '',
          explanation: '三个按钮中间的绿色按钮是"启动"按钮，工控机就绪后按下它，设备才开始自动运行生产',
          difficulty: 2,
          interactive_data: { image_url: img('image25.png'), tolerance: 15, hotspots: [{ x: 48, y: 35, radius: 12 }] }
        },
        {
          type: 'hotspot',
          question: '生产作业中发现传送带电芯方向放反了，需要立刻切断设备动作，应按哪个按钮？',
          options: [], answer: '',
          explanation: '最右边的红色按钮是"停止"按钮，发现异常情况应立即按下停机，防止不良品流出或设备损坏',
          difficulty: 2,
          interactive_data: { image_url: img('image25.png'), tolerance: 15, hotspots: [{ x: 86, y: 35, radius: 12 }] }
        },
        {
          type: 'hotspot',
          question: '总电源已经打开，但触摸屏（操作界面）始终黑屏无任何显示，设备其他指示灯正常，最可能是哪个按钮没有开启？',
          options: [], answer: '',
          explanation: '最左边的绿色按钮是"PC电源"按钮，它独立控制工控机电脑；总电源开但PC电源未开时，触摸屏会黑屏',
          difficulty: 3,
          interactive_data: { image_url: img('image25.png'), tolerance: 15, hotspots: [{ x: 12, y: 35, radius: 12 }] }
        },
        {
          type: 'hotspot',
          question: '上料作业时，电芯必须放置在哪个载具中才能被传送带送入设备进行加工？',
          options: [], answer: '',
          explanation: '橙色方形托盘（载具）是装载纽扣电芯的专用容器，电芯必须放入托盘凹槽才能随传送带流转加工',
          difficulty: 2,
          interactive_data: { image_url: img('image12.png'), tolerance: 25, hotspots: [{ x: 50, y: 52, radius: 25 }] }
        },
        {
          type: 'hotspot',
          question: '图中被橙色载具承载的银色圆形部件是什么？请点击它所在区域',
          options: [], answer: '',
          explanation: '载具上整齐排列的银色圆形物体就是本工位加工检测的对象——纽扣电芯产品',
          difficulty: 2,
          interactive_data: { image_url: img('image12.png'), tolerance: 20, hotspots: [{ x: 50, y: 50, radius: 18 }] }
        },
        {
          type: 'hotspot',
          question: '将装好电芯的托盘放入传送带的哪个位置，才能开始自动流转进入设备加工？',
          options: [], answer: '',
          explanation: '传送带的入口端（图片上方位置）是放入物料托盘的位置，托盘从此处进入设备开始自动流程',
          difficulty: 2,
          interactive_data: { image_url: img('image12.png'), tolerance: 18, hotspots: [{ x: 50, y: 12, radius: 18 }] }
        },
        {
          type: 'hotspot',
          question: '在视觉检测工位，负责对电芯进行拍照识别和位置定位的部件在哪里？',
          options: [], answer: '',
          explanation: '工位上方黑色圆柱形部件是工业视觉相机（镜头），通过拍照识别电芯位置和外观，引导吸嘴精准取料',
          difficulty: 2,
          interactive_data: { image_url: img('image50.png'), tolerance: 15, hotspots: [{ x: 32, y: 8, radius: 12 }] }
        },
        {
          type: 'hotspot',
          question: '已完成上料、等待吸嘴取料的待加工电芯存放在哪个区域？',
          options: [], answer: '',
          explanation: '工作台面上的橙色方形料盘中整齐排列着待加工电芯，是吸嘴取料的起点位置',
          difficulty: 2,
          interactive_data: { image_url: img('image50.png'), tolerance: 25, hotspots: [{ x: 50, y: 65, radius: 25 }] }
        },
        {
          type: 'hotspot',
          question: '吸嘴从料盘吸取电芯后，会将其搬运到哪个位置进行检测加工作业？',
          options: [], answer: '',
          explanation: '相机正下方、料盘旁边的工作台面区域是吸嘴取料后放置电芯、进行视觉检测和加工的核心工位',
          difficulty: 3,
          interactive_data: { image_url: img('image50.png'), tolerance: 20, hotspots: [{ x: 50, y: 40, radius: 18 }] }
        },
        {
          type: 'hotspot',
          question: '批量上料时，预装满电芯的来料托盘放置在传送带的哪个区域？',
          options: [], answer: '',
          explanation: '传送带右侧黑色方形托盘里整齐排列着银色纽扣电芯，是批量来料的载具放置区域',
          difficulty: 2,
          interactive_data: { image_url: img('image5.png'), tolerance: 20, hotspots: [{ x: 78, y: 20, radius: 18 }] }
        },
        {
          type: 'hotspot',
          question: '开机自检时，系统提示"视觉系统通讯失败"，工程师让你检查相机连接，相机安装在什么位置？',
          options: [], answer: '',
          explanation: '工业相机安装在作业工位正上方（黑色柱状部件），俯拍工作台面进行视觉定位；通讯异常时需检查其连接',
          difficulty: 3,
          interactive_data: { image_url: img('image50.png'), tolerance: 15, hotspots: [{ x: 32, y: 8, radius: 12 }] }
        },

        // ========== 顺序操作题 sequence（4道）- 场景化流程 ==========
        {
          type: 'sequence',
          question: '早班开机作业流程：请按正确的操作顺序点击（提示：必须等电脑系统启动后才能启动设备）',
          options: [], answer: '',
          explanation: '正确开机顺序：①先按PC电源启动工控机电脑，等待系统和软件加载完成→②再按启动按钮让设备进入自动运行；顺序反了设备会报警',
          difficulty: 2,
          interactive_data: {
            image_url: img('image25.png'), tolerance: 15,
            points: [{ x: 12, y: 35 }, { x: 48, y: 35 }]
          }
        },
        {
          type: 'sequence',
          question: '正常下班停机流程：请按正确顺序点击（提示：先让设备停止动作，再关闭控制系统）',
          options: [], answer: '',
          explanation: '正确停机顺序：①先按红色停止按钮让设备停止运转→②再按PC电源关闭工控机电脑；直接关PC电源可能导致数据丢失',
          difficulty: 2,
          interactive_data: {
            image_url: img('image25.png'), tolerance: 15,
            points: [{ x: 86, y: 35 }, { x: 12, y: 35 }]
          }
        },
        {
          type: 'sequence',
          question: '单个电芯检测作业流程：请按电芯在工位上的流转顺序依次点击（物料放入→视觉识别→加工作业）',
          options: [], answer: '',
          explanation: '作业流程：①先将电芯放入橙色料盘（上料）→②上方相机拍照定位电芯位置→③吸嘴将电芯搬运到加工台面进行检测',
          difficulty: 3,
          interactive_data: {
            image_url: img('image50.png'), tolerance: 18,
            points: [{ x: 50, y: 65 }, { x: 32, y: 8 }, { x: 50, y: 40 }]
          }
        },
        {
          type: 'sequence',
          question: '上料操作流程：请按正确顺序点击（检查→放入）',
          options: [], answer: '',
          explanation: '上料流程：①先目视检查托盘中电芯的方向、外观是否正常（无放反、无破损）→②确认无误后将托盘平稳放入传送带入口',
          difficulty: 2,
          interactive_data: {
            image_url: img('image12.png'), tolerance: 22,
            points: [{ x: 50, y: 50 }, { x: 50, y: 12 }]
          }
        },

        // ========== 情景题（8道）==========
        {
          type: 'scenario', question: '设备正常运行中，产品卡在传送带里了，应该怎么做？',
          options: ['直接伸手去拿出来', '立即按停止按钮，停机后处理', '用工具去撬', '不管它继续做'],
          answer: 'B',
          explanation: '设备运行中严禁伸手或用工具接触运动部位，必须先停机再处理',
          difficulty: 2, interactive_data: {
            scenario: '设备正在自动运转，突然"咔哒"一声，一个产品卡在了传送带和夹具之间。如果不处理可能损坏设备。',
            consequences: {
              A: '错误！运行时伸手非常危险，可能造成严重人身伤害。',
              B: '正确！先按停止按钮确保设备停机，再安全处理卡住的产品。',
              C: '错误！用工具撬可能损坏设备或工具飞出伤人。',
              D: '错误！置之不理会导致设备损坏或批量不良。'
            }
          }
        },
        {
          type: 'scenario', question: '触摸屏显示报警代码，但设备还在运转，应该怎么办？',
          options: ['不管它继续生产', '立即停止作业，查看报警信息并上报', '自己重启设备消警', '等下班再说'],
          answer: 'B',
          explanation: '任何报警都说明设备有异常，必须确认清楚再继续',
          difficulty: 2, interactive_data: {
            scenario: '触摸屏右上角显示红色报警代码E-021，但设备还在正常运转，产品看起来也没问题。你没见过这个报警代码，但产量任务很紧。',
            consequences: {
              A: '错误！忽视报警可能让小问题变大故障，产生批量不良。',
              B: '正确！及时停止查看报警含义，不确定就上报班组长或工程师。',
              C: '错误！不查原因就重启只是消除了显示，根本问题没解决。',
              D: '错误！拖延处理可能错过最佳时机，造成更大损失。'
            }
          }
        },
        {
          type: 'scenario', question: '交接班时上一班说"设备有点问题但不影响用"，你应该？',
          options: ['他说没问题就继续用', '当面确认设备状态，检查后再接班', '先做着看', '直接签字接班'],
          answer: 'B',
          explanation: '交接班必须当面确认设备状态，含糊交接可能导致事故',
          difficulty: 2, interactive_data: {
            scenario: '你刚来接班，老李急着要走，说"设备我修了一下，有点小问题但不影响做货，你接着用"，没有填写交接记录。',
            consequences: {
              A: '错误！不确认清楚就使用，出了问题责任在你。',
              B: '正确！当面确认设备状态，有问题记录清楚，确认安全后再接班。',
              C: '错误！带隐患生产风险很大，可能导致安全事故或批量不良。',
              D: '错误！随便签字意味着你认可设备正常，后续问题由你承担。'
            }
          }
        },
        {
          type: 'scenario', question: '你发现SOP上写的操作方法和老员工教你的不一样，应该？',
          options: ['按老员工教的做', '按SOP做，同时向线长/工艺确认', '哪个方便按哪个做', '问旁边同事'],
          answer: 'B',
          explanation: 'SOP是标准文件，必须以SOP为准，有差异及时反馈确认',
          difficulty: 2, interactive_data: {
            scenario: '你按老员工教的"捷径"方法做了一周，今天看SOP发现步骤不一样。老员工说"我一直这么做，SOP是写给外行看的，这样快"。',
            consequences: {
              A: '错误！经验不能代替标准，不按SOP操作出了问题责任在自己。',
              B: '正确！严格按SOP作业，同时向线长或工艺工程师反馈差异。',
              C: '错误！"方便快捷"不是标准，随意操作是品质和安全的大忌。',
              D: '错误！同事也可能用错方法，应找线长或工艺人员确认。'
            }
          }
        },
        {
          type: 'scenario', question: '生产中发现连续3个产品都有同样的外观不良，应该？',
          options: ['继续做，后面可能就好了', '立即停机反馈，隔离不良品', '把不良品偷偷扔掉', '调慢速度继续做'],
          answer: 'B',
          explanation: '连续出现相同不良说明设备/参数有系统性问题，必须停机处理',
          difficulty: 2, interactive_data: {
            scenario: '你在检测位发现连续3个电芯都有同样的划痕不良，之前都是好的。今天产能目标还差很多。',
            consequences: {
              A: '错误！连续不良说明有系统性问题，继续做只会产生更多不良品。',
              B: '正确！立即停机，隔离不良品并上报，避免批量不良。',
              C: '错误！隐匿不良品是严重违规，流到客户端后果更严重。',
              D: '错误！调慢速度不解决根本问题，不良原因仍然存在。'
            }
          }
        },
        {
          type: 'scenario', question: '工作中需要离开工位去洗手间，应该怎么做？',
          options: ['直接走，很快回来', '按下暂停/停止，告知旁边同事帮忙看一下', '让设备自己跑', '关掉电源'],
          answer: 'B',
          explanation: '离开工位必须确保设备处于安全状态，不能让设备无人看管运行',
          difficulty: 1, interactive_data: {
            scenario: '你正在看机，突然需要去洗手间，设备正在正常自动运行。',
            consequences: {
              A: '错误！设备运行时无人值守，出异常无法及时处理，非常危险。',
              B: '正确！先暂停设备，告诉旁边同事临时照看一下，尽快返回。',
              C: '错误！无人看管的自动运行设备一旦卡料或异常，会造成严重损失。',
              D: '错误！不需要关总电源，按暂停或停止即可，频繁开关影响设备寿命。'
            }
          }
        },
        {
          type: 'scenario', question: '第一次操作这台设备，你还不太熟练，应该？',
          options: ['看着别人怎么做就跟着做', '先认真学习SOP，在师傅指导下练习', '自己摸索试试', '只做简单的，难的跳过'],
          answer: 'B',
          explanation: '新设备操作必须经过培训和指导，不能盲目尝试',
          difficulty: 1, interactive_data: {
            scenario: '线长安排你操作一台之前没接触过的检测设备，明天就要独立上岗。',
            consequences: {
              A: '错误！看别人做可能只看到表面，关键参数和注意事项不清楚。',
              B: '正确！先学习SOP理解标准流程，在师傅监督指导下实操练习。',
              C: '错误！自己摸索可能误操作导致设备损坏或安全事故。',
              D: '错误！挑简单的做不能胜任岗位，遇到异常不会处理。'
            }
          }
        },
        {
          type: 'scenario', question: '清洁设备时，下列哪种做法是正确的？',
          options: ['用湿抹布直接擦带电部位', '停机断电后用干布或指定清洁剂清洁', '用高压气枪吹灰尘', '设备运行时边做边清洁'],
          answer: 'B',
          explanation: '设备清洁必须停机断电，使用指定工具和方法',
          difficulty: 1, interactive_data: {
            scenario: '下班前需要清洁设备，设备表面有灰尘和一些污渍。',
            consequences: {
              A: '错误！湿抹布接触带电部分有触电危险，可能造成短路。',
              B: '正确！停机断电后，用干布或指定清洁剂进行清洁，安全又有效。',
              C: '错误！高压气枪可能把灰尘吹进设备内部精密部件，造成故障。',
              D: '错误！运行中清洁非常危险，衣物或工具可能被卷入。'
            }
          }
        },

        // ========== 配对题（6道）==========
        {
          type: 'match', question: '请将按钮颜色与对应的功能配对：',
          options: [], answer: '0-0,1-1',
          explanation: '红色=停止/急停；绿色=启动/电源；按钮是设备操作最基本的交互元素',
          difficulty: 1, interactive_data: {
            leftItems: ['🔴 红色按钮', '🟢 绿色按钮'],
            rightItems: ['停止设备/紧急停机', '启动设备/接通电源']
          }
        },
        {
          type: 'match', question: '请将设备部件与其用途配对：',
          options: [], answer: '0-2,1-3,2-0,3-1',
          explanation: '了解各部件功能是安全操作设备的基础',
          difficulty: 1, interactive_data: {
            leftItems: ['上料位', '工业相机', '电芯托盘', '传送带'],
            rightItems: ['装载纽扣电芯的载具', '输送托盘流动的轨道', '放入待加工物料的位置', '视觉定位检测产品']
          }
        },
        {
          type: 'match', question: '请将指示灯状态与设备状态配对：',
          options: [], answer: '0-2,1-3,2-1,3-0',
          explanation: '通过指示灯颜色可以快速判断设备当前状态',
          difficulty: 1, interactive_data: {
            leftItems: ['🟢 绿灯亮', '🔴 红灯亮', '🟡 黄灯亮', '⚫ 灯不亮'],
            rightItems: ['设备未通电/未启动', '设备待机/等待操作', '设备正常运行中', '设备故障/报警/急停']
          }
        },
        {
          type: 'match', question: '请将操作步骤与正确顺序配对（开机流程）：',
          options: [], answer: '0-1,1-2,2-0',
          explanation: '正确的开机顺序能保护设备，避免因系统未就绪导致故障',
          difficulty: 2, interactive_data: {
            leftItems: ['第一步', '第二步', '第三步'],
            rightItems: ['按下启动按钮开始生产', '旋开总电源旋钮', '按下PC电源启动电脑']
          }
        },
        {
          type: 'match', question: '请将异常情况与正确处理方式配对：',
          options: [], answer: '0-1,1-2,2-3,3-0',
          explanation: '不同异常需要不同的处理方式，正确应对能减少损失',
          difficulty: 2, interactive_data: {
            leftItems: ['产品卡料', '设备报警', '连续不良', '安全隐患'],
            rightItems: ['立即停机上报', '按下急停按钮', '查看报警代码', '停机隔离产品']
          }
        },
        {
          type: 'match', question: '请将个人防护用品（PPE）与使用场景配对：',
          options: [], answer: '0-1,1-3,2-0,3-2',
          explanation: '正确佩戴劳保用品是安全生产的基本要求',
          difficulty: 1, interactive_data: {
            leftItems: ['防静电手环', '防护眼镜', '劳保鞋', '防尘口罩'],
            rightItems: ['操作设备时防止砸伤', '接触电子元件防止静电', '清洁设备时防止吸入粉尘', '检查产品时防止碎屑溅入眼睛']
          }
        },

        // ========== 判断题（5道）==========
        {
          type: 'judge', question: '设备运行中，可以打开安全防护罩取出卡住的产品。',
          options: ['正确', '错误'], answer: 'B',
          explanation: '错误！设备运行中严禁打开安全防护罩，必须先按停止按钮停机后再处理',
          difficulty: 1, interactive_data: null
        },
        {
          type: 'judge', question: '只要产品做出来了，不按SOP操作也没关系。',
          options: ['正确', '错误'], answer: 'B',
          explanation: '错误！SOP是经过验证的标准作业方法，不按SOP操作可能导致安全事故、品质不良或设备损坏',
          difficulty: 1, interactive_data: null
        },
        {
          type: 'judge', question: '开机时应该先打开PC电源，等系统启动后再按启动按钮。',
          options: ['正确', '错误'], answer: 'A',
          explanation: '正确！必须先启动工控机电脑系统，系统就绪后才能启动设备运行，否则可能报错',
          difficulty: 1, interactive_data: null
        },
        {
          type: 'judge', question: '发现设备异常声音但还能运转，可以继续生产等下班再报修。',
          options: ['正确', '错误'], answer: 'B',
          explanation: '错误！异常声音往往是故障前兆，继续运行可能造成设备严重损坏，应立即停机检查',
          difficulty: 1, interactive_data: null
        },
        {
          type: 'judge', question: '交接班时应该当面确认设备状态和生产情况，做好交接记录。',
          options: ['正确', '错误'], answer: 'A',
          explanation: '正确！完整的交接班能明确责任，及时发现问题，避免信息断层导致事故',
          difficulty: 1, interactive_data: null
        },

        // ========== 单选题（4道）==========
        {
          type: 'single', question: '设备总电源开关通常是什么颜色和形状？',
          options: ['绿色方形按钮', '红色大旋钮（黄色底座）', '黑色拨动开关', '橙色触摸按钮'],
          answer: 'B',
          explanation: '工业设备总电源开关通常是黄色底座上的红色大旋钮，符合安全标准、辨识度高',
          difficulty: 1, interactive_data: null
        },
        {
          type: 'single', question: '上料前首先要做什么检查？',
          options: ['检查物料外观和方向', '直接开机', '先做几个产品试试', '问旁边的人'],
          answer: 'A',
          explanation: '上料前必须检查电芯外观有无损伤、方向是否正确，防止不良品流入或卡料',
          difficulty: 1, interactive_data: null
        },
        {
          type: 'single', question: 'SOP（标准作业指导书）的作用是什么？',
          options: ['只是装饰文件', '规定标准作业方法，保证品质和安全', '给客户看的', '给新员工看的'],
          answer: 'B',
          explanation: 'SOP是经过验证的标准作业方法，所有人必须严格遵守，以保证产品品质和操作安全',
          difficulty: 1, interactive_data: null
        },
        {
          type: 'single', question: '设备上的工业相机主要用来做什么？',
          options: ['给产品拍照留念', '视觉定位和外观检测', '监控员工操作', '扫码记录产量'],
          answer: 'B',
          explanation: '工业相机用于视觉定位电芯位置引导吸嘴取料，以及检测产品外观缺陷',
          difficulty: 2, interactive_data: null
        }
      ];

      let addedCount = 0;
      richQuestions.forEach(q => {
        execute(
          'INSERT INTO questions (sop_id, type, question, options, answer, explanation, difficulty, interactive_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [sopId, q.type, q.question, JSON.stringify(q.options), q.answer, q.explanation, q.difficulty, q.interactive_data ? JSON.stringify(q.interactive_data) : null]
        );
        addedCount++;
      });

      execute(
        'INSERT OR REPLACE INTO exam_settings (sop_id, question_count, pass_score) VALUES (?, ?, ?)',
        [sopId, 10, 80]
      );

      res.json({ message: '题库重置成功', addedCount });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/sessions', (req, res) => {
    try {
      const { sop_id, user_name, total_steps, total_questions, mode } = req.body;
      const result = execute(
        'INSERT INTO sessions (sop_id, user_name, total_steps, total_questions, mode) VALUES (?, ?, ?, ?, ?)',
        [sop_id, user_name || '匿名学员', total_steps || 0, total_questions || 0, mode || 'study']
      );
      res.json({ id: result.lastID });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/responses', (req, res) => {
    try {
      const { session_id, step_id, question_id, user_answer, is_correct, attempts } = req.body;
      const result = execute(
        'INSERT INTO responses (session_id, step_id, question_id, user_answer, is_correct, attempts) VALUES (?, ?, ?, ?, ?, ?)',
        [session_id, step_id || null, question_id || null, user_answer || '', is_correct ? 1 : 0, attempts || 1]
      );
      res.json({ id: result.lastID });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/sessions/:id', (req, res) => {
    try {
      const { score, correct_steps, correct_count } = req.body;
      const result = execute(
        'UPDATE sessions SET score = ?, correct_steps = ?, correct_count = ? WHERE id = ?',
        [score || 0, correct_steps || 0, correct_count || 0, req.params.id]
      );
      res.json({ updated: result.changes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/sessions', (req, res) => {
    try {
      const rows = queryAll(`
        SELECT s.*, sop.title as sop_title 
        FROM sessions s 
        JOIN sops sop ON s.sop_id = sop.id 
        ORDER BY s.created_at DESC
      `, []);
      res.json(rows);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/sessions/:id', (req, res) => {
    try {
      const session = queryOne('SELECT * FROM sessions WHERE id = ?', [req.params.id]);
      if (!session) return res.status(404).json({ error: 'Session not found' });
      
      const responses = queryAll('SELECT * FROM responses WHERE session_id = ?', [req.params.id]);
      res.json({ ...session, responses });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/sessions/:id', (req, res) => {
    try {
      execute('DELETE FROM responses WHERE session_id = ?', [req.params.id]);
      const result = execute('DELETE FROM sessions WHERE id = ?', [req.params.id]);
      if (result.changes === 0) return res.status(404).json({ error: 'Session not found' });
      res.json({ deleted: result.changes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/sessions', (req, res) => {
    try {
      const confirm = req.query.confirm;
      if (confirm !== 'true') {
        return res.status(400).json({ error: '请传入 confirm=true 参数以确认清空所有培训记录' });
      }
      execute('DELETE FROM responses', []);
      const result = execute('DELETE FROM sessions', []);
      res.json({ deleted: result.changes, message: '所有培训记录已清空' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/import-sop', async (req, res) => {
    try {
      const { filePath } = req.body;
      let actualPath = filePath;
      if (!actualPath) {
        const parentDir = path.join(__dirname, '..');
        const files = fs.readdirSync(parentDir).filter(f => f.endsWith('.xlsx') && !f.startsWith('~'));
        if (files.length === 0) {
          return res.status(400).json({ error: '未找到SOP文件，请在上级目录放置.xlsx文件' });
        }
        actualPath = path.join(parentDir, files[0]);
      }
      const sopData = await parseSOPExcel(actualPath);
      
      if (!sopData) {
        return res.status(400).json({ error: '解析SOP文档失败' });
      }

      sopData.stations.forEach((station, idx) => {
        station.pdf_url = sopData.pdfUrl || '';
        station.pdf_page = idx + 2;
      });

      const sopResult = execute(
        'INSERT INTO sops (title, description, document_no, version) VALUES (?, ?, ?, ?)',
        [sopData.title, sopData.description, sopData.documentNo, sopData.version]
      );
      const sopId = sopResult.lastID;

      execute(
        'INSERT INTO exam_settings (sop_id, question_count, pass_score) VALUES (?, 5, 60)',
        [sopId]
      );

      let stepIndex = 0;
      const questions = [];

      sopData.stations.forEach((station) => {
        const firstImage = station.image_url || (station.images && station.images.length > 0 ? station.images[0] : '');
        execute(
          'INSERT INTO steps (sop_id, order_index, title, description, standard_content, warnings, device_params, image_url, images, pdf_page, pdf_url, station_no, has_hotspot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)',
          [sopId, stepIndex++, station.title, station.standard_content || '', station.standard_content || '', JSON.stringify(station.warnings || []), JSON.stringify(station.device_params || []), firstImage, station.images ? JSON.stringify(station.images) : null, station.pdf_page || null, station.pdf_url || '', station.stationNo]
        );

        if (station.questions) {
          station.questions.forEach(q => {
            questions.push({ ...q, sopId });
          });
        }
      });

      const allQuestions = [...questions, ...sopData.generalQuestions];
      
      allQuestions.forEach(q => {
        execute(
          'INSERT INTO questions (sop_id, type, question, options, answer, explanation, difficulty, interactive_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [sopId, q.type, q.question, JSON.stringify(q.options), q.answer, q.explanation || '', q.difficulty || 1, q.interactive_data ? JSON.stringify(q.interactive_data) : null]
        );
      });

      res.json({ 
        message: 'SOP导入成功', 
        sopId,
        stepCount: sopData.stations.length,
        questionCount: allQuestions.length
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  async function parseSOPExcel(filePath) {
    try {
      const workbook = XLSX.readFile(filePath);
      const sheetImages = await extractImagesFromXlsx(filePath);
      const stations = [];
      const generalQuestions = [];
      let docNo = '';
      let version = '';
      let docTitle = '';
      let pdfUrl = '';

      // 自动检测PDF文件
      const parentDir = path.dirname(filePath);
      try {
        const pdfFiles = fs.readdirSync(parentDir).filter(f => f.toLowerCase().endsWith('.pdf'));
        if (pdfFiles.length > 0) {
          pdfUrl = '/sop-docs/' + pdfFiles[0];
          const pdfSrc = path.join(parentDir, pdfFiles[0]);
          const pdfDest = path.join(__dirname, 'public', 'sop-docs', pdfFiles[0]);
          if (!fs.existsSync(pdfDest)) fs.copyFileSync(pdfSrc, pdfDest);
        }
      } catch(e) {}

      // 首先从第一个sheet提取文档信息（文件编号、版本、标题）
      if (workbook.SheetNames.length > 0) {
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const firstData = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });
        for (const row of firstData) {
          const rowStr = row.join(' ');
          if (!docNo) {
            const m = rowStr.match(/WI-[A-Z]+-\d+/);
            if (m) docNo = m[0];
          }
          if (!version) {
            const vm = rowStr.match(/版本\s*[：:]\s*([A-Z]\d?\/?\d*)/);
            if (vm) version = vm[1];
          }
        }
      }

      workbook.SheetNames.forEach((sheetName, sheetIdx) => {
        const sheetNum = sheetIdx;
        const images = sheetImages[sheetNum] || [];
        const hasComposite = fs.existsSync(path.join(__dirname, 'public', 'sop-docs', 'sheets', `sheet${sheetNum}.png`));
        
        const sheet = workbook.Sheets[sheetName];
        const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        
        let stationNo = '';
        let stationName = sheetName;
        let mainContent = '';
        let bottomWarning = '';
        let hasWorkStandard = false;

        let foundBottomWarn = false;

        data.forEach((row, rowIdx) => {
          const rowStr = row.join(' ');
          
          if (rowStr.includes('文件编号') || rowStr.includes('WI-ENG')) {
            const match = rowStr.match(/WI-ENG-\d+/);
            if (match) docNo = match[0];
          }
          if (rowStr.includes('版本')) {
            const verMatch = rowStr.match(/版本\s*[：:]\s*([A-Z]\d?\/?\d*)/);
            if (verMatch) version = verMatch[1];
          }
          
          if ((rowIdx >= 3 && rowIdx <= 8) && rowStr.includes('工站名称')) {
            for (let i = 0; i < row.length; i++) {
              const cell = String(row[i] || '').trim();
              if (cell.includes('工站名称') && i + 1 < row.length) {
                for (let j = i + 1; j < Math.min(i + 6, row.length); j++) {
                  const candidate = String(row[j] || '').trim();
                  if (candidate && candidate.length > 1 && !candidate.includes('工站') && 
                      !candidate.includes('标准人数') && !candidate.includes('页码') &&
                      !candidate.includes('版本') && !candidate.includes('文件编号') &&
                      !candidate.includes('制成类别')) {
                    stationName = candidate;
                    break;
                  }
                }
                break;
              }
            }
          }
          
          if ((rowIdx >= 3 && rowIdx <= 8) && rowStr.includes('工站序号') && rowStr.includes('OP')) {
            const opMatch = rowStr.match(/OP\d+/);
            if (opMatch) stationNo = opMatch[0];
          }

          if (foundBottomWarn) return;

          let warnLabelFound = false;
          for (let ci = 0; ci < row.length; ci++) {
            const cellText = String(row[ci] || '').trim();
            if (cellText === '注意事项：' || cellText === '注意事项:' || cellText === '注意事项') {
              for (let cj = ci + 1; cj < Math.min(ci + 5, row.length); cj++) {
                const candidate = String(row[cj] || '').trim();
                if (candidate && candidate.length > 5) {
                  bottomWarning = candidate;
                  foundBottomWarn = true;
                  break;
                }
              }
              if (!foundBottomWarn) {
                warnLabelFound = true;
              }
              break;
            }
            const warnInCell = cellText.match(/注意事项[：:]\s*(.+)/);
            if (warnInCell) {
              const w = warnInCell[1].trim();
              if (w && w.length > 5) {
                bottomWarning = w;
                foundBottomWarn = true;
                break;
              }
            }
          }

          if (warnLabelFound && !foundBottomWarn) {
            return;
          }

          row.forEach(cell => {
            if (cell == null) return;
            const text = String(cell).trim();
            
            if (text.includes('作业标准：') || text.includes('作业标准:')) {
              const idx = Math.max(text.indexOf('作业标准：'), text.indexOf('作业标准:'));
              mainContent = text.substring(idx + 5);
              hasWorkStandard = true;
            }
          });
        });

        let standardContent = '';
        const warnings = [];

        if (mainContent) {
          const bottomWarnIdx = Math.max(
            mainContent.lastIndexOf('注意事项：'),
            mainContent.lastIndexOf('注意事项:')
          );
          
          if (bottomWarnIdx >= 0) {
            const warnPart = mainContent.substring(bottomWarnIdx + 5).trim();
            if (warnPart) {
              const firstLine = warnPart.split(/\n/)[0].trim();
              if (firstLine && firstLine.length > 3) {
                warnings.push(firstLine);
              }
            }
            standardContent = mainContent.substring(0, bottomWarnIdx).trim();
          } else {
            standardContent = mainContent.trim();
          }
          
          const newCodeIdx = standardContent.indexOf('新国标代指内容如下');
          if (newCodeIdx >= 0) {
            standardContent = standardContent.substring(0, newCodeIdx).trim();
          }
        }

        if (bottomWarning) {
          warnings.push(bottomWarning);
        }

        const compositeImage = `/sop-docs/sheets/sheet${sheetNum}.png`;

        const isContentSheet = hasComposite && (hasWorkStandard || stationNo);

        if (stationName && isContentSheet) {
          stations.push({
            stationNo: stationNo,
            title: stationName,
            standard_content: standardContent,
            warnings: warnings,
            images: [],
            image_url: hasComposite ? compositeImage : (images.length > 0 ? images[0] : ''),
            questions: generateQuestionsFromContent(standardContent, stationName)
          });
        }
      });

      if (docNo) {
        generalQuestions.push({
          type: 'single',
          question: `本作业指导书的文件编号是？`,
          options: [docNo, 'WI-ENG-0001', 'WI-ENG-9999', 'WI-PROD-0001'],
          answer: 'A',
          explanation: `文件编号为${docNo}`,
          difficulty: 1,
          interactive_data: null
        });
      }

      // 扩充丰富的通用题库 - 多种题型
      generalQuestions.push(
        // ========== 安全基础题 ==========
        {
          type: 'multiple',
          question: '进入生产车间，以下哪些装备是必须正确佩戴的？',
          options: ['防静电手环/工服', '工牌', '拖鞋', '手指套（接触电芯工位）'],
          answer: 'A,B,D',
          explanation: '进入车间必须穿工服、戴工牌，接触电芯工位还需佩戴手指套和防静电手环，严禁穿拖鞋',
          difficulty: 1,
          interactive_data: null
        },
        {
          type: 'judge',
          question: '只要没人看见，作业时可以暂时不佩戴防护用品。',
          options: ['正确', '错误'],
          answer: 'B',
          explanation: '错误！佩戴防护用品是保护自身安全，不是做给别人看的，任何时候都必须严格遵守',
          difficulty: 1,
          interactive_data: null
        },
        {
          type: 'fill',
          question: '作业前需要检查设备状态，确认____正常，____显示绿色待机状态后，方可开始作业。',
          options: [],
          answer: '设备外观,电源指示灯',
          explanation: '作业前必须检查设备外观无异常，电源指示灯绿色表示待机正常',
          difficulty: 1,
          interactive_data: {
            blanks: [
              { answer: '设备外观', hint: '看设备有没有什么问题？' },
              { answer: '电源指示灯', hint: '看哪个灯？' }
            ]
          }
        },
        
        // ========== 情景题 - 沉浸式体验 ==========
        {
          type: 'scenario',
          question: '早上刚上班，你来到工位准备开始一天的工作，正确的第一步应该做什么？',
          options: ['立即开机开始生产，赶产量', '检查设备状态、物料是否正确、穿戴好防护用品', '先和同事聊一会儿天', '直接拿料开始做'],
          answer: 'B',
          explanation: '作业前准备是质量和安全的第一步，必须先检查设备、物料、防护措施到位再开始',
          difficulty: 1,
          interactive_data: {
            scenario: '早上8:00，你准时来到车间。今天的生产任务比较紧，线长已经在催了。你的工位上设备看起来和昨天一样，旁边放着今天要加工的物料。同事小李已经开机开始干活了。',
            consequences: {
              A: '错误！不检查就开机可能使用错误物料或设备带故障运行，导致批量不良品甚至安全事故，反而更耽误时间。',
              B: '正确！做好岗前检查是好习惯，磨刀不误砍柴工，能有效避免后续问题。',
              C: '错误！上班时间聊天耽误生产，也影响自己和他人的工作状态。',
              D: '错误！直接拿料不做检查，可能用错物料或跳过必要准备，产生质量问题。'
            }
          }
        },
        {
          type: 'scenario',
          question: '你在作业时发现连续3个产品都出现了同样的不良，你应该怎么做？',
          options: ['继续做，等组长发现再说', '立即停机，保留不良品，呼叫组长/品质', '偷偷把不良品藏起来', '自己调整设备参数继续生产'],
          answer: 'B',
          explanation: '连续出现同样不良说明可能存在系统性问题，必须立即停机上报，防止产生更多不良',
          difficulty: 2,
          interactive_data: {
            scenario: '你在焊接工位作业，已经做了50个产品都没问题。但突然连续3个都出现虚焊的情况。你检查了一下，自己的操作手法和平常一样。后面还有一堆物料等着加工，停机的话可能完不成今天的产量目标。',
            consequences: {
              A: '错误！继续做会产生更多不良品，流到下一站甚至客户端，造成的损失远大于停机损失。',
              B: '正确！立即停机是正确做法，保留不良品便于分析原因，叫专业人员处理才能真正解决问题。',
              C: '错误！藏不良品是严重违反品质纪律的行为，会导致问题扩大，后果非常严重。',
              D: '错误！私自调机可能造成设备更大故障，而且没有找到根本原因，问题依然存在。'
            }
          }
        },
        
        // ========== 5S配对题 ==========
        {
          type: 'match',
          question: '请将以下5S活动与其正确的描述配对：',
          options: [],
          answer: '0-1,1-3,2-0,3-2',
          explanation: '5S是现场管理的基础：整理区分要与不要；整顿定点定位；清扫清除脏污；清洁制度化保持；素养养成习惯',
          difficulty: 2,
          interactive_data: {
            leftItems: ['整理 SEIRI', '整顿 SEITON', '清扫 SEISO', '清洁 SEIKETSU'],
            rightItems: ['将前3S做法制度化、规范化，维持成果', '区分需要和不需要的物品，清除不需要的', '清除工作场所的垃圾、灰尘和污垢', '将需要的物品定量定位摆放，明确标识，取用方便']
          }
        },
        
        // ========== 排序题 - 流程顺序 ==========
        {
          type: 'sort',
          question: '发现不良品时，请选择正确的处理流程顺序：',
          options: ['标识并隔离不良品', '立即停机/暂停作业', '呼叫组长或品质人员确认', '填写不良记录并放入红色不良品盒', '分析原因，改善后恢复生产'],
          answer: '1,0,2,3,4',
          explanation: '正确顺序：停机→隔离→上报→记录→改善恢复',
          difficulty: 2,
          interactive_data: null
        },
        {
          type: 'sort',
          question: '交接班时的正确流程是？',
          options: ['交接设备运行状态和注意事项', '交接物料数量和状态', '交接未完成的产品和品质问题', '交接工具和5S状态', '双方签字确认'],
          answer: '0,1,2,3,4',
          explanation: '交接班要交接清楚：设备→物料→产品→工具/5S→签字确认，做到清清楚楚交接',
          difficulty: 2,
          interactive_data: null
        },
        
        // ========== 品质意识题 ==========
        {
          type: 'multiple',
          question: '关于"不接受不良、不制造不良、不流出不良"，以下说法正确的是？',
          options: ['上一站流来的不良品要拒收', '自己要按标准作业，不做不良品', '发现自己做的不良品不能流到下一站', '不良品只要不多就没关系'],
          answer: 'A,B,C',
          explanation: '三不原则是品质的基础：不接受、不制造、不流出不良，任何不良都要严肃对待',
          difficulty: 2,
          interactive_data: null
        },
        {
          type: 'judge',
          question: '产品只要功能正常，外观有一点划痕没关系，可以流下去。',
          options: ['正确', '错误'],
          answer: 'B',
          explanation: '错误！外观也是品质标准的一部分，划痕可能影响产品性能或客户体验，必须按标准判定',
          difficulty: 1,
          interactive_data: null
        },
        
        // ========== 安全应急题 ==========
        {
          type: 'scenario',
          question: '如果发现车间起火，火势不大，你应该怎么做？',
          options: ['立即拿灭火器扑救，同时呼喊其他人', '赶紧自己跑掉', '继续干活，火不大没关系', '先收拾好自己的东西再走'],
          answer: 'A',
          explanation: '初期火灾最容易扑救，使用灭火器并呼叫支援是正确做法，但要确保自身安全',
          difficulty: 2,
          interactive_data: {
            scenario: '你在工位作业时，突然闻到焦糊味，转头发现旁边一个角落的纸箱冒烟起火了，火势目前还不大，旁边就有灭火器。车间里还有其他同事在工作。',
            consequences: {
              A: '正确！初期火灾是最佳扑救时机，使用灭火器并大声呼喊提醒他人，能有效控制火势。注意：电器火灾要先断电！',
              B: '错误！独自逃跑不提醒他人，可能导致其他人陷入危险，而且小火可能酿成大灾。',
              C: '错误！忽视火情会导致火势迅速扩大，造成重大损失和人员伤亡。',
              D: '错误！收拾东西耽误宝贵的逃生/灭火时间，财物重要但生命更重要！'
            }
          }
        },
        {
          type: 'single',
          question: '发生人身伤害事故时，首先应该做什么？',
          options: ['先报告组长，等指示', '立即停止作业，确保伤者安全，呼叫急救', '先把自己手头工作做完', '假装没看见'],
          answer: 'B',
          explanation: '人身安全第一！发生事故要立即停止作业，确保伤者环境安全，同时呼叫帮助',
          difficulty: 1,
          interactive_data: null
        },
        
        // ========== 作业纪律题 ==========
        {
          type: 'judge',
          question: '为了提高效率，可以把自己的操作方法教给新员工，不用按SOP来。',
          options: ['正确', '错误'],
          answer: 'B',
          explanation: '错误！SOP是经过验证的标准作业方法，必须严格按SOP作业，私自更改操作方法可能产生不良或安全问题',
          difficulty: 1,
          interactive_data: null
        },
        {
          type: 'multiple',
          question: '以下哪些行为在作业时是禁止的？',
          options: ['玩手机、接打电话', '追逐打闹、串岗聊天', '打瞌睡、精神不集中', '按SOP标准作业'],
          answer: 'A,B,C',
          explanation: '作业时要专注，禁止玩手机、打闹、打瞌睡，按SOP作业是正确的',
          difficulty: 1,
          interactive_data: null
        },
        
        // ========== 填空题 - 常识强化 ==========
        {
          type: 'fill',
          question: '产品轻拿轻放，不可____，不良品必须放入____颜色的不良品盒中。',
          options: [],
          answer: '掉地,红',
          explanation: '产品掉地可能造成内部损伤，不良品用红色盒子标识是车间通用标准',
          difficulty: 1,
          interactive_data: {
            blanks: [
              { answer: '掉地', hint: '产品不能怎么放？' },
              { answer: '红', hint: '不良品用什么颜色盒子？' }
            ]
          }
        },
        {
          type: 'fill',
          question: 'SOP的三个字母分别代表：S是Standard（标准）、O是____、P是Procedure（流程）。',
          options: [],
          answer: 'Operation',
          explanation: 'SOP = Standard Operating Procedure 标准作业程序',
          difficulty: 2,
          interactive_data: {
            blanks: [
              { answer: 'Operation', hint: '作业/操作的英文单词' }
            ]
          }
        }
      );

      const title = docNo ? `${docNo} 作业指导书` : path.basename(filePath, '.xlsx');
      return {
        title: docTitle || title,
        description: docNo ? `文件编号: ${docNo}` : '作业指导书',
        documentNo: docNo || '',
        version: version || 'A/0',
        pdfUrl: pdfUrl,
        stations,
        generalQuestions
      };
    } catch (err) {
      console.error('解析SOP失败:', err);
      return null;
    }
  }

  function generateQuestionsFromContent(content, stationName) {
    const questions = [];
    
    // 安全佩戴相关 - 多种题型
    if (content.includes('手指套') || content.includes('佩戴')) {
      questions.push({
        type: 'multiple',
        question: `${stationName}工位作业时，以下哪些防护措施是必须的？`,
        options: ['佩戴手指套', '佩戴防静电手环', '穿拖鞋', '戴安全帽'],
        answer: 'A,B',
        explanation: '电池作业工位必须佩戴手指套和防静电手环，防止电芯损坏和静电损伤',
        difficulty: 1,
        interactive_data: null
      });
      questions.push({
        type: 'judge',
        question: `${stationName}工位可以裸手直接接触电芯表面吗？`,
        options: ['正确', '错误'],
        answer: 'B',
        explanation: '全程作业中需佩戴手指套，不可与电芯表面直接接触，防止污染和损坏',
        difficulty: 1,
        interactive_data: null
      });
    }

    // 轻拿轻放 - 情景题
    if (content.includes('轻拿轻放') || content.includes('不可掉地')) {
      questions.push({
        type: 'scenario',
        question: '如果你在搬运电芯时不小心手滑，电芯即将掉落，你应该怎么做？',
        options: ['立即用手去接，即使会受伤', '大声呼喊提醒周围同事注意', '让它自然掉落，事后上报', '尝试用脚接住'],
        answer: 'B',
        explanation: '电芯掉落可能引发安全事故，应第一时间提醒周围人员避让，并按规定流程上报处理',
        difficulty: 2,
        interactive_data: {
          scenario: `你正在${stationName}工位作业，手中拿着一块刚完成焊接的电芯。突然你的手指打滑，电芯从手中滑落！\n\n此时周围有其他同事正在作业，地面是坚硬的水泥地面。`,
          consequences: {
            A: '错误！用手去接可能导致电芯砸伤手部，甚至引发短路起火，非常危险！',
            B: '正确！大声呼喊提醒同事避让是最安全的做法，避免伤及他人。',
            C: '不够好！虽然避免了人身伤害，但没有及时提醒同事，仍可能造成危险。',
            D: '错误！用脚接非常危险，可能导致电芯破损漏液，甚至引发安全事故。'
          }
        }
      });
      questions.push({
        type: 'judge',
        question: `${stationName}工位产品可以堆叠放置，节省空间。`,
        options: ['正确', '错误'],
        answer: 'B',
        explanation: '产品需轻拿轻放，单层摆放，堆叠可能导致压伤、跌落损坏',
        difficulty: 1,
        interactive_data: null
      });
    }

    // 自检相关 - 填空题+排序题
    if (content.includes('自检')) {
      questions.push({
        type: 'single',
        question: `${stationName}工位完成作业后，正确的操作顺序是？`,
        options: ['直接流到下一站→继续下一个产品', '自检→不良品放红盒→良品流入下工站', '交给组长检查→自己休息', '不用检查，直接流入下一站'],
        answer: 'B',
        explanation: '产品作业完成后员工必须100%自检，不良品放入红色不良品盒，良品才能流入下工站',
        difficulty: 1,
        interactive_data: null
      });
      questions.push({
        type: 'sort',
        question: `${stationName}工位作业完成后的正确流程顺序是？`,
        options: ['检查外观是否有划痕/损伤', '确认焊接/装配位置正确', '良品流入下工站', '不良品放入红色不良品盒'],
        answer: '0,1,3,2',
        explanation: '正确顺序：先检查外观→再确认工艺位置→不良品放红盒→良品流入下一站',
        difficulty: 2,
        interactive_data: null
      });
    }

    // 焊接参数相关 - 填空题
    if (content.includes('焊接') && (content.includes('时间') || content.includes('能量') || content.includes('参数'))) {
      questions.push({
        type: 'fill',
        question: `${stationName}工位焊接作业时，必须严格按照____设定的参数进行操作，严禁私自更改____。`,
        options: [],
        answer: '工艺文件,设备参数',
        explanation: '焊接参数由工艺文件规定，私自更改可能导致虚焊、过焊等质量问题',
        difficulty: 2,
        interactive_data: {
          blanks: [
            { answer: '工艺文件', hint: '谁设定的参数？' },
            { answer: '设备参数', hint: '不能改什么？' }
          ]
        }
      });
    }

    // 5S和整理 - 配对题
    if (content.includes('整理') || content.includes('5S') || content.includes('清洁')) {
      questions.push({
        type: 'match',
        question: '请将以下5S项目与其正确含义配对：',
        options: [],
        answer: '0-2,1-3,2-0,3-1',
        explanation: '5S：整理(Seiri)区分要与不要；整顿(Seiton)定量定位；清扫(Seiso)清洁打扫；清洁(Seiketsu)保持成果',
        difficulty: 2,
        interactive_data: {
          leftItems: ['整理', '整顿', '清扫', '清洁'],
          rightItems: ['保持前3S成果，制度化', '区分要与不要的物品', '清除垃圾污垢', '定量定位摆放，取用方便']
        }
      });
    }

    // 异常处理 - 情景题
    if (content.includes('异常') || content.includes('停机') || content.includes('故障')) {
      questions.push({
        type: 'scenario',
        question: '作业中发现设备有异常声音，你应该怎么做？',
        options: ['继续作业，等下班再说', '立即按下急停按钮并上报组长', '自己拆开检查', '忽略，继续操作'],
        answer: 'B',
        explanation: '发现设备异常必须立即停机并上报，防止设备损坏扩大或引发安全事故',
        difficulty: 2,
        interactive_data: {
          scenario: `在${stationName}工位作业时，你突然听到设备发出"咔哒咔哒"的异常声响，和平时正常运转的声音不一样。此时生产任务比较紧，组长正在另一个工位处理问题。`,
          consequences: {
            A: '错误！设备"带病作业"可能导致严重损坏，甚至引发安全事故，造成更大损失。',
            B: '正确！立即停机是第一原则，然后上报给专业人员处理，防止事故扩大。',
            C: '错误！非专业人员拆机可能造成更大损坏，还可能引发触电等人身伤害。',
            D: '错误！忽略异常可能导致设备故障加剧，产生不良品甚至安全事故。'
          }
        }
      });
    }

    // 常见通用安全题
    if (questions.length < 3 && Math.random() > 0.3) {
      questions.push({
        type: 'multiple',
        question: '进入生产车间，以下哪些行为是禁止的？',
        options: ['追逐打闹', '吸烟', '佩戴工牌', '穿防静电服'],
        answer: 'A,B',
        explanation: '车间内严禁追逐打闹和吸烟，这是基本的安全规定',
        difficulty: 1,
        interactive_data: null
      });
    }

    return questions;
  }

  app.post('/api/seed', (req, res) => {
    try {
      const sopResult = execute(
        "INSERT INTO sops (title, description) VALUES ('设备开机安全流程', '工厂设备标准开机操作步骤培训')",
        []
      );
      const sopId = sopResult.lastID;
      
      execute('INSERT INTO exam_settings (sop_id, question_count, pass_score) VALUES (?, 5, 60)', [sopId]);
      
      const steps = [
        { title: '穿戴安全防护装备', desc: '进入操作区域前，必须穿戴安全帽、防护眼镜和防滑手套。', img: '', hotspot: 0 },
        { title: '检查设备电源状态', desc: '确认设备电源指示灯为绿色，表示待机状态正常。', img: '', hotspot: 1 },
        { title: '按下启动按钮', desc: '找到绿色启动按钮，长按3秒启动设备。', img: '', hotspot: 1 },
        { title: '确认运行参数', desc: '检查仪表盘各项参数是否在正常范围内。', img: '', hotspot: 0 }
      ];
      
      steps.forEach((s, i) => {
        execute(
          'INSERT INTO steps (sop_id, order_index, title, description, image_url, has_hotspot) VALUES (?, ?, ?, ?, ?, ?)',
          [sopId, i, s.title, s.desc, s.img, s.hotspot]
        );
      });

      const stepRows = queryAll('SELECT id FROM steps WHERE sop_id = ? AND has_hotspot = 1 ORDER BY id', [sopId]);
      
      if (stepRows.length > 0) {
        execute(
          'INSERT INTO hotspots (step_id, x, y, radius, hint) VALUES (?, 60, 40, 35, "电源指示灯通常在控制面板左上角")',
          [stepRows[0].id]
        );
        if (stepRows[1]) {
          execute(
            'INSERT INTO hotspots (step_id, x, y, radius, hint) VALUES (?, 50, 70, 40, "绿色启动按钮在主控面板中央")',
            [stepRows[1].id]
          );
        }
      }

      const demoQuestions = [
        { type: 'single', question: '进入操作区域前必须穿戴什么？', options: ['安全帽', '防护眼镜', '防滑手套', '以上都是'], answer: 'D', explanation: '进入操作区域前，必须穿戴安全帽、防护眼镜和防滑手套', difficulty: 1, interactive_data: null },
        { type: 'single', question: '启动按钮是什么颜色？', options: ['红色', '黄色', '绿色', '蓝色'], answer: 'C', explanation: '绿色启动按钮，长按3秒启动设备', difficulty: 1, interactive_data: null },
        { type: 'judge', question: '设备运行中可以打开防护罩。', options: ['正确', '错误'], answer: 'B', explanation: '设备运行时严禁打开防护罩，以免发生危险', difficulty: 1, interactive_data: null },
        { type: 'single', question: '按下启动按钮需要长按几秒？', options: ['1秒', '2秒', '3秒', '5秒'], answer: 'C', explanation: '找到绿色启动按钮，长按3秒启动设备', difficulty: 1, interactive_data: null },
        { type: 'judge', question: '电源指示灯为绿色表示待机状态正常。', options: ['正确', '错误'], answer: 'A', explanation: '确认设备电源指示灯为绿色，表示待机状态正常', difficulty: 1, interactive_data: null }
      ];

      demoQuestions.forEach(q => {
        execute(
          'INSERT INTO questions (sop_id, type, question, options, answer, explanation, difficulty, interactive_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [sopId, q.type, q.question, JSON.stringify(q.options), q.answer, q.explanation, q.difficulty, q.interactive_data ? JSON.stringify(q.interactive_data) : null]
        );
      });
      
      res.json({ message: '演示数据已创建', sopId });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ── 前端静态文件服务（单服务部署模式）──
  const clientDist = path.join(__dirname, '..', 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    // pdf.worker.min.mjs 位于 dist 根目录，已由上方 express.static 覆盖
    // SPA 回退：所有非 /api、非 /sop-docs、非 /uploads 的请求返回 index.html
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/sop-docs/') || req.path.startsWith('/uploads/')) {
        return res.status(404).json({ error: 'Not found' });
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
    console.log('[info] 前端静态文件已启用，来源: client/dist');
  } else {
    console.warn('[warn] client/dist 不存在，跳过前端静态文件服务（仅 API 模式）');
  }

  app.listen(PORT, () => {
    console.log(`SOP Training Server running on http://localhost:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('启动服务器失败:', err);
});
