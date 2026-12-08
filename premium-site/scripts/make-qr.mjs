import QRCode from 'qrcode';
import fs from 'node:fs/promises';
import { settings } from '../server/api.mjs';
const records = [
 { file:'qr-menu', title:'Order your favourites', caption:'Full menu & WhatsApp ordering', url:'https://vazhiyidamthattukada.com/#menu' },
 { file:'qr-directions', title:'Find Vazhiyidam', caption:'Chathanpara, near KTCT Hospital', url:'https://maps.app.goo.gl/gd535LVsqp1yBQqEA' },
 { file:'qr-whatsapp', title:'A quick conversation', caption:'Chat with the restaurant', url:'https://wa.me/919447341699' }
];
function finderArea(x,y,size) { return (x<7&&y<7)||(x>=size-7&&y<7)||(x<7&&y>=size-7); }
for (const record of records) {
 const qr = QRCode.create(record.url,{errorCorrectionLevel:'H'});
 const size=qr.modules.size, margin=4, whole=size+margin*2;
 let modules='';
 for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
  if(qr.modules.get(y,x)&&!finderArea(x,y,size)) modules+=`<rect x="${x+margin}" y="${y+margin}" width="1" height="1" rx=".16"/>`;
 }
 const eyes=[[0,0],[size-7,0],[0,size-7]].map(([x,y])=>`<rect x="${x+margin}" y="${y+margin}" width="7" height="7" rx=".65" fill="#1d2c22"/><rect x="${x+margin+1}" y="${y+margin+1}" width="5" height="5" rx=".4" fill="#fffdf6"/><rect x="${x+margin+2}" y="${y+margin+2}" width="3" height="3" rx=".35" fill="#1d2c22"/>`).join('');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${whole} ${whole}" width="410" height="410"><title>${record.title}</title><rect width="${whole}" height="${whole}" fill="#fffdf6"/><g fill="#1d2c22">${modules}</g>${eyes}</svg>`;
 await fs.writeFile(new URL('../public/assets/'+record.file+'.svg',import.meta.url),svg);
 await fs.writeFile(new URL('../public/assets/'+record.file+'.png',import.meta.url),await QRCode.toBuffer(record.url,{width:820,margin:4,errorCorrectionLevel:'H',color:{dark:'#1d2c22',light:'#fffdf6'}}));
 record.matrix=qr.modules;
}

const upiUrl=new URL('upi://pay');
upiUrl.searchParams.set('pa',settings.upiId);
upiUrl.searchParams.set('pn','Vazhiyidam');
upiUrl.searchParams.set('cu','INR');
await fs.writeFile(new URL('../public/assets/upi-pay.svg',import.meta.url),await QRCode.toString(upiUrl.toString(),{type:'svg',errorCorrectionLevel:'H',margin:4,color:{dark:'#1d2c22',light:'#fffdf6'}}));

// A vector PDF keeps every QR module sharp when the counter cards are printed.
let content='';
const paint=(color)=>color.map(value=>(value/255).toFixed(3)).join(' ')+' rg\n';
const rect=(x,y,w,h,color)=>{ content+=paint(color)+`${x} ${y} ${w} ${h} re f\n`; };
const text=(x,y,size,value,color=[247,243,233],bold=false)=>{
 const safe=value.replace(/[\\()]/g,'\\$&');
 content+=paint(color)+`BT /${bold?'F2':'F1'} ${size} Tf ${x} ${y} Td (${safe}) Tj ET\n`;
};
rect(0,0,842,595,[247,243,233]);
for(let i=0;i<records.length;i++) {
 const record=records[i], x=29+i*269;
 rect(x,45,246,505,[23,23,19]);
 text(x+20,510,18,'VAZHIYIDAM',[217,182,111],true);
 text(x+20,490,8,'THATTUKADA & RESTAURANT');
 const size=record.matrix.size, cell=206/(size+8), left=x+20, bottom=240;
 rect(left,bottom,206,206,[255,253,246]);
 for(let row=0;row<size;row++) for(let col=0;col<size;col++) if(record.matrix.get(row,col)) rect(left+(col+4)*cell,bottom+206-(row+5)*cell,cell,cell,[29,44,34]);
 text(x+20,208,13,record.title,[217,182,111],true);
 text(x+20,188,9,record.caption);
 text(x+20,154,9,'Scan with your phone camera');
 text(x+20,137,9,'or visit vazhiyidamthattukada.com');
 text(x+20,90,8,'CHATHANPARA - KARAVARAM - KERALA',[217,182,111]);
}
const objects=[
 '<< /Type /Catalog /Pages 2 0 R >>',
 '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
 '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
 '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
 `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`
];
let pdf='%PDF-1.4\n', offsets=[0];
for(let i=0;i<objects.length;i++) { offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`; }
const xref=Buffer.byteLength(pdf);
pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
for(const offset of offsets.slice(1)) pdf+=`${String(offset).padStart(10,'0')} 00000 n \n`;
pdf+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
await fs.writeFile(new URL('../public/assets/vazhiyidam-qr-print.pdf',import.meta.url),pdf);
console.log('Generated three modern QR codes, high-resolution PNGs and an A4 vector PDF.');
