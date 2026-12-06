import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

// Coquille HTML de la PWA : manifeste, icônes, couleur de thème et
// enregistrement du service worker. Expo Router injecte ce document dans
// chaque page exportée (`expo export --platform web`).
const themeColor = "#2B2F42";
const canvasLight = "#f7f8fa";
const canvasDark = "#1c1d1f";

const responsiveBackground = `
html, body, #root { height: 100%; }
body { background-color: ${canvasLight}; }
@media (prefers-color-scheme: dark) {
  body { background-color: ${canvasDark}; }
}
`;

const serviceWorkerRegistration = `
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function () {});
  });
}
`;

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="fr">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content={themeColor} />
        <meta name="description" content="Focus — gestion de tâches et de projets." />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" type="image/png" href="/icons/icon-192.png" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Focus" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: responsiveBackground }} />
      </head>
      <body>
        {children}
        <script dangerouslySetInnerHTML={{ __html: serviceWorkerRegistration }} />
      </body>
    </html>
  );
}
