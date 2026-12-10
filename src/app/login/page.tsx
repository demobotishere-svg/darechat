import Link from 'next/link';
import { sendMagicLink } from '@/app/actions';
export default async function Login({ searchParams }: { searchParams: Promise<{sent?:string;error?:string;invite?:string}> }) {
 const params = await searchParams;
 return <main className="flex min-h-screen items-center justify-center px-5 py-12"><div className="card w-full max-w-md p-8"><Link href="/" className="mb-8 inline-flex items-center gap-2 text-lg font-black"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#6558e8] text-white">h.</span> hush</Link><h1 className="text-2xl font-bold">Come on in.</h1><p className="muted mt-2 text-sm leading-6">Enter your email and we’ll send you a secure sign-in link. No password to remember.</p>
 {params.sent ? <div className="mt-6 rounded-xl border border-[#ccebd9] bg-[#effaf3] p-4 text-sm text-[#216c42]">Check your inbox. Your sign-in link is on its way.</div> : <form action={sendMagicLink} className="mt-7 space-y-4"><input type="hidden" name="invite" value={params.invite || ''}/><label className="block text-sm font-semibold">Email address<input className="input mt-2" name="email" type="email" placeholder="you@example.com" required autoComplete="email"/></label><button className="btn w-full" type="submit">Email me a sign-in link</button></form>}
 {params.error && <p className="mt-4 text-sm text-red-600">{params.error}</p>}<p className="muted mt-6 text-xs leading-5">By continuing, you agree to keep the group respectful. Anonymous does not mean consequence-free.</p></div></main>;
}
