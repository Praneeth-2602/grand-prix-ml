import type { Metadata } from 'next';
import './globals.css';
import { Nav } from '@/components/layout/Nav';

export const metadata: Metadata = {
  title: 'F1 Pit Wall — 4-Engine Interactive 3D Showcase',
  description:
    'Interactive 3D command center uniting f1-data-engine, f1-tyre-engine, f1-strategy-engine, and f1-platform.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark h-full">
      <body className="min-h-full flex flex-col">
        <Nav />
        <main className="flex-1 px-4 py-6 md:px-6 lg:px-8 max-w-[1440px] mx-auto w-full">
          {children}
        </main>
        <footer className="border-t border-f1-border/60 py-4 px-6 mt-12 text-xs text-f1-muted">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-f1-red" />
              <span className="font-mono text-f1-text/80">F1 PIT WALL</span>
              <span>— 4-engine telemetry &amp; MLOps showcase</span>
            </div>
            <div className="font-mono text-[11px] text-f1-muted/80">
              data-engine → tyre-engine (:8001) → strategy-engine (:8002) → platform (:8000)
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
