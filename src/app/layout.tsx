import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'English Mentor Pro',description:'Ваш персональный локальный преподаватель английского'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="ru"><body>{children}</body></html>;}
