const fs = require('fs');
const JSZip = require('jszip');

async function main() {
  const buffer = fs.readFileSync('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  const zip = await JSZip.loadAsync(buffer);
  
  const stationDrawingMap = {
    '上料': 'drawing6.xml',
    '正极贴胶': 'drawing7.xml',
    '负极贴胶': 'drawing8.xml',
    'PACK自动线': 'drawing9.xml',
    '贴胶下料': 'drawing10.xml',
    '高度尺寸检查': 'drawing11.xml',
    '成品外观检查': 'drawing12.xml',
    '成品外观检查(补充)': 'drawing13.xml',
    '扫描PACK二维码': 'drawing14.xml',
    '包装': 'drawing15.xml'
  };
  
  console.log('=== 各工站图片在文档中的位置顺序 ===\n');
  
  for (const [stationName, drawingFile] of Object.entries(stationDrawingMap)) {
    console.log('========== ' + stationName + ' ==========');
    
    if (zip.files['xl/drawings/' + drawingFile]) {
      const content = await zip.files['xl/drawings/' + drawingFile].async('string');
      
      const picMatches = content.match(/<xdr:pic[^>]*>/g) || [];
      console.log('图片数量:', picMatches.length);
      
      const imageRefs = [];
      const regex = /r:embed="([^"]+)"/g;
      let match;
      while ((match = regex.exec(content)) !== null) {
        imageRefs.push(match[1]);
      }
      
      const relsFile = 'xl/drawings/_rels/' + drawingFile.replace('.xml', '.xml.rels');
      if (zip.files[relsFile]) {
        const relsContent = await zip.files[relsFile].async('string');
        const images = [];
        
        imageRefs.forEach(refId => {
          const refMatch = relsContent.match(new RegExp('Id="' + refId + '"[^>]*Target="[^"]+/([^"]+)"'));
          if (refMatch) {
            images.push(refMatch[1]);
          }
        });
        
        console.log('图片顺序（从上到下）:', images.join(', '));
      }
    } else {
      console.log('无drawing文件');
    }
    
    console.log();
  }
}

main().catch(err => {
  console.error('错误:', err);
  process.exit(1);
});
