// Synthetic Drive library for the Photos checks: 60 drawn pictures in six shapes over three years, three albums. No request leaves this Mac.
const SHAPES = [[1600, 1200], [1200, 1600], [1600, 1600], [1920, 1080], [1600, 1067], [1067, 1600]];
// Year, month, first day, how many.
const MONTHS = [[2024, 7, 6, 6], [2024, 11, 2, 5], [2025, 3, 14, 7], [2025, 8, 21, 8], [2026, 2, 9, 6], [2026, 5, 17, 9], [2026, 9, 4, 8], [2026, 12, 19, 11]];
const ALBUMS = [["Sample Trip", 29], ["Sample Garden", 17], ["Sample Coast", 5]];
const two = number => String(number).padStart(2, "0");

const pictures = MONTHS.flatMap(([year, month, day, count]) => Array.from({ length: count }, (_, i) =>
  // Cameras write dates with colons.
  `${year}:${two(month)}:${two(day + Math.floor(i / 4))} ${two(9 + i)}:${two(i * 13 % 60)}:00`,
)).map((time, number) => ({
  id: `sample-${number}`, name: `sample-${two(number)}.jpg`, mimeType: "image/jpeg",
  createdTime: "2026-12-21T12:00:00.000Z", imageMediaMetadata: { time },
}));

const draw = number => {
  const [w, h] = SHAPES[number % SHAPES.length];
  const hue = number * 49 % 360;
  const hill = (top, light) => `<path d="M0 ${h}V${h * top}Q${w * .25} ${h * (top - .14)} ${w * .5} ${h * top}T${w} ${h * top}V${h}z" fill="hsl(${hue + 120} 40% ${light}%)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="hsl(${hue} 60% 72%)"/>`
    + `<circle cx="${w * .3}" cy="${h * .25}" r="${Math.min(w, h) * .12}" fill="hsl(${hue + 180} 90% 92%)"/>${hill(.58, 42)}${hill(.7, 32)}${hill(.82, 22)}</svg>`;
};

module.exports = async page => {
  const headers = { "Access-Control-Allow-Origin": "*" };
  const inAlbum = new Set(ALBUMS.flatMap(([, first]) => pictures.slice(first, first + 12)));
  await page.route("https://www.googleapis.com/drive/v3/files?*", route => {
    const query = new URL(route.request().url()).searchParams.get("q");
    const album = ALBUMS.find(([name]) => query.includes(`'${name}'`));
    const files = query.includes("favorites.json") ? []
      : album ? pictures.slice(album[1], album[1] + 12)
        : [...ALBUMS.map(([name]) => ({ id: name, name, mimeType: "application/vnd.google-apps.folder" })), ...pictures.filter(picture => !inAlbum.has(picture))];
    return route.fulfill({ headers, json: { files } });
  });
  await page.route("https://lh3.googleusercontent.com/d/sample-*", route =>
    route.fulfill({ contentType: "image/svg+xml", body: draw(Number(route.request().url().match(/sample-(\d+)/)[1])) }));
};
