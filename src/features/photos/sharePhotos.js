// Shares through the system, or copies the addresses. Returns the text to show, or null when the user cancelled.
export async function sharePhotos(photos) {
  const [first] = photos;
  const several = photos.length > 1;
  if (!first?.url) return "There is no image URL to share.";
  try {
    if (first.file) {
      const files = [first.file];
      const canShare = typeof navigator.share === "function"
        && (typeof navigator.canShare !== "function" || navigator.canShare({ files }));
      if (!canShare) return "Local previews cannot be shared without uploading them.";
      await navigator.share({ title: first.name, files });
      return "Image shared.";
    }
    const urls = photos.map(photo => new URL(photo.url, window.location.href).href);
    if (typeof navigator.share === "function") {
      // The system takes one address, so several go as text.
      await navigator.share(several ? { title: `${photos.length} Photos`, text: urls.join("\n") } : { title: first.name, url: urls[0] });
      return several ? "Images shared." : "Image shared.";
    }
    if (typeof navigator.clipboard?.writeText === "function") {
      await navigator.clipboard.writeText(urls.join("\n"));
      return several ? "Image URLs copied." : "Image URL copied.";
    }
    return "Sharing is unavailable in this browser.";
  } catch (error) {
    return error?.name === "AbortError" ? null : "Image could not be shared.";
  }
}
