const fs = require('fs');
const JSZip = require('jszip');
const XLSX = require('xlsx');

async function main() {
  const buffer = fs.readFileSync('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  const zip = await JSZip.loadAsync(buffer);
  
  const workbook = XLSX.readFile('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  
  console.log('=== Sheet与图片关联 ===');
  
  const sheetImageMap = {};
  
  for (let i = 0; i < workbook.SheetNames.length; i++) {
    const sheetName = workbook.SheetNames[i];
    const relsFile = 'xl/worksheets/_rels/sheet' + (i + 1) + '.xml.rels';
    
    if (zip.files[relsFile]) {
      const content = await zip.files[relsFile].async('string');
      const regex = /Target="xl\/media\/([^"]+)"/g;
      const matches = content.match(regex);
      
      if (matches) {
        const images = matches.map(m => m.replace('Target="xl/media/', '').replace('"', ''));
        sheetImageMap[sheetName] = images;
        console.log('Sheet "' + sheetName + '": ' + images.join(', '));
      }
    }
  }
  
  // 根据文档内容中的图片引用，匹配图片
  const stationSheetMap = {
    '1': '上料',
    '2': '正极贴胶',
    '3': '负极贴胶',
    '4': 'PACK自动线',
    '5': '贴胶下料',
    '6': '成品外观检查',
    '6 (2)': '成品外观检查(补充)',
    '7': '扫描PACK二维码',
    '8': '包装',
    '999': '高度尺寸检查'
  };
  
  console.log('\n=== 工站图片匹配结果 ===');
  workbook.SheetNames.forEach(name => {
    if (name === 'Sheet1') return;
    
    const sheet = workbook.Sheets[name];
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    const stationName = stationSheetMap[name] || name;
    
    let content = '';
    data.forEach((row) => {
      const rowStr = row.join(' ');
      if (rowStr.includes('作业标准') || rowStr.includes('注意') || 
          rowStr.includes('设备参数') || rowStr.includes('SPC-') ||
          rowStr.includes('如图') || rowStr.includes('图号')) {
        const meaningful = row.filter(c => c && String(c).trim().length > 0);
        if (meaningful.length > 0) {
          content += meaningful.join(' ') + '\n';
        }
      }
    });
    
    const imageRefs = content.match(/如图(\d+)/g) || [];
    const sheetImages = sheetImageMap[name] || [];
    
    console.log('工站: ' + stationName);
    console.log('  文档引用图片: ' + (imageRefs.length > 0 ? imageRefs.join(', ') : '无'));
    console.log('  Sheet实际图片: ' + (sheetImages.length > 0 ? sheetImages.join(', ') : '无'));
    console.log();
  });
}

main().catch(err => {
  console.error('错误:', err);
  process.exit(1);
});
