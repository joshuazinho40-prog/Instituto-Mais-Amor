// Reduz e converte fotos no navegador antes do envio: menos peso no site e sem dados de localização (EXIF).
// WebP quando o navegador sabe gerar; senão JPG (fotos) ou o arquivo original (imagens com transparência).
export const ORIGINAL_LIMIT=25*1024*1024,UPLOAD_LIMIT=5*1024*1024;
const accepted=['image/jpeg','image/png','image/webp'];
export function fitSize(width,height,maxSide){const scale=Math.min(1,maxSide/Math.max(width,height));return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};}
function encode(canvas,type,quality){return new Promise(resolve=>canvas.toBlob(blob=>resolve(blob),type,quality));}
export async function optimizeImage(file,{maxSide=1600,quality=0.82,keepAlpha=false}={}){
 if(!accepted.includes(file.type))throw Error('Escolha uma imagem JPG, PNG ou WebP.');
 if(file.size>ORIGINAL_LIMIT)throw Error('A imagem passa de 25 MB. Escolha outra foto.');
 let bitmap;try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{throw Error('Não foi possível abrir esta imagem. Tente outra foto.');}
 const size=fitSize(bitmap.width,bitmap.height,maxSide),canvas=document.createElement('canvas');
 canvas.width=size.width;canvas.height=size.height;
 const context=canvas.getContext('2d');
 if(!keepAlpha){context.fillStyle='#fff';context.fillRect(0,0,size.width,size.height);}
 context.imageSmoothingQuality='high';context.drawImage(bitmap,0,0,size.width,size.height);bitmap.close?.();
 let blob=await encode(canvas,'image/webp',quality);
 if(!blob||blob.type!=='image/webp')blob=keepAlpha?null:await encode(canvas,'image/jpeg',0.85);
 // Sem ganho ou sem codificador: envia o original, se ele couber no limite.
 if(!blob||(blob.size>=file.size&&size.width===bitmap.width))blob=file.size<=UPLOAD_LIMIT?file:blob;
 if(!blob||blob.size>UPLOAD_LIMIT)throw Error('A imagem continua grande demais depois de reduzida. Escolha outra foto.');
 const ext={'image/webp':'webp','image/jpeg':'jpg','image/png':'png'}[blob.type]||'img';
 return new File([blob],(file.name||'imagem').replace(/\.[^.]+$/,'')+'.'+ext,{type:blob.type});
}
export function sizeLabel(bytes){return bytes>=1024*1024?(bytes/1024/1024).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(bytes/1024))+' KB';}
