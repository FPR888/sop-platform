const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

async function main() {
  const SQL = await initSqlJs();
  const dbPath = path.join(__dirname, 'database.sqlite');
  const fileBuffer = fs.readFileSync(dbPath);
  const db = new SQL.Database(fileBuffer);

  const steps = db.exec('SELECT id, title, station_no, image_url FROM steps ORDER BY order_index');
  if (steps[0]) {
    console.log('=== 导入的步骤数据 ===');
    steps[0].values.forEach(row => {
      console.log('步骤 ' + row[0] + ': ' + row[1] + ' (工站' + row[2] + ') - ' + row[3]);
    });
  }
  
  const sops = db.exec('SELECT id, name, version, file_path FROM sops');
  if (sops[0]) {
    console.log('\n=== SOP数据 ===');
    sops[0].values.forEach(row => {
      console.log('SOP ' + row[0] + ': ' + row[1] + ' (v' + row[2] + ') - ' + row[3]);
    });
  }
}

main().catch(err => {
  console.error('Error:', err);
});
