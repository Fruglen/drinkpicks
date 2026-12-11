import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Field } from '@/design/components/Field';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { SafetySheet } from '@/features/safety/SafetySheet';
import { dayOnly } from '@/features/stores/StoreOffers';
import { blockUser } from '@/lib/community';
import { time } from '@/lib/format';
import { NO_SALE_LINE } from '@/lib/links';
import { kindLabel } from '@/lib/party-kinds';
import { chatMessages, mergeMessages, sendMessage, type Chat } from '@/lib/stores';
import { useStore } from '@/state/store';

const POLL_MS = 5000;

/** A chat between a store and the host or a guest about a party's drinks. Buying happens at the store. */
export default function StoreChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const mutate = useStore((s) => s.mutate);
  const [chat, setChat] = useState<Chat | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [menu, setMenu] = useState(false);
  const last = useRef(0);

  const poll = useCallback(async () => {
    try {
      const c = await chatMessages(String(id), last.current);
      setChat((old) => {
        const messages = old ? mergeMessages(old.messages, c.messages) : c.messages;
        last.current = messages.length ? messages[messages.length - 1].id : 0;
        return { ...c, messages };
      });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void poll();
      const t = setInterval(poll, POLL_MS);
      return () => clearInterval(t);
    }, [poll]),
  );

  async function send() {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      await sendMessage(String(id), body);
      setText('');
      await poll();
    } catch {
      toast('Could not send. Try again.', 'warn');
    } finally {
      setSending(false);
    }
  }

  if (!chat) {
    return (
      <Screen>
        <BackLink label="Back" />
        {failed ? <Text variant="secondary">Could not open this chat. It may have ended.</Text> : <ActivityIndicator color={colors.brass} />}
      </Screen>
    );
  }

  const store = chat.me === 'store';
  const other = store ? chat.customer_name : chat.store;
  const otherId = store ? chat.customer : chat.store_owner;
  const about = [kindLabel(chat.kind, chat.kind_label), chat.party_day ? dayOnly(chat.party_day) : null].filter(Boolean).join(' · ');

  return (
    <Screen
      footer={
        <View style={styles.compose}>
          <Field value={text} onChangeText={setText} placeholder={`Message ${other}`} maxLength={1000} multiline style={{ flex: 1 }} accessibilityLabel={`Message to ${other}`} />
          <Button small label="Send" onPress={send} loading={sending} disabled={!text.trim()} />
        </View>
      }>
      <BackLink label="Back" />
      <Text variant="title" accessibilityRole="header">{other}</Text>
      <Text variant="caption">{about}</Text>
      {!store ? <Text variant="secondary">{chat.address}{chat.phone ? ` · ${chat.phone}` : ''}</Text> : null}
      <Text variant="caption" style={{ color: colors.dust }}>
        {store ? 'The customer buys at your store. Do not take payment or ID details in this chat.' : 'You buy at the store, not in Drinkpicks. Bring your ID. Never send card details in a chat.'}
      </Text>

      <View style={styles.list}>
        {chat.messages.length === 0 ? <Text variant="secondary">No messages yet. Say hello and ask about the drinks.</Text> : null}
        {chat.messages.map((m) => (
          <View key={m.id} style={[styles.bubble, m.mine ? styles.mine : styles.theirs]}>
            <Text variant="body" selectable>{m.body}</Text>
            <Text variant="caption">{time(m.at)}</Text>
          </View>
        ))}
      </View>

      {otherId ? <Button small kind="ghost" label={`Report or block ${other}`} onPress={() => setMenu(true)} /> : null}
      <Text variant="caption" style={{ color: colors.dust }}>{NO_SALE_LINE}</Text>

      {otherId ? (
        <SafetySheet
          visible={menu}
          onClose={() => setMenu(false)}
          what={other}
          reportTarget={{ kind: 'user', id: otherId }}
          blockLabel={`Block ${other}`}
          onBlock={async () => {
            await blockUser(otherId);
            await mutate((db) => repo.hide(db, 'user', otherId, other, true));
            router.back();
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  bubble: { maxWidth: '85%', borderRadius: 14, padding: 10, gap: 2 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.oxbloodDark },
  theirs: { alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.line },
  compose: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
});
