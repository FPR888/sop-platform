const fs = require('fs');
const JSZip = require('jszip');

async function main() {
  const buffer = fs.readFileSync('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  const zip = await JSZip.loadAsync(buffer);
  
  console.log('=== Drawing与图片关联 ===');
  for (let i = 1; i <= 21; i++) {
    const relsFile = 'xl/drawings/_rels/drawing' + i + '.xml.rels';
    if (zip.files[relsFile]) {
      const content = await zip.files[relsFile].async('string');
      const regex = /Target="\.\.\/media\/([^"]+)"/g;
      const matches = content.match(regex);
      if (matches) {
        const images = matches.map(m => m.replace('Target="../media/', '').replace('"', ''));
        console.log('drawing' + i + ': ' + images.join(', '));
      }
    }
  }
}

main().catch(err => {
  console.error('错误:', err);
  process.exit(1);
});
