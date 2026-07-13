const fs = require('fs');
const XLSX = require('xlsx');
const JSZip = require('jszip');

async function main() {
  const buffer = fs.readFileSync('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  const zip = await JSZip.loadAsync(buffer);
  const workbook = XLSX.readFile('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  
  // 先获取sheet和drawing的对应关系
  const sheetDrawingMap = {};
  for (let i = 1; i <= 50; i++) {
    const relsFile = 'xl/worksheets/_rels/sheet' + i + '.xml.rels';
    if (zip.files[relsFile]) {
      const content = await zip.files[relsFile].async('string');
      const regex = /Target="\.\.\/drawings\/(drawing\d+\.xml)"/g;
      let match;
      while ((match = regex.exec(content)) !== null) {
        sheetDrawingMap[i] = match[1];
      }
    }
  }
  
  console.log('=== Sheet与Drawing对应关系 ===');
  console.log(sheetDrawingMap);
  
  // 获取drawing和图片的对应关系（按drawing中的顺序）
  const drawingImageMap = {};
  for (let i = 1; i <= 50; i++) {
    const drawingFile = 'xl/drawings/drawing' + i + '.xml';
    const relsFile = 'xl/drawings/_rels/drawing' + i + '.xml.rels';
    
    if (zip.files[drawingFile] && zip.files[relsFile]) {
      // 获取图片引用顺序
      const drawingContent = await zip.files[drawingFile].async('string');
      const relsContent = await zip.files[relsFile].async('string');
      
      // 解析rId到图片文件的映射
      const rIdToFile = {};
      const ridRegex = /Id="(rId\d+)"[^>]*Target="\.\.\/media\/([^"]+)"/g;
      let ridMatch;
      while ((ridMatch = ridRegex.exec(relsContent)) !== null) {
        rIdToFile[ridMatch[1]] = ridMatch[2];
      }
      
      // 按drawing中出现的顺序获取图片
      const embedRegex = /r:embed="(rId\d+)"/g;
      const orderedImages = [];
      let embedMatch;
      while ((embedMatch = embedRegex.exec(drawingContent)) !== null) {
        const rId = embedMatch[1];
        if (rIdToFile[rId] && !orderedImages.includes(rIdToFile[rId])) {
          orderedImages.push(rIdToFile[rId]);
        }
      }
      
      drawingImageMap['drawing' + i + '.xml'] = orderedImages;
    }
  }
  
  console.log('\n=== 每个工站Sheet的图片顺序 ===');
  
  // 需要处理的工站sheet索引（从1开始）
  const stationSheetIndices = [6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 21];
  const stationNames = {
    6: '焊接上料(1)',
    7: '焊接下料(2)',
    8: '平面尺寸检查(888)',
    9: 'VOC测试(3)',
    10: 'VOC测试(3-1)',
    11: 'VOC测试(3-2)',
    15: '贴胶上料(4)',
    16: '贴胶下料(5)',
    17: '高度尺寸检查(999)',
    18: '成品外观检查(6)',
    19: '成品外观检查(6-2)',
    20: '扫描PACK二维码(7)',
    21: '包装(8)'
  };
  
  stationSheetIndices.forEach(sheetIdx => {
    const sheetName = workbook.SheetNames[sheetIdx - 1];
    const stationName = stationNames[sheetIdx] || sheetName;
    const drawing = sheetDrawingMap[sheetIdx];
    const images = drawing ? drawingImageMap[drawing] : [];
    
    // 获取文档内容
    const sheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    
    let content = '';
    data.forEach(row => {
      const rowStr = row.filter(c => c && String(c).trim().length > 0).join(' ');
      if (rowStr.includes('作业标准') || rowStr.includes('注意') || 
          rowStr.includes('如图') || rowStr.includes('设备参数')) {
        content += rowStr + '\n';
      }
    });
    
    const figRefs = (content.match(/如图(\d+)/g) || []);
    const uniqueFigRefs = [...new Set(figRefs)];
    
    console.log('\n========== ' + stationName + ' ==========');
    console.log('图片顺序（文档中从上到下）:', images.join(', '));
    console.log('文档中图片引用:', uniqueFigRefs.join(', '));
  });
}

main().catch(err => {
  console.error('错误:', err);
  process.exit(1);
});
