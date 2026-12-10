import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { joinGroup } from '@/app/actions';
export default async function Join({ searchParams }: { searchParams: Promise<{invite?:string;error?:string}> }) {
 const params = await searchParams; const token = params.invite || ''; const supabase = await createClient(); const { data:{user} } = await supabase.auth.getUser();
 if (!token) return <main className="flex min-h-screen items-center justify-center p-5"><div className="card max-w-md p-8"><h1 className="text-xl font-bold">Invite link missing</h1><p className="muted mt-2 text-sm">Ask your friend to share a fresh group invite link.</p><Link className="btn mt-5" href="/">Go home</Link></div></main>;
 if (!user) redirect(`/login?invite=${encodeURIComponent(token)}`);
 return <main className="flex min-h-screen items-center justify-center p-5"><div className="card w-full max-w-md p-8"><div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f0efff] text-2xl">✉</div><h1 className="text-2xl font-bold">You’ve got an invite.</h1><p className="muted mt-2 text-sm leading-6">Join your friend’s private Hush group. Your messages will appear anonymously to everyone.</p>{params.error && <p className="mt-4 text-sm text-red-600">{params.error}</p>}<form action={joinGroup} className="mt-6"><input type="hidden" name="invite" value={token}/><button className="btn w-full">Join the group</button></form><p className="muted mt-5 text-xs">You’ll be able to see group messages after joining.</p></div></main>;
}
