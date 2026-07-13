const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');

const xlsxPath = '../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx';
const outputDir = path.join(__dirname, 'public', 'sop-docs', 'images');

if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

async function extractImages() {
  const buffer = fs.readFileSync(xlsxPath);
  const zip = await JSZip.loadAsync(buffer);
  
  const images = [];
  for (const [filePath, file] of Object.entries(zip.files)) {
    if (filePath.startsWith('xl/media/')) {
      const fileName = path.basename(filePath);
      const ext = path.extname(fileName).toLowerCase();
      if (['.png', '.jpg', '.jpeg', '.bmp'].includes(ext)) {
        const data = await file.async('nodebuffer');
        const outputPath = path.join(outputDir, fileName);
        fs.writeFileSync(outputPath, data);
        images.push(fileName);
        console.log(`提取: ${fileName} (${(data.length / 1024).toFixed(1)} KB)`);
      }
    }
  }
  
  console.log(`\n共提取 ${images.length} 张图片`);
  return images;
}

async function main() {
  console.log('=== 正在提取xlsx中的图片 ===');
  const images = await extractImages();
  
  console.log('\n=== 图片列表 ===');
  images.forEach((img, i) => console.log(`${i + 1}. ${img}`));
}

main().catch(err => {
  console.error('提取图片失败:', err);
  process.exit(1);
});
