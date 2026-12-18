import { useRef } from 'react';
import { Alert } from 'react-native';
import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';

import { useSession } from '@/features/auth/SessionProvider';
import type { Page } from '@/lib/apiTypes';
import { messageHistoryKey, messageInboxKey, messagesApi, type Conversation } from './api';
import type { ConversationSwipeHandle } from './SwipeableConversation';

export function useInboxDeletion() {
  const { session } = useSession();
  const client = useQueryClient();
  const openRow = useRef<ConversationSwipeHandle | null>(null);
  const { mutate, isPending } = useMutation({
    mutationFn: ({ accessToken, id, throughSequence }: {
      accessToken: string; userId: string; id: string; throughSequence: number;
    }) => messagesApi.deleteConversation(accessToken, id, throughSequence),
    onSuccess: async (_, { userId, id, throughSequence }) => {
      await Promise.all((['customer', 'owner'] as const).map(async box => {
        const key = messageInboxKey(userId, box);
        await client.cancelQueries({ queryKey: key });
        client.setQueryData<InfiniteData<Page<Conversation>>>(key, data => data && ({
          ...data,
          pages: data.pages.map(page => ({
            ...page,
            items: page.items.filter(item => item.id !== id || (item.lastMessage?.sequence ?? 0) > throughSequence),
          })),
        }));
        await client.invalidateQueries({ queryKey: key });
      }));
      await client.resetQueries({ queryKey: messageHistoryKey(userId, id) });
    },
  });

  function closeRow() {
    openRow.current?.close();
    openRow.current = null;
  }

  function onSwipe(row: ConversationSwipeHandle) {
    if (openRow.current !== row) {
      openRow.current?.close(true);
      openRow.current = row;
    }
  }

  function confirm(item: Conversation) {
    if (!session?.accessToken || isPending) return;
    const { accessToken, userId } = session;
    closeRow();
    Alert.alert('Xóa cuộc trò chuyện', 'Bạn có chắc chắn muốn xóa cuộc trò chuyện này không?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa', style: 'destructive',
        onPress: () => mutate({ accessToken, userId, id: item.id, throughSequence: item.lastMessage?.sequence ?? 0 }, {
          onError: error => Alert.alert('Không thể xóa cuộc trò chuyện', error.message),
        }),
      },
    ]);
  }

  return { confirm, closeRow, onSwipe, isPending };
}
