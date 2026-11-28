import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

export default function NetworkRedirect() {
  const { tab } = useLocalSearchParams<{ tab?: string | string[] }>();
  const networkTab = typeof tab === 'string' ? tab : undefined;
  useFocusEffect(useCallback(() => {
    router.dismissTo({ pathname: '/people', params: { section: 'network', tab: networkTab } });
  }, [networkTab]));
  return null;
}
