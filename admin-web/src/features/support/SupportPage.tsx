import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Image, Input, Pagination } from 'antd';
import { useEffect, useRef, useState } from 'react';

import { http } from '../../lib/http';
import { useSession } from '../auth/SessionProvider';
import './support.css';

type Ticket = {
  id: string;
  otherParticipant: { displayName: string } | null;
  lastMessage: { preview: string } | null;
  unreadCount: number;
  supportAssignment: 'ASSIGNED_TO_ME' | 'UNASSIGNED';
};
type Message = {
  id: string;
  sender: { memberKind: string };
  text: string | null;
  deletedAt: string | null;
  attachments: { mediaAssetId: string }[];
  createdAt: string;
};
type History = { items: Message[]; hasMoreBefore: boolean; oldestSequence: number; latestSequence: number | null };
type Reply = { clientMessageId: string; type: 'TEXT' | 'IMAGE'; text?: string; mediaAssetIds?: string[] };

function useSupportApi() {
  const { admin, getAccessToken } = useSession();
  return {
    key: ['admin', 'support', admin?.userId],
    headers: async () => ({ Authorization: 'Bearer ' + await getAccessToken() }),
  };
}

function Attachment({ id }: { id: string }) {
  const { key, headers } = useSupportApi();
  const [src, setSrc] = useState('');
  const image = useQuery({
    queryKey: [...key, 'media', id], gcTime: 0,
    queryFn: async ({ signal }) => (await http.get<Blob>('/media/' + encodeURIComponent(id), {
      headers: await headers(), responseType: 'blob', signal,
    })).data,
  });
  useEffect(() => {
    if (!image.data) return;
    const url = URL.createObjectURL(image.data);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [image.data]);
  return image.isError ? <Button onClick={() => void image.refetch()}>Tải lại ảnh</Button>
    : src ? <Image alt="Ảnh tin nhắn" width={160} src={src} /> : null;
}

function Thread({ ticket }: { ticket: Ticket }) {
  const { key, headers } = useSupportApi();
  const client = useQueryClient();
  const path = '/conversations/' + ticket.id;
  const mine = ticket.supportAssignment === 'ASSIGNED_TO_ME';
  const [text, setText] = useState('');
  const [file, setFile] = useState<File>();
  const [retry, setRetry] = useState<Reply>();
  const end = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const refresh = () => client.invalidateQueries({ queryKey: [...key, 'queue'] });
  const history = useInfiniteQuery({
    queryKey: [...key, 'messages', ticket.id],
    initialPageParam: undefined as number | undefined,
    queryFn: async ({ signal, pageParam }) => (await http.get<History>(path + '/messages', {
      headers: await headers(), params: { before_sequence: pageParam, limit: 50 }, signal,
    })).data,
    getNextPageParam: page => page.hasMoreBefore ? page.oldestSequence : undefined,
    refetchInterval: 5000, gcTime: 0,
  });
  const claim = useMutation({
    mutationFn: async () => http.post(path + '/claim', null, { headers: await headers() }),
    onSettled: refresh,
  });
  const { mutate: read, error: readError } = useMutation({
    mutationFn: async (lastReadSequence: number) =>
      http.patch(path + '/read', { lastReadSequence }, { headers: await headers() }),
    onSuccess: refresh, retry: 1,
  });
  const latest = history.data?.pages[0]?.latestSequence;
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
    if (mine && latest) read(latest);
  }, [mine, latest, read]);
  const send = useMutation({
    mutationFn: async () => {
      let body = retry;
      if (!body) {
        const clientMessageId = crypto.randomUUID();
        if (file) {
          const data = new FormData();
          data.append('file', file);
          const uploaded = await http.post<{ id: string }>('/media', data, { headers: await headers(), timeout: 60000 });
          body = { type: 'IMAGE', mediaAssetIds: [uploaded.data.id], clientMessageId };
        } else {
          body = { type: 'TEXT', text: text.trim(), clientMessageId };
        }
        setRetry(body);
      }
      return http.post(path + '/messages', body, { headers: await headers() });
    },
    onSuccess: async () => {
      if (!file) setText('');
      setFile(undefined);
      if (picker.current) picker.current.value = '';
      setRetry(undefined);
      await Promise.all([history.refetch(), refresh()]);
    },
  });
  const error = claim.error || send.error || history.error || readError;
  return <section className="support-thread">
    <h3>{ticket.otherParticipant?.displayName || 'Khách hàng'}</h3>
    <div className="support-log" role="log">
      {history.hasNextPage && <Button loading={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>Tin nhắn trước</Button>}
      {history.data?.pages.slice().reverse().flatMap(page => page.items).map(message =>
        <article key={message.id} className={message.sender.memberKind === 'ADMIN' ? 'outgoing' : ''}>
          {message.deletedAt ? 'Tin nhắn đã được thu hồi' : <>
            {message.text}
            {message.attachments.map(a => <Attachment key={a.mediaAssetId} id={a.mediaAssetId} />)}
          </>}
          <small>{new Date(message.createdAt).toLocaleString('vi-VN')}</small>
        </article>)}
      <div ref={end} />
    </div>
    {error && <p role="alert">{error.message}</p>}
    {mine ? <form onSubmit={e => { e.preventDefault(); if (!send.isPending && (text.trim() || file)) send.mutate(); }}>
      <Input.TextArea aria-label="Trả lời khách" placeholder="Trả lời khách…" maxLength={4000}
        disabled={send.isPending || !!file} value={text} autoSize={{ minRows: 2, maxRows: 5 }}
        onChange={e => { setText(e.target.value); setRetry(undefined); }} />
      <input type="file" ref={picker} aria-label="Chọn ảnh" accept="image/jpeg,image/png,image/webp"
        disabled={send.isPending} onChange={e => { setFile(e.target.files?.[0]); setRetry(undefined); }} />
      {file && <Button disabled={send.isPending} onClick={() => {
        setFile(undefined); setRetry(undefined);
        if (picker.current) picker.current.value = '';
      }}>Bỏ ảnh</Button>}
      <Button type="primary" htmlType="submit" loading={send.isPending} disabled={!text.trim() && !file}>
        {retry ? 'Gửi lại' : file ? 'Gửi ảnh' : 'Gửi'}
      </Button>
    </form> : <Button type="primary" loading={claim.isPending} onClick={() => claim.mutate()}>Nhận hỗ trợ</Button>}
  </section>;
}

export function SupportPage() {
  const { key, headers } = useSupportApi();
  const [page, setPage] = useState(1);
  const [id, setId] = useState('');
  const queue = useQuery({
    queryKey: [...key, 'queue', page],
    queryFn: async ({ signal }) => (await http.get<{ items: Ticket[]; totalElements: number }>('/conversations', {
      params: { box: 'support', page: page - 1, size: 20 }, headers: await headers(), signal,
    })).data,
    refetchInterval: 8000,
  });
  const selected = queue.data?.items.find(item => item.id === id);
  return <>
    <h1>Hỗ trợ khách hàng</h1>
    <div className="support-layout">
      <section>
        {queue.isLoading && 'Đang tải…'}
        {queue.error && <p role="alert">{queue.error.message}</p>}
        {queue.data?.items.length === 0 && 'Chưa có cuộc trò chuyện.'}
        {queue.data?.items.map(item => <button key={item.id} type="button" aria-pressed={id === item.id}
          onClick={() => setId(item.id)}>
          <strong>{item.otherParticipant?.displayName || 'Khách hàng'} {item.unreadCount > 0 && '(' + item.unreadCount + ')'}</strong>
          <small>{item.supportAssignment === 'UNASSIGNED' ? 'Chưa tiếp nhận' : 'Đang xử lý'}</small>
          <span>{item.lastMessage?.preview}</span>
        </button>)}
        <Pagination current={page} pageSize={20} total={queue.data?.totalElements} showSizeChanger={false}
          hideOnSinglePage onChange={value => { setPage(value); setId(''); }} />
      </section>
      {selected ? <Thread key={selected.id} ticket={selected} /> : <p>Chọn cuộc trò chuyện để xem tin nhắn.</p>}
    </div>
  </>;
}
