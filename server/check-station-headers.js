const fs = require('fs');
const XLSX = require('xlsx');

async function main() {
  const workbook = XLSX.readFile('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  
  const allStationSheets = ['1', '2', '888', '3', '3-1', '3-2', '4', '5', '999', '6', '6 (2)', '7', '8'];
  
  console.log('=== 所有工站Sheet第6-7行详细数据 ===\n');
  
  allStationSheets.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;
    
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    
    console.log('========== Sheet "' + sheetName + '" ==========');
    
    // 打印第6-8行（索引5-7）
    for (let i = 5; i < Math.min(8, data.length); i++) {
      const row = data[i];
      console.log('第' + (i + 1) + '行:');
      row.forEach((cell, idx) => {
        if (cell && String(cell).trim().length > 0) {
          console.log('  列' + (idx + 1) + ': ' + String(cell));
        }
      });
    }
    
    console.log();
  });
}

main().catch(err => {
  console.error('错误:', err);
  process.exit(1);
});
