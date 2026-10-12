import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import ChatWidget from "@/components/ChatWidget";
import AppUpdateChecker from "@/components/AppUpdateChecker";

export const metadata = {
  title: "PakDeals",
  description: "The modern marketplace to post, talk, and deal. Buy and sell anything locally with confidence.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <ChatWidget />
        <AppUpdateChecker />
      </body>
    </html>
  );
}
