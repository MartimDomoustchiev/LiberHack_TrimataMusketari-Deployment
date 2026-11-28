import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

export default function MessagesRedirect() {
  useFocusEffect(useCallback(() => {
    router.dismissTo({ pathname: '/people', params: { section: 'messages' } });
  }, []));
  return null;
}
