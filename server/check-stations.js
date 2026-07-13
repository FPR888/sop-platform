const fs = require('fs');
const XLSX = require('xlsx');

async function main() {
  const workbook = XLSX.readFile('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  
  console.log('=== Excel Sheet列表及顺序 ===');
  console.log('总Sheet数:', workbook.SheetNames.length);
  console.log();
  
  workbook.SheetNames.forEach((name, idx) => {
    console.log((idx + 1) + '. ' + name);
  });
  
  console.log('\n=== 各工站Sheet详细信息 ===');
  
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
  
  workbook.SheetNames.forEach((name) => {
    if (name === 'Sheet1') return;
    
    const sheet = workbook.Sheets[name];
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    
    let docNo = '';
    let stationNo = '';
    let stationName = '';
    
    data.forEach((row) => {
      const rowStr = row.join(' ');
      
      if (rowStr.includes('文件编号') || rowStr.includes('WI-ENG')) {
        docNo = row.filter(c => String(c).includes('WI-')).map(c => String(c)).join(' ');
      }
      
      if (rowStr.includes('工序编号')) {
        const idx = row.findIndex(c => String(c).includes('工序编号'));
        if (idx >= 0 && row[idx + 1]) {
          stationNo = String(row[idx + 1]).trim();
        }
      }
      
      if (rowStr.includes('工站名称')) {
        const idx = row.findIndex(c => String(c).includes('工站名称'));
        if (idx >= 0 && row[idx + 1]) {
          stationName = String(row[idx + 1]).trim();
        }
      }
    });
    
    const mappedName = stationSheetMap[name] || name;
    
    console.log('\nSheet: ' + name);
    console.log('  文档编号:', docNo);
    console.log('  工序编号:', stationNo);
    console.log('  工站名称:', stationName);
    console.log('  映射名称:', mappedName);
  });
}

main().catch(err => {
  console.error('错误:', err);
  process.exit(1);
});
