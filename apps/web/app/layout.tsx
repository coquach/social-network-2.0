import { ModalProvider } from '@/components/providers/modal-providers';
import QueryClientProviders from '@/components/providers/query-client-providers';
import { ApiClientProvider } from '@/components/providers/api-client-provider';
import { SharedProviders } from '@/providers/shared-providers';
import { PolicyProvider } from '@/components/providers/policy-provider';
import { ThemeProvider } from '@/components/theme-provider';
import { SkipLink } from '@/components/ui/skip-link';
import { siteConfig } from '@/config/site';
import { ClerkProvider } from '@clerk/nextjs';
import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { Toaster } from 'sonner';
import './globals.css';
import { SocketProvider } from '@/components/providers/socket-provider';
import { FCMProvider } from '@/components/providers/fcm-provider';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});

export const metadata: Metadata = {
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  icons: [
    {
      url: '/logo.svg',
    },
  ],
  openGraph: {
    title: siteConfig.name,
    description: siteConfig.description,
    url: 'https://sentimeta.vercel.app',
    siteName: siteConfig.name,
    images: [
      {
        url: '/124599.jpg',
        width: 1200,
        height: 630,
        alt: siteConfig.name,
      },
    ],
  },
  alternates: {
    canonical: 'https://sentimeta.vercel.app',
  },
  metadataBase: new URL('https://sentimeta.vercel.app'),
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <QueryClientProviders>
          <ClerkProvider
            appearance={{
              theme: 'simple',
              variables: {
                colorPrimary: '#3730A3',
              },
            }}
            afterSignOutUrl="/marketing"
          >
            <ApiClientProvider>
              <ThemeProvider
                attribute="class"
                defaultTheme="light"
                enableSystem
                storageKey="sentimeta-theme"
                disableTransitionOnChange
              >
                <PolicyProvider>
                  <SharedProviders>
                    <SocketProvider>
                      <FCMProvider>
                        <Toaster theme="light" richColors closeButton />
                        <ModalProvider />
                        {children}
                      </FCMProvider>
                    </SocketProvider>
                  </SharedProviders>
                </PolicyProvider>
              </ThemeProvider>
            </ApiClientProvider>
          </ClerkProvider>
        </QueryClientProviders>
      </body>
    </html>
  );
}
