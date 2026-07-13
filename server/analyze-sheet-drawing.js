const fs = require('fs');
const JSZip = require('jszip');

async function main() {
  const buffer = fs.readFileSync('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  const zip = await JSZip.loadAsync(buffer);
  
  console.log('=== Sheet与Drawing关联 ===');
  for (let i = 1; i <= 21; i++) {
    const relsFile = 'xl/worksheets/_rels/sheet' + i + '.xml.rels';
    if (zip.files[relsFile]) {
      const content = await zip.files[relsFile].async('string');
      const regex = /Target="\.\.\/drawings\/([^"]+)"/g;
      const matches = content.match(regex);
      if (matches) {
        const drawings = matches.map(m => m.replace('Target="../drawings/', '').replace('"', ''));
        console.log('sheet' + i + ': ' + drawings.join(', '));
      }
    }
  }
}

main().catch(err => {
  console.error('错误:', err);
  process.exit(1);
});
