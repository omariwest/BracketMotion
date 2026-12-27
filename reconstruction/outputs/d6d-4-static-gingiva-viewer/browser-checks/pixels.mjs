// Locate gizmo handles by colour in a real screenshot (decoded inside the page).
export async function findPixels(page, kind) {
  const png = (await page.screenshot()).toString("base64");
  return page.evaluate(async ({ png, kind }) => {
    const blob = await (await fetch("data:image/png;base64," + png)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    const hits = [];
    for (let y = 60; y < height - 60; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
        const match = kind === "red" ? r > 190 && g < 70 && b < 70
          : kind === "green" ? g > 190 && r < 90 && b < 90
          : kind === "blue" ? b > 190 && r < 90 && g < 110
          : kind === "purple" ? b > 150 && r > 90 && r < 200 && g < 110 && b - g > 70
          : false;
        if (match) hits.push([x, y]);
      }
    }
    if (!hits.length) return null;
    const cx = hits.reduce((s, p) => s + p[0], 0) / hits.length;
    const cy = hits.reduce((s, p) => s + p[1], 0) / hits.length;
    // The hit nearest the cluster centroid lies on the handle itself.
    hits.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
    return { count: hits.length, x: hits[0][0], y: hits[0][1], cx, cy };
  }, { png, kind });
}

export async function drag(page, from, dx, dy, steps = 12) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(from.x + (dx * i) / steps, from.y + (dy * i) / steps);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForTimeout(300);
}
