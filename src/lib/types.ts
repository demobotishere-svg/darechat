export type Group = { id: string; name: string; created_at: string };
export type ChatMessage = { id: string; group_id: string; body: string; created_at: string; message_type: 'chat' | 'system' };
export type Member = { user_id: string; display_name: string };
export type Dare = { id: string; group_id: string; body: string; status: 'pending'|'accepted'|'completed'|'declined'; created_at: string; sender_label?: string; recipient_label?: string; direction?: 'sent'|'received' };
