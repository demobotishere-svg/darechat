'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

async function requireUser() { const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect('/login'); return { supabase, user }; }
export async function sendMagicLink(formData: FormData) {
  const email = String(formData.get('email') || '').trim(); const invite = String(formData.get('invite') || '');
  if (!email) redirect('/login?error=Enter%20your%20email');
  const supabase = await createClient(); const origin = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const next = invite ? `/join?invite=${encodeURIComponent(invite)}` : '/chat';
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` } });
  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  redirect('/login?sent=1');
}
export async function createGroup(formData: FormData) {
  const { supabase } = await requireUser(); const name = String(formData.get('name') || '').trim().slice(0,60);
  if (name.length < 2) redirect('/chat?error=Group%20name%20must%20be%20at%20least%202%20characters');
  const { data, error } = await supabase.rpc('create_group_with_invite', { group_name: name });
  if (error || !data?.[0]) redirect(`/chat?error=${encodeURIComponent(error?.message || 'Could not create group')}`);
  redirect(`/chat/${data[0].group_id}?invite=${encodeURIComponent(data[0].invite_token)}`);
}
export async function joinGroup(formData: FormData) {
  const { supabase } = await requireUser(); const token = String(formData.get('invite') || '').trim();
  const { data, error } = await supabase.rpc('join_group_by_invite', { invite_token: token });
  if (error || !data) redirect(`/join?invite=${encodeURIComponent(token)}&error=${encodeURIComponent(error?.message || 'This invite link is invalid or expired')}`);
  redirect(`/chat/${data}`);
}
export async function sendMessage(formData: FormData) {
  const { supabase } = await requireUser(); const groupId = String(formData.get('groupId') || ''); const body = String(formData.get('body') || '').trim();
  if (!body || body.length > 1200) return;
  const { error } = await supabase.from('messages').insert({ group_id: groupId, sender_id: (await supabase.auth.getUser()).data.user!.id, body });
  if (error) throw new Error(error.message);
  revalidatePath(`/chat/${groupId}`);
}
export async function createInvite(formData: FormData) {
  const { supabase } = await requireUser(); const groupId = String(formData.get('groupId') || '');
  const { data, error } = await supabase.rpc('create_group_invite', { target_group_id: groupId });
  if (error || !data) redirect(`/chat/${groupId}?error=${encodeURIComponent(error?.message || 'Could not create invite')}`);
  redirect(`/chat/${groupId}?invite=${encodeURIComponent(data)}`);
}
export async function sendDare(formData: FormData) {
  const { supabase, user } = await requireUser(); const groupId = String(formData.get('groupId') || ''); const recipient = String(formData.get('recipient') || ''); const body = String(formData.get('body') || '').trim();
  if (!body || body.length > 500 || !recipient || recipient === user.id) redirect(`/dares?group=${groupId}&error=Choose%20another%20member%20and%20enter%20a%20dare`);
  const { error } = await supabase.from('dares').insert({ group_id: groupId, sender_id: user.id, recipient_id: recipient, body });
  if (error) redirect(`/dares?group=${groupId}&error=${encodeURIComponent(error.message)}`);
  redirect(`/dares?group=${groupId}&sent=1`);
}
export async function updateDare(formData: FormData) {
  const { supabase } = await requireUser(); const dareId = String(formData.get('dareId') || ''); const status = String(formData.get('status') || '');
  if (!['accepted','completed','declined'].includes(status)) return;
  const { error } = await supabase.from('dares').update({ status }).eq('id', dareId);
  if (error) throw new Error(error.message);
  revalidatePath('/dares');
}
export async function updateDisplayName(formData: FormData) {
  const { supabase, user } = await requireUser(); const displayName = String(formData.get('displayName') || '').trim().slice(0,32);
  if (displayName.length < 2) redirect('/settings?error=Name%20must%20be%20at%20least%202%20characters');
  const { error } = await supabase.from('profiles').upsert({ id: user.id, display_name: displayName });
  if (error) redirect(`/settings?error=${encodeURIComponent(error.message)}`);
  redirect('/settings?saved=1');
}
