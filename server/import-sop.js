const fs = require('fs');
const path = require('path');
const { createReadStream } = require('fs');
const { finished } = require('stream/promises');
const http = require('http');

async function main() {
  const boundary = '----WebKitFormBoundary' + Date.now().toString(36);
  const filePath = '../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx';
  
  const chunks = [];
  
  chunks.push(`--${boundary}\r\n`);
  chunks.push('Content-Disposition: form-data; name="name"\r\n\r\n');
  chunks.push('X2097 PACK 自动线作业指导书\r\n');
  
  chunks.push(`--${boundary}\r\n`);
  chunks.push('Content-Disposition: form-data; name="version"\r\n\r\n');
  chunks.push('20250312\r\n');
  
  chunks.push(`--${boundary}\r\n`);
  chunks.push('Content-Disposition: form-data; name="file"; filename="WI-ENG-0322 X2097 PACK 自动线作业指导书20250312.xlsx"\r\n');
  chunks.push('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n');
  
  const fileBuffer = fs.readFileSync(filePath);
  chunks.push(fileBuffer);
  
  chunks.push(`\r\n--${boundary}--\r\n`);
  
  const body = Buffer.concat(chunks.map(c => Buffer.isBuffer(c) ? c : Buffer.from(c)));
  
  const options = {
    hostname: 'localhost',
    port: 3102,
    path: '/api/import-sop',
    method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': body.length,
    },
  };
  
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve({ raw: data });
        }
      });
    });
    
    req.on('error', (e) => {
      reject(e);
    });
    
    req.write(body);
    req.end();
  });
}

main().then(result => {
  console.log('Import result:', result);
}).catch(err => {
  console.error('Import error:', err);
});
