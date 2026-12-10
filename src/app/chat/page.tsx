import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Plus, Users, MessageCircle } from 'lucide-react';
import AppNav from '@/components/app-nav';
import { createClient } from '@/lib/supabase/server';
import { createGroup } from '@/app/actions';
export default async function ChatHome({searchParams}:{searchParams:Promise<{error?:string}>}) {
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect('/login');
 const {data:memberships}=await supabase.from('group_members').select('group_id, groups(id,name,created_at)').eq('user_id',user.id).order('joined_at',{ascending:false});
 const groups=(memberships||[]).map((m:any)=>m.groups).filter(Boolean);const params=await searchParams;
 return <div className="min-h-screen md:flex"><AppNav/><main className="mx-auto w-full max-w-5xl p-5 sm:p-8"><div className="mb-8"><p className="muted text-sm">YOUR PRIVATE CIRCLE</p><h1 className="mt-1 text-3xl font-black tracking-tight">Group chats</h1><p className="muted mt-2 text-sm">Choose a group or create a new space for your friends.</p></div>{params.error&&<p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-600">{params.error}</p>}
 <div className="grid gap-5 lg:grid-cols-[1fr_340px]"><section className="space-y-3">{groups.length?groups.map((g:any)=><Link key={g.id} href={`/chat/${g.id}`} className="card flex items-center justify-between p-5 transition hover:-translate-y-0.5 hover:shadow-md"><div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f0efff] text-[#6558e8]"><Users size={20}/></div><div><div className="font-bold">{g.name}</div><div className="muted mt-1 text-xs">Private group</div></div></div><MessageCircle className="text-[#9aa3b2]" size={19}/></Link>):<div className="card flex min-h-52 flex-col items-center justify-center p-6 text-center"><div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f0efff] text-[#6558e8]"><Users/></div><p className="font-bold">No groups yet</p><p className="muted mt-1 text-sm">Create your first group or open an invite link from a friend.</p></div>}</section>
 <section className="card h-fit p-5"><div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#f0efff] text-[#6558e8]"><Plus/></div><h2 className="font-bold">Start a group</h2><p className="muted mt-1 text-sm leading-5">Give your group a name. You’ll get a private invite link to share.</p><form action={createGroup} className="mt-5 space-y-3"><input className="input" name="name" placeholder="e.g. The chaos club" maxLength={60} required minLength={2}/><button className="btn w-full">Create group <Plus size={16}/></button></form></section></div></main></div>;
}
