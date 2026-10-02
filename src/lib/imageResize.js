// Listing photos come from three different hosts — user uploads go to
// Cloudinary, but demo/seed data points straight at Unsplash and Wikimedia
// Commons originals (often several MB, far larger than the 150-400px
// thumbnails they're shown at). Each host has its own URL-based resizing
// scheme; this picks the right one so every listing image gets served
// pre-sized instead of downloaded at full resolution. Unknown hosts pass
// through untouched (e.g. the placehold.co fallback image).
const WIKIMEDIA_COMMONS_FILE = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/(?!thumb\/)([0-9a-f])\/([0-9a-f]{2})\/([^/]+)$/i;

// Wikimedia's thumbnail endpoint 400s on any width that isn't one of its
// own standard sizes (confirmed against production: 150/180/220/300/400/
// 600/800 all reject, only these pass) — see
// https://www.mediawiki.org/wiki/Common_thumbnail_sizes. Snap up to the
// nearest one instead of passing the requested width through verbatim.
const WIKIMEDIA_STANDARD_WIDTHS = [20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920, 3840];

function nearestWikimediaWidth(width) {
  return WIKIMEDIA_STANDARD_WIDTHS.find((standard) => standard >= width) || WIKIMEDIA_STANDARD_WIDTHS[WIKIMEDIA_STANDARD_WIDTHS.length - 1];
}

export function resizeImage(url, width) {
  if (!url || typeof url !== "string") {
    return url;
  }

  if (url.includes("res.cloudinary.com") && url.includes("/upload/")) {
    return url.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${width}/`);
  }

  if (url.includes("images.unsplash.com")) {
    try {
      const resized = new URL(url);
      resized.searchParams.set("w", String(width));
      resized.searchParams.set("q", "75");
      resized.searchParams.set("auto", "format");
      resized.searchParams.set("fit", "max");
      return resized.toString();
    } catch {
      return url;
    }
  }

  const wikimediaMatch = url.match(WIKIMEDIA_COMMONS_FILE);
  if (wikimediaMatch) {
    const [, base, dir1, dir2, filename] = wikimediaMatch;
    const standardWidth = nearestWikimediaWidth(width);
    return `${base}/thumb/${dir1}/${dir2}/${filename}/${standardWidth}px-${filename}`;
  }

  return url;
}
