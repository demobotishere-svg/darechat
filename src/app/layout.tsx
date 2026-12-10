import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Hush — Anonymous friend group', description: 'A private space for anonymous chats and dares with your friends.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
