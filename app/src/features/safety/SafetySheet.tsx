import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Chip } from '@/design/components/Chip';
import { Field } from '@/design/components/Field';
import { Sheet } from '@/design/components/Sheet';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { NeedsAccount, report, REPORT_REASONS, type ReportReason } from '@/lib/community';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** What is being acted on, in words: "Nigerian wedding by Ada". */
  what: string;
  /** Report goes to our moderation queue. Three reports from different people hide it right away. */
  reportTarget?: { kind: 'party' | 'list' | 'user' | 'invite' | 'guest'; id: string };
  /** Sends the report another way (guests who are not signed in report through the invite). */
  onReport?: (reason: ReportReason, note: string) => Promise<void>;
  onHide?: () => void | Promise<void>;
  /** Block the person: you stop seeing each other's lists. */
  blockLabel?: string;
  /** What the toast says after blocking. */
  blockDone?: string;
  onBlock?: () => void | Promise<void>;
};

/** One sheet for every safety action on content from other people (App Review guideline 1.2). */
export function SafetySheet({ visible, onClose, what, reportTarget, onReport, onHide, blockLabel, blockDone, onBlock }: Props) {
  const [mode, setMode] = useState<'menu' | 'report'>('menu');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setMode('menu');
    setReason(null);
    setNote('');
    onClose();
  };

  const run = async (f: () => void | Promise<void>, done: string) => {
    setBusy(true);
    try {
      await f();
      toast(done);
      close();
    } catch (e) {
      toast(e instanceof NeedsAccount ? 'Sign in first, in Settings.' : 'Could not do that. Try again.', 'warn');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={close} title={mode === 'menu' ? what : 'Report'}>
      {mode === 'menu' ? (
        <View style={styles.gap}>
          {reportTarget || onReport ? <Button kind="secondary" icon="info" label="Report" onPress={() => setMode('report')} /> : null}
          {onHide ? <Button kind="secondary" label="Hide this" onPress={() => run(onHide, 'Hidden. Undo in Settings.')} loading={busy} /> : null}
          {onBlock ? <Button kind="danger" label={blockLabel ?? 'Block'} onPress={() => run(onBlock, blockDone ?? 'Blocked. Undo in Settings.')} loading={busy} /> : null}
          <Text variant="caption">We review reports within 24 hours and remove content and people that break the Terms.</Text>
        </View>
      ) : (
        <View style={styles.gap}>
          <Text variant="secondary">What is wrong with it?</Text>
          <View style={styles.wrap}>
            {REPORT_REASONS.map((r) => (
              <Chip key={r.id} label={r.label} selected={reason === r.id} onPress={() => setReason(r.id)} />
            ))}
          </View>
          <Field label="Anything to add? (optional)" value={note} onChangeText={setNote} maxLength={500} multiline />
          <Button
            label="Send report"
            disabled={!reason || (!reportTarget && !onReport)}
            loading={busy}
            onPress={() => run(async () => {
              if (onReport) await onReport(reason!, note);
              else await report(reportTarget!.kind, reportTarget!.id, reason!, note);
              await onHide?.();
            }, 'Thanks. We will look at it.')}
          />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
