import { useState } from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { styles } from '@/components';
import { theme } from '@/theme';

type FieldProps = Omit<TextInputProps, 'style'> & { accessibilityLabel: string; lines?: number };

const lineHeight = 22;
const padding = 11;

/**
 * A multi-line text field in the app's card style that grows with its text (the reported content size
 * includes the padding; +2 is the border); `lines` sets the resting height.
 */
export function Field({ lines = 3, onContentSizeChange, ...props }: FieldProps) {
  const [contentHeight, setContentHeight] = useState(0);
  const minHeight = lineHeight * lines + padding * 2 + 2;
  return (
    <TextInput multiline placeholderTextColor={theme.muted} textAlignVertical="top"
      onContentSizeChange={event => {
        setContentHeight(event.nativeEvent.contentSize.height);
        onContentSizeChange?.(event);
      }}
      style={[styles.text, {
        borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: padding,
        backgroundColor: theme.background, lineHeight, height: Math.max(minHeight, Math.ceil(contentHeight) + 2),
      }]} {...props} />
  );
}
