// Regenerate the checked-in images after changing the logo, colors, or device sizes.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import appleStartupScreens from "../app/apple-startup-screens.json" with { type: "json" };

const outputDirectory = fileURLToPath(new URL("../public/apple-startup/", import.meta.url));
const logoPath = fileURLToPath(new URL("../public/aut_creature.webp", import.meta.url));

await mkdir(outputDirectory, { recursive: true });

for (const [deviceWidth, deviceHeight, pixelRatio] of appleStartupScreens.deviceSizes) {
  const portraitWidth = deviceWidth * pixelRatio;
  const portraitHeight = deviceHeight * pixelRatio;
  const logoWidth = 96 * pixelRatio;
  const logo = await sharp(logoPath).resize({ width: logoWidth }).png().toBuffer();

  for (const [width, height] of [[portraitWidth, portraitHeight], [portraitHeight, portraitWidth]]) {
    for (const { background, fileSuffix } of appleStartupScreens.themes) {
      await sharp({ create: { width, height, channels: 3, background } })
        .composite([{ input: logo, gravity: "centre" }])
        .png({ palette: true, colours: 32, dither: 0, compressionLevel: 9 })
        .toFile(join(outputDirectory, `${width}x${height}${fileSuffix}.png`));
    }
  }
}
