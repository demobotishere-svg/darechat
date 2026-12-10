'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Send,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface PublicDare {
  id: string;
  day: string; // YYYY-MM-DD
  body: string;
  created_at: string;
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDayKey(dayKey: string): Date {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatDayHeading(dayKey: string, todayKey: string): string {
  if (dayKey === todayKey) return 'Today';
  return parseDayKey(dayKey).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatFullDate(dayKey: string): string {
  return parseDayKey(dayKey).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MY_DARES_KEY = 'hush_my_dare_ids_v1';

export default function DirectAnonChat() {
  const supabase = useMemo(() => createClient(), []);
  const todayKey = useMemo(() => toDayKey(new Date()), []);
  const [selectedDay, setSelectedDay] = useState<string>(todayKey);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [dares, setDares] = useState<PublicDare[]>([]);
  const [daysWithDares, setDaysWithDares] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [myDareIds, setMyDareIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<PublicDare | null>(null);
  const [deleting, setDeleting] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(MY_DARES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed)) setMyDareIds(new Set(parsed));
      }
    } catch {
      // ignore
    }
  }, []);

  const loadDayDares = useCallback(
    async (day: string) => {
      setLoading(true);
      setError(null);
      const { data, error: fetchError } = await supabase
        .from('public_dares')
        .select('id, day, body, created_at')
        .eq('day', day)
        .order('created_at', { ascending: true });

      if (fetchError) {
        setError(fetchError.message);
      } else {
        setDares((data as PublicDare[]) ?? []);
      }
      setLoading(false);
    },
    [supabase]
  );

  const loadActiveDays = useCallback(async () => {
    const { data } = await supabase.from('public_dares').select('day');
    if (data) {
      setDaysWithDares(new Set(data.map((row: { day: string }) => row.day)));
    }
  }, [supabase]);

  useEffect(() => {
    void loadDayDares(selectedDay);
  }, [selectedDay, loadDayDares]);

  useEffect(() => {
    void loadActiveDays();
  }, [loadActiveDays]);

  useEffect(() => {
    const channel = supabase
      .channel('public_dares_live')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'public_dares' },
        (payload) => {
          const incoming = payload.new as PublicDare;
          setDaysWithDares((prev) => new Set(prev).add(incoming.day));
          if (incoming.day === selectedDay) {
            setDares((prev) =>
              prev.some((d) => d.id === incoming.id) ? prev : [...prev, incoming]
            );
          }
        }
      )
      .on('broadcast', { event: 'new_dare' }, ({ payload }) => {
        const incoming = payload as PublicDare;
        setDaysWithDares((prev) => new Set(prev).add(incoming.day));
        if (incoming.day === selectedDay) {
          setDares((prev) =>
            prev.some((d) => d.id === incoming.id) ? prev : [...prev, incoming]
          );
        }
      })
      .on('broadcast', { event: 'delete_dare' }, ({ payload }) => {
        const deleted = payload as { id: string };
        setDares((prev) => prev.filter((d) => d.id !== deleted.id));
      })
      .subscribe();

    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, selectedDay]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [dares.length, selectedDay]);

  async function handleSend(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError(null);
    const { data, error: insertError } = await supabase
      .from('public_dares')
      .insert({ day: selectedDay, body: trimmed })
      .select('id, day, body, created_at')
      .single();

    if (insertError) {
      setError(insertError.message);
    } else if (data) {
      const created = data as PublicDare;
      setDares((prev) =>
        prev.some((d) => d.id === created.id) ? prev : [...prev, created]
      );
      setDaysWithDares((prev) => new Set(prev).add(created.day));
      setMyDareIds((prev) => {
        const next = new Set(prev).add(created.id);
        try {
          localStorage.setItem(MY_DARES_KEY, JSON.stringify([...next]));
        } catch {
          // ignore
        }
        return next;
      });
      setBody('');
      void channelRef.current?.send({
        type: 'broadcast',
        event: 'new_dare',
        payload: created,
      });
    }
    setSending(false);
  }

  function startLongPress(dare: PublicDare) {
    if (!myDareIds.has(dare.id)) return;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      setDeleteTarget(dare);
    }, 500);
  }

  function cancelLongPress() {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setError(null);
    const targetId = deleteTarget.id;
    const { error: deleteError } = await supabase
      .from('public_dares')
      .delete()
      .eq('id', targetId);

    if (deleteError) {
      setError(deleteError.message);
    } else {
      setDares((prev) => prev.filter((d) => d.id !== targetId));
      void channelRef.current?.send({
        type: 'broadcast',
        event: 'delete_dare',
        payload: { id: targetId },
      });
      setDeleteTarget(null);
    }
    setDeleting(false);
  }

  function selectDay(dayKey: string) {
    setSelectedDay(dayKey);
    const d = parseDayKey(dayKey);
    setViewMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    setCalendarOpen(false);
  }

  function prevMonth() {
    setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  }

  function nextMonth() {
    setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  }

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ dayKey: string; label: number } | null> = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dayKey: key, label: d });
    }
    return cells;
  }, [viewMonth]);

  const monthLabel = viewMonth.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const CalendarContent = (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={prevMonth}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e5e7eb] bg-white text-[#4b5563] transition hover:bg-[#f9fafb]"
          aria-label="Previous month"
        >
          <ChevronLeft size={15} />
        </button>
        <span className="text-sm font-semibold text-[#111827]">
          {monthLabel}
        </span>
        <button
          type="button"
          onClick={nextMonth}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e5e7eb] bg-white text-[#4b5563] transition hover:bg-[#f9fafb]"
          aria-label="Next month"
        >
          <ChevronRight size={15} />
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[#9ca3af]">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {calendarCells.map((cell, idx) => {
          if (!cell) return <div key={`empty-${idx}`} />;
          const isSelected = cell.dayKey === selectedDay;
          const isToday = cell.dayKey === todayKey;
          const hasDares = daysWithDares.has(cell.dayKey);

          return (
            <button
              key={cell.dayKey}
              type="button"
              onClick={() => selectDay(cell.dayKey)}
              className={`relative flex h-9 flex-col items-center justify-center rounded-lg text-xs font-medium transition ${
                isSelected
                  ? 'bg-[#111827] text-white'
                  : isToday
                    ? 'bg-[#f3f4f6] font-semibold text-[#111827]'
                    : 'text-[#374151] hover:bg-[#f9fafb]'
              }`}
            >
              <span>{cell.label}</span>
              {hasDares && (
                <span
                  className={`mt-0.5 h-1 w-1 rounded-full ${
                    isSelected ? 'bg-white' : 'bg-[#6366f1]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <main className="flex h-[100dvh] w-full flex-col bg-[#f9fafb] md:p-6">
      <div className="mx-auto flex h-full w-full max-w-4xl flex-col gap-5 md:grid md:grid-cols-[290px_1fr]">
        {/* Desktop Calendar Sidebar */}
        <aside className="hidden h-fit overflow-hidden rounded-xl border border-[#e5e7eb] bg-white md:block">
          <div className="flex items-center justify-between border-b border-[#f3f4f6] px-4 py-3">
            <span className="text-xs font-semibold text-[#374151]">
              Select Day
            </span>
            <button
              type="button"
              onClick={() => selectDay(todayKey)}
              className="rounded-md bg-[#f3f4f6] px-2 py-1 text-xs font-medium text-[#111827] transition hover:bg-[#e5e7eb]"
            >
              Today
            </button>
          </div>
          {CalendarContent}
        </aside>

        {/* Main Dare Panel */}
        <section className="flex h-full flex-col overflow-hidden bg-white md:rounded-xl md:border md:border-[#e5e7eb]">
          {/* Clean Top Bar */}
          <header className="flex items-center justify-between border-b border-[#f3f4f6] px-4 py-3.5 md:px-5">
            <div>
              <h1 className="text-base font-semibold tracking-tight text-[#111827]">
                {formatDayHeading(selectedDay, todayKey)}
              </h1>
              <p className="text-xs text-[#6b7280]">
                {formatFullDate(selectedDay)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setCalendarOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5e7eb] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] transition hover:bg-[#f9fafb] md:hidden"
            >
              <CalendarIcon size={14} className="text-[#6b7280]" />
              <span>Calendar</span>
              <ChevronDown
                size={13}
                className={`text-[#9ca3af] transition-transform ${
                  calendarOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </header>

          {/* Mobile Collapsible Calendar */}
          {calendarOpen && (
            <div className="border-b border-[#f3f4f6] bg-[#fafafa] md:hidden">
              {CalendarContent}
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="mx-4 mt-3 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-xs text-[#b91c1c] md:mx-5">
              {error}
            </div>
          )}

          {/* Dares Feed */}
          <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4 md:px-5">
            {loading ? (
              <div className="flex h-full items-center justify-center text-xs text-[#9ca3af]">
                Loading…
              </div>
            ) : dares.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="text-sm font-medium text-[#374151]">
                  No dares for {formatDayHeading(selectedDay, todayKey)}
                </p>
                <p className="mt-1 text-xs text-[#9ca3af]">
                  Write one below to share it anonymously.
                </p>
              </div>
            ) : (
              dares.map((dare) => (
                <article
                  key={dare.id}
                  onTouchStart={() => startLongPress(dare)}
                  onTouchEnd={cancelLongPress}
                  onTouchMove={cancelLongPress}
                  onMouseDown={() => startLongPress(dare)}
                  onMouseUp={cancelLongPress}
                  onMouseLeave={cancelLongPress}
                  onContextMenu={(e) => {
                    if (myDareIds.has(dare.id)) {
                      e.preventDefault();
                      setDeleteTarget(dare);
                    }
                  }}
                  className="select-none rounded-xl border border-[#f1f3f5] bg-[#f9fafb] px-4 py-3 transition active:scale-[0.99]"
                >
                  <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#111827]">
                    {dare.body}
                  </p>
                  <p className="mt-1.5 text-[11px] text-[#9ca3af]">
                    {new Date(dare.created_at).toLocaleTimeString([], {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </p>
                </article>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          {/* Bottom Composer */}
          <form
            onSubmit={handleSend}
            className="border-t border-[#f3f4f6] bg-white p-3 md:p-4"
          >
            <div className="flex items-end gap-2 rounded-xl border border-[#e5e7eb] bg-[#f9fafb] p-1.5 pl-3 transition focus-within:border-[#111827] focus-within:bg-white">
              <textarea
                className="max-h-28 min-h-9 w-full resize-none bg-transparent py-1.5 text-sm text-[#111827] placeholder-[#9ca3af] outline-none"
                rows={1}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="Write a dare anonymously…"
                maxLength={1200}
              />
              <button
                type="submit"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#111827] text-white transition hover:bg-[#1f2937] disabled:opacity-40"
                disabled={!body.trim() || sending}
                aria-label="Send dare"
              >
                <Send size={15} />
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Long-press Delete Popup */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#e5e7eb] bg-white p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-semibold text-[#111827]">
              Delete this dare?
            </p>
            <p className="mt-1 line-clamp-2 text-xs text-[#6b7280]">
              {deleteTarget.body}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="flex-1 rounded-xl border border-[#e5e7eb] bg-white py-2.5 text-xs font-semibold text-[#374151] transition hover:bg-[#f9fafb]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#dc2626] py-2.5 text-xs font-semibold text-white transition hover:bg-[#b91c1c] disabled:opacity-50"
              >
                <Trash2 size={14} />
                <span>{deleting ? 'Deleting…' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
