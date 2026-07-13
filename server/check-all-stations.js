const fs = require('fs');
const XLSX = require('xlsx');

async function main() {
  const workbook = XLSX.readFile('../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx');
  
  const allStationSheets = ['1', '2', '888', '3', '3-1', '3-2', '4', '5', '999', '6', '6 (2)', '7', '8'];
  
  console.log('=== 所有工站Sheet的真实信息 ===\n');
  
  allStationSheets.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;
    
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    
    let stationNo = '';
    let stationName = '';
    let pageNo = '';
    
    data.forEach((row) => {
      const rowStr = row.join(' ');
      
      if (rowStr.includes('工站序号') && rowStr.includes('OP')) {
        const opMatch = rowStr.match(/OP\d+/);
        if (opMatch) stationNo = opMatch[0];
      }
      
      if (rowStr.includes('工站名称')) {
        const nameIdx = row.findIndex(c => String(c).includes('工站名称'));
        if (nameIdx >= 0 && row[nameIdx + 1]) {
          stationName = String(row[nameIdx + 1]).trim();
        }
      }
      
      if (rowStr.includes('页码')) {
        const pageMatch = rowStr.match(/页码\s*[：:]\s*(\d+\/\d+)/);
        if (pageMatch) pageNo = pageMatch[1];
      }
    });
    
    console.log('Sheet "' + sheetName + '":');
    console.log('  工站序号: ' + stationNo);
    console.log('  工站名称: ' + stationName);
    console.log('  页码: ' + pageNo);
    console.log();
  });
}

main().catch(err => {
  console.error('错误:', err);
  process.exit(1);
});
