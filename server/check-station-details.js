const fs = require('fs');
const XLSX = require('xlsx');

async function main() {
  const workbook = XLSX.readFile('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  
  const stationSheets = ['1', '2', '3', '4', '5', '6', '6 (2)', '7', '8', '999'];
  
  console.log('=== 各工站Sheet详细内容 ===\n');
  
  stationSheets.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;
    
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    
    console.log('========== Sheet "' + sheetName + '" ==========');
    
    // 打印前20行数据
    data.slice(0, 25).forEach((row, idx) => {
      const rowStr = row.filter(c => c && String(c).trim().length > 0).join(' | ');
      if (rowStr.length > 0) {
        console.log('第' + (idx + 1) + '行: ' + rowStr);
      }
    });
    
    console.log();
  });
}

main().catch(err => {
  console.error('错误:', err);
  process.exit(1);
});
