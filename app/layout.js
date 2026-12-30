import "./globals.css";

export const metadata = {
  title: "SnapKey",
  description: "Event Fotos einfach teilen",
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};
export default function RootLayout({ children }) {
  return (
    <html lang="de">
      <body>{children}<div style={{padding:"16px 20px",textAlign:"center",fontFamily:"system-ui",fontSize:"15px",background:"#faf8f5",color:"#222"}}><a href="/widerruf" style={{textDecoration:"underline",fontWeight:600}}>Vertrag widerrufen</a></div></body>
    </html>
  );
}
