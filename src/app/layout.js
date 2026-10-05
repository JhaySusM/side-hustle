import Script from "next/script";
import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import ChatWidget from "@/components/ChatWidget";
import AppUpdateChecker from "@/components/AppUpdateChecker";

export const metadata = {
  title: "PakDeals",
  description: "The modern marketplace to post, talk, and deal. Buy and sell anything locally with confidence.",
};

const tawkToScript = `
var Tawk_API = Tawk_API || {}, Tawk_LoadStart = new Date();
(function () {
  var s1 = document.createElement("script"), s0 = document.getElementsByTagName("script")[0];
  s1.async = true;
  s1.src = "https://embed.tawk.to/6ac34e0f567e6834c583cea0/1k45ehrrr";
  s1.charset = "UTF-8";
  s1.setAttribute("crossorigin", "*");
  s0.parentNode.insertBefore(s1, s0);
})();
`;

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <ChatWidget />
        <AppUpdateChecker />
        <Script id="tawk-to-chat" strategy="afterInteractive">
          {tawkToScript}
        </Script>
      </body>
    </html>
  );
}
