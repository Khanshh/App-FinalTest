import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from 'antd';

import { http } from '../../lib/http';
import { useSession } from '../auth/SessionProvider';

export function AdminAvatar({ userId }: { userId: string }) {
  const { getAccessToken } = useSession();
  const cache = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string>();
  const key = ['account-profile', userId];
  const profile = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const token = await getAccessToken();
      return (await http.get<{ avatarUrl: string | null }>('/account/profile', {
        headers: { Authorization: `Bearer ${token}` }, signal,
      })).data;
    },
  });
  const url = profile.data?.avatarUrl;
  const isMedia = !!url && /^\/api\/v1\/media\/[0-9a-f-]{36}$/.test(url);
  const image = useQuery({
    queryKey: ['account-avatar', userId, url], enabled: isMedia,
    queryFn: async ({ signal }) => {
      const token = await getAccessToken();
      return (await http.get<Blob>(url!.replace('/api/v1', ''), {
        headers: { Authorization: `Bearer ${token}` }, responseType: 'blob', signal,
      })).data;
    },
  });
  useEffect(() => {
    if (!image.data) { setPreview(undefined); return; }
    const objectUrl = URL.createObjectURL(image.data);
    setPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [image.data]);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        throw new Error('Vui lòng chọn ảnh JPEG, PNG hoặc WebP.');
      }
      if (file.size > 5 * 1024 ** 2) throw new Error('Ảnh tối đa 5 MiB.');
      const token = await getAccessToken();
      const headers = { Authorization: `Bearer ${token}` };
      const body = new FormData();
      body.append('file', file);
      const { data } = await http.post<{ url: string }>('/media', body, { headers, timeout: 120000 });
      await http.patch('/account/profile', { avatarUrl: data.url }, { headers });
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: key }),
  });
  const source = isMedia ? preview : url;
  return <div className="account-avatar-editor">
    {source ? <img className="account-avatar" src={source} alt="Ảnh đại diện quản trị viên" />
      : <div className="account-avatar" aria-label="Chưa có ảnh đại diện">AD</div>}
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden
      aria-label="Chọn ảnh đại diện" disabled={upload.isPending}
      onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) upload.mutate(file);
      }} />
    <Button type="primary" size="small" loading={upload.isPending} onClick={() => input.current?.click()}
      icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5" />
      </svg>}>
      Đổi ảnh đại diện
    </Button>
    {upload.isSuccess && <span role="status">Đã lưu ảnh đại diện.</span>}
    {(upload.error || profile.error || image.error) && <span role="alert">
      {(upload.error || profile.error || image.error)?.message}
    </span>}
  </div>;
}
