import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Users, Zap, Copy, Plus } from 'lucide-react';
import AppNav from '@/components/app-nav';
import ChatRoom from '@/components/chat-room';
import { createClient } from '@/lib/supabase/server';
import { createInvite } from '@/app/actions';
import type { ChatMessage } from '@/lib/types';
export default async function GroupChat({params,searchParams}:{params:Promise<{groupId:string}>;searchParams:Promise<{invite?:string;error?:string}>}) {
 const {groupId}=await params;const query=await searchParams;const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect('/login');
 const {data:group}=await supabase.from('groups').select('id,name').eq('id',groupId).single();if(!group)notFound();
 const {data:membership}=await supabase.from('group_members').select('group_id').eq('group_id',groupId).eq('user_id',user.id).maybeSingle();if(!membership)redirect('/chat');
 const {data:rows}=await supabase.from('messages_public').select('id,group_id,body,created_at,message_type').eq('group_id',groupId).order('created_at',{ascending:true}).limit(100);
 const {count}=await supabase.from('group_members').select('*',{count:'exact',head:true}).eq('group_id',groupId);
 const inviteUrl=query.invite?`${process.env.NEXT_PUBLIC_SITE_URL||'http://localhost:3000'}/join?invite=${query.invite}`:null;
 return <div className="min-h-screen md:flex"><AppNav active="chat"/><main className="mx-auto w-full max-w-5xl p-4 sm:p-7"><Link href="/chat" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-[#788397]"><ArrowLeft size={16}/> All groups</Link><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-black">{group.name}</h1><p className="muted mt-1 flex items-center gap-2 text-xs"><Users size={13}/>{count||0} members · Private group</p></div><div className="flex gap-2"><Link href={`/dares?group=${groupId}`} className="btn btn-secondary"><Zap size={16}/> Dares</Link><form action={createInvite}><input type="hidden" name="groupId" value={groupId}/><button className="btn"><Plus size={16}/> Invite friends</button></form></div></div>
 {inviteUrl&&<div className="mb-4 rounded-xl border border-[#d9d5ff] bg-[#f5f3ff] p-4"><p className="text-sm font-bold text-[#5145cb]">Your invite link is ready</p><p className="mt-1 break-all text-xs text-[#6c63bd]">{inviteUrl}</p><p className="mt-2 text-xs text-[#6c63bd]">Copy and share this link. It can be used by multiple friends until it expires or is revoked.</p></div>}{query.error&&<p className="mb-3 text-sm text-red-600">{query.error}</p>}
 <div className="card overflow-hidden"><ChatRoom groupId={groupId} initialMessages={(rows||[]) as ChatMessage[]}/></div><p className="muted mt-3 text-center text-xs">Messages show as Anonymous. Keep the conversation respectful.</p></main></div>;
}
