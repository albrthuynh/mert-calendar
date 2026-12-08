import { headers } from "next/headers";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import appleStartupScreens from "./apple-startup-screens.json";

const appleStartupImages = appleStartupScreens.deviceSizes.flatMap(([deviceWidth, deviceHeight, pixelRatio]) => {
  const media = `(device-width: ${deviceWidth}px) and (device-height: ${deviceHeight}px) and (-webkit-device-pixel-ratio: ${pixelRatio})`;
  const imageWidth = deviceWidth * pixelRatio;
  const imageHeight = deviceHeight * pixelRatio;

  return appleStartupScreens.themes.flatMap(({ colorScheme, fileSuffix }) => {
    const themeMedia = `${media} and (prefers-color-scheme: ${colorScheme})`;
    return [
      { url: `/apple-startup/${imageWidth}x${imageHeight}${fileSuffix}.png`, media: `${themeMedia} and (orientation: portrait)` },
      { url: `/apple-startup/${imageHeight}x${imageWidth}${fileSuffix}.png`, media: `${themeMedia} and (orientation: landscape)` },
    ];
  });
});

export const metadata: Metadata = {
  title: "Mert Calendar & Opportunity Desk",
  description: "A personal calendar, to-do list, and job application tracker",
  applicationName: "Mert Calendar",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Mert Calendar",
    statusBarStyle: "default",
    startupImage: appleStartupImages,
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: "/aut_creature.webp",
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: appleStartupScreens.themes.map(({ colorScheme, background }) => ({
    media: `(prefers-color-scheme: ${colorScheme})`,
    color: background,
  })),
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <Providers nonce={nonce}>{children}</Providers>
      </body>
    </html>
  );
}
