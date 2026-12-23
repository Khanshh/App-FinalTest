import { useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Icon, useTheme } from 'react-native-paper';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { Text } from './presentation';

const deleteWidth = 68;
const deleteGap = 7;
const swipeWidth = deleteWidth + deleteGap;

export interface ConversationSwipeHandle {
  close: (hideActionImmediately?: boolean) => void;
}

export function SwipeableConversation({
  children, onDelete, onSwipe, disabled,
}: PropsWithChildren<{
  onDelete: () => void;
  onSwipe: (row: ConversationSwipeHandle) => void;
  disabled: boolean;
}>) {
  const { colors } = useTheme();
  const row = useRef<SwipeableMethods>(null);
  const [revealed, setRevealed] = useState(false);
  const showAction = useSharedValue(false);
  const handle = useMemo<ConversationSwipeHandle>(() => ({
    close(hideActionImmediately = false) {
      if (hideActionImmediately) {
        showAction.set(false);
        setRevealed(false);
      }
      row.current?.close();
    },
  }), [showAction]);

  function activateRow() {
    onSwipe(handle);
    showAction.set(true);
  }

  return (
    <Swipeable
      ref={row}
      enabled={!disabled}
      dragOffsetFromRight={-16}
      rightThreshold={32}
      overshootRight={false}
      containerStyle={styles.clip}
      childrenContainerStyle={[styles.foreground, { backgroundColor: colors.background }]}
      onSwipeableOpenStartDrag={activateRow}
      onSwipeableWillOpen={activateRow}
      onSwipeableOpen={() => setRevealed(true)}
      onSwipeableWillClose={() => setRevealed(false)}
      renderRightActions={(_, translation) => (
        <DeleteAction translation={translation} showAction={showAction} enabled={revealed && !disabled} onPress={onDelete} />
      )}
    >
      {children}
    </Swipeable>
  );
}

function DeleteAction({ translation, showAction, enabled, onPress }: {
  translation: SharedValue<number>;
  showAction: SharedValue<boolean>;
  enabled: boolean;
  onPress: () => void;
}) {
  const actionStyle = useAnimatedStyle(() => {
    const distance = Math.min(swipeWidth, Math.max(0, -translation.value));
    return {
      transform: [{ translateX: swipeWidth - distance }],
      opacity: showAction.value && distance > 0 ? 1 : 0,
    };
  });

  return (
    <Animated.View
      style={[styles.actionSlot, actionStyle]}
      pointerEvents={enabled ? 'box-none' : 'none'}
      accessibilityElementsHidden={!enabled}
      importantForAccessibility={enabled ? 'auto' : 'no-hide-descendants'}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Xóa"
        disabled={!enabled}
        onPress={onPress}
        style={styles.deleteAction}
      >
        <Icon source="trash-can-outline" size={21} color="#FFFFFF" />
        <Text style={styles.deleteLabel}>Xóa</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  foreground: { overflow: 'hidden', zIndex: 1 },
  actionSlot: { width: swipeWidth, paddingLeft: deleteGap, paddingVertical: 4 },
  deleteAction: {
    flex: 1, width: deleteWidth, borderRadius: 11, backgroundColor: '#B5243C',
    alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  deleteLabel: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
});
