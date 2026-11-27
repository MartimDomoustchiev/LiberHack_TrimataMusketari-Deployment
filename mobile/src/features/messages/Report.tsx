import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Action, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { canReport, reportFields, reportLimit, reportReasons, type ReportReason } from './model';
import { fieldStyle, Sheet } from './parts';
import { strings } from './strings';

/** The website's ReportButton (target "message") as a sheet: pick a reason, add a note, submitReport. */
export function ReportSheet({ visible, reportedId, onClose }: {
  visible: boolean; reportedId: string; onClose: () => void;
}) {
  const { language } = useApp();
  const s = useFeatureStrings(strings);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  function close() {
    if (busy) return;
    setReason(null);
    setNote('');
    setError(null);
    setDone(null);
    onClose();
  }

  async function submit() {
    if (busy || !canReport(reason, note) || !reason) return;
    setBusy(true);
    setError(null);
    const fields = reportFields(reportedId, s.reasons[reason], note);
    const result = await callAction('submitReport', fields, language);
    setBusy(false);
    if (result.kind === 'ok') setDone(result.message ?? s.reportSent);
    else if (result.kind === 'error') setError(result.message);
    else if (result.kind === 'redirect') setError(s.actionFailed);
  }

  const noteLabel = reason === 'other' ? s.noteRequired : s.note;
  // the reason label and a line break share the website's 500-character field with the note
  const noteLimit = reportLimit - 1 - Math.max(...reportReasons.map(key => s.reasons[key].length));

  return <Sheet visible={visible} onClose={close}>
    <Text accessibilityRole="header" style={styles.title}>{s.reportTitle}</Text>
    {done ? <>
      <Text accessibilityRole="alert" style={styles.text}>{done}</Text>
      <Action label={s.close} onPress={close} />
    </> : <>
      <Text style={styles.muted}>{s.reportIntro}</Text>
      <Text style={styles.bold}>{s.reason}</Text>
      <View accessibilityRole="radiogroup" style={local.options}>
        {reportReasons.map(key => {
          const checked = reason === key;
          return <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked }}
            accessibilityLabel={s.reasons[key]} onPress={() => setReason(key)}
            style={[local.option, checked && local.optionChecked]}>
            <View style={[local.radio, checked && local.radioChecked]}>
              {checked && <View style={local.radioDot} />}
            </View>
            <Text style={[styles.text, { flex: 1, color: theme.ink }]}>{s.reasons[key]}</Text>
          </Pressable>;
        })}
      </View>
      <Text nativeID="report-note-label" style={styles.bold}>{noteLabel}</Text>
      <TextInput value={note} onChangeText={setNote} multiline maxLength={noteLimit}
        accessibilityLabel={noteLabel} accessibilityLabelledBy="report-note-label"
        placeholder={s.notePlaceholder} placeholderTextColor={theme.muted}
        style={[fieldStyle.input, local.note]} textAlignVertical="top" />
      {error && <Text accessibilityRole="alert" style={fieldStyle.error}>{error}</Text>}
      <Action label={busy ? s.sending : s.submit} disabled={busy || !canReport(reason, note)}
        onPress={() => void submit()} />
      <Action label={s.cancel} secondary disabled={busy} onPress={close} />
    </>}
  </Sheet>;
}

const local = StyleSheet.create({
  options: { gap: 8 },
  option: {
    minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14,
    paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: theme.border,
  },
  optionChecked: { borderColor: theme.brand, backgroundColor: theme.softOrange },
  radio: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: theme.muted,
    alignItems: 'center', justifyContent: 'center',
  },
  radioChecked: { borderColor: theme.brand },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.brand },
  note: { minHeight: 88, maxHeight: 160 },
});
