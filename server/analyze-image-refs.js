const fs = require('fs');
const XLSX = require('xlsx');

async function main() {
  const workbook = XLSX.readFile('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  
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
  
  console.log('=== 各工站文档图片引用详情 ===\n');
  
  workbook.SheetNames.forEach(name => {
    if (name === 'Sheet1' || !stationSheetMap[name]) return;
    
    const sheet = workbook.Sheets[name];
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    const stationName = stationSheetMap[name];
    
    console.log('========== ' + stationName + ' ==========');
    
    data.forEach((row, rowIdx) => {
      const rowStr = row.join(' ');
      if (rowStr.includes('如图')) {
        console.log('\n第' + (rowIdx + 1) + '行:');
        row.forEach((cell, colIdx) => {
          if (cell && String(cell).includes('如图')) {
            console.log('  列' + (colIdx + 1) + ': ' + String(cell));
          }
        });
      }
    });
    
    console.log('\n');
  });
}

main().catch(err => {
  console.error('错误:', err);
  process.exit(1);
});
