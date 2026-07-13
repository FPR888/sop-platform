const JSZip = require('jszip');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

async function main() {
  const data = fs.readFileSync(path.join(__dirname, '..', 'WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx'));
  const zip = await JSZip.loadAsync(data);
  const wb = XLSX.read(data, {type:'buffer'});
  for (let i = 0; i < wb.SheetNames.length; i++) {
    const relPath = 'xl/worksheets/_rels/sheet'+(i+1)+'.xml.rels';
    const rf = zip.file(relPath);
    if (!rf) { console.log('sheet'+i+' ('+wb.SheetNames[i]+'): no rels'); continue; }
    const rc = await rf.async('string');
    const dm = rc.match(/Type="[^"]*\/drawing"[^>]*Target="\.\.\/drawings\/(drawing\d+)\.xml"/);
    console.log('sheet'+i+' ('+wb.SheetNames[i]+'): '+(dm?dm[1]:'no drawing'));
  }
}
main().catch(console.error);
