import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Ting Site Ops', description: 'Client site report' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="topstrip">
          <span><b>Ting Site Ops.</b> Client site report.</span>
        </div>
        {children}
      </body>
    </html>
  );
}
