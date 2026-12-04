// Importing globals.css is what pulls the Tailwind theme into Next's CSS
// pipeline (compiled, hashed, and linked into the document head). PageRenderer
// owns <html>/<head>, but Next 16 hoists imported stylesheets into the
// rendered head via React's stylesheet precedence, so the link lands beside
// the site's recipe sheet.
import "./globals.css";

export const metadata = {
  title: "Friends Advent Calendar — 24 Doors Your Friends Fill",
  description: "Make a 24-door advent calendar your friends fill with notes, stickers and small extras. Free in your browser, one link for the group, doors open December 1 to 24.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
