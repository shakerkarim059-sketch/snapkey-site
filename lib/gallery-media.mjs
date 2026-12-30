// Album authorization must be checked before invoking this helper.
// Sign only the already-authorized photo paths. No public storage URLs.
const BATCH_SIZE = 100;
export const GALLERY_PAGE_SIZE = 24;
export async function signGalleryMedia(bucket, photos, ttlSeconds = 3600) {
  const paths = [...new Set(photos.map(p => p.file_path).filter(Boolean))];
  const byPath = new Map();
  for (let i = 0; i < paths.length; i += BATCH_SIZE) {
    const {data,error} = await bucket.createSignedUrls(paths.slice(i,i+BATCH_SIZE),ttlSeconds);
    if (error) throw new Error("Unable to sign album media");
    for (const row of data || []) {
      if (!row.error && row.signedUrl) byPath.set(row.path,row.signedUrl);
    }
  }
  return photos.map(({file_path,...photo}) => ({
    ...photo,signed_url:byPath.get(file_path) || null
  }));
}
