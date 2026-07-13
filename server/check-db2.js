const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

async function main() {
  const SQL = await initSqlJs();
  const dbPath = path.join(__dirname, 'database.sqlite');
  const fileBuffer = fs.readFileSync(dbPath);
  const db = new SQL.Database(fileBuffer);

  const steps = db.exec('SELECT id, title, station_no, image_url, images FROM steps ORDER BY order_index');
  if (steps[0]) {
    console.log('=== 导入的步骤数据 ===');
    steps[0].values.forEach(row => {
      const images = row[4] ? JSON.parse(row[4]) : [];
      console.log('步骤 ' + row[0] + ': ' + row[1] + ' (工站' + row[2] + ')');
      console.log('  主图: ' + row[3]);
      console.log('  多图: ' + (images.length > 0 ? images.join(', ') : '无'));
      console.log();
    });
  }
}

main().catch(err => {
  console.error('Error:', err);
});
