import type{Attachment}from'../types/models';
const INLINE_IMAGE_LIMIT=120*1024;
function blobToDataUrl(blob:Blob){return new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error('Não foi possível ler o arquivo.'));reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('Formato de arquivo inválido.'));reader.readAsDataURL(blob);});}
async function compressImage(file:File,maxBytes:number,maxDimension:number){
  if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw new Error('Use uma imagem PNG, JPEG ou WebP.');
  const bitmap=await createImageBitmap(file);let scale=Math.min(1,maxDimension/Math.max(bitmap.width,bitmap.height));
  for(let resize=0;resize<5;resize++){
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const context=canvas.getContext('2d');if(!context)throw new Error('Este navegador não consegue processar a imagem.');context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    for(const quality of[0.84,0.76,0.68,0.58,0.48]){const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',quality));if(blob&&blob.size<=maxBytes){bitmap.close();return blob;}}
    scale*=0.72;
  }
  bitmap.close();throw new Error('A imagem ainda é grande demais. Escolha uma versão menor.');
}
export async function prepareAvatar(file:File){const blob=await compressImage(file,90*1024,512);return blobToDataUrl(blob);}
export async function prepareServerIcon(file:File){const blob=await compressImage(file,120*1024,512);return blobToDataUrl(blob);}
export async function prepareAttachment(file:File):Promise<Attachment>{
  const allowed=new Set(['application/pdf','text/plain']);if(file.type.startsWith('image/')){const blob=await compressImage(file,INLINE_IMAGE_LIMIT,900);return{dataUrl:await blobToDataUrl(blob),name:file.name.slice(0,120),contentType:'image/webp',size:blob.size};}
  if(!allowed.has(file.type))throw new Error('Formato não suportado. Use imagem, PDF ou texto.');if(file.size>100*1024)throw new Error('Sem Storage, cada arquivo precisa ter até 100 KB.');return{dataUrl:await blobToDataUrl(file),name:file.name.slice(0,120),contentType:file.type,size:file.size};
}
