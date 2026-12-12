// A filename, never a path or URL. Preserve the exact Unicode spelling supplied
// by INES and encode it only when crossing a URL boundary.
export function isInesClip(file){
  return typeof file==='string'&&file.length>4&&file.length<160&&file===file.trim()&&!file.startsWith('.')&&!file.includes('..')&&/^[\p{L}\p{N}\p{M} _().'´’–-]+\.mp4$/u.test(file);
}
export function inesClipURL(file){
  if(!isInesClip(file))throw Error('Arquivo de sinal inválido.');
  return 'https://dicionario.ines.gov.br/public/media/palavras/videos/'+encodeURIComponent(file);
}
