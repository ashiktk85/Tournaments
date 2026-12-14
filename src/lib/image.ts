// Shrink an uploaded image and return it as a data-URL string.
// Strings (not Blobs) are stored in IndexedDB: iOS Safari can lose Blobs that are read back and re-saved.
// Logos stay PNG (transparency); photos use JPEG.
export async function shrinkImage(file: File, max = 256, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<string> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale)
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')!
  if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h) }
  ctx.drawImage(bmp, 0, 0, w, h)
  return c.toDataURL(type, 0.85)
}
