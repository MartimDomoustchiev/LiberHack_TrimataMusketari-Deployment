import { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '@/lib/app-context';
import { externalJobCities, FILTER_SITES, REMOTE_PLACE, type ExternalJobFilters } from './external-filters';
import type { ExternalJobCard } from './other-sites';
import { otherSitesStrings } from './strings';
import { Chip, Option, Sheet, ui } from './ui';

export function ExternalFilterChips({ cards, filters, change }: {
  cards: ExternalJobCard[];
  filters: ExternalJobFilters;
  change: (next: ExternalJobFilters) => void;
}) {
  const { language } = useApp();
  const s = otherSitesStrings[language];
  const [menu, setMenu] = useState<keyof ExternalJobFilters>();
  const cities = externalJobCities(cards, language);
  const groups = {
    site: { title: s.site, options: [{ value: '', label: s.allSites }, ...FILTER_SITES] },
    place: { title: s.place, options: [
      { value: '', label: s.anywhere },
      { value: REMOTE_PLACE, label: s.remote },
      ...cities,
    ] },
    days: { title: s.days, options: [
      { value: '' as const, label: s.anyDate },
      { value: '7' as const, label: s.days7 },
      { value: '30' as const, label: s.days30 },
    ] },
    sort: { title: s.sort, options: [
      { value: 'match' as const, label: s.match },
      { value: 'newest' as const, label: s.newest },
    ] },
  };

  return <>
    <View style={ui.wrap} accessibilityLabel={s.filters}>
      {(['site', 'place', 'days', 'sort'] as const).map(key => {
        const group = groups[key];
        const active = !!filters[key] && filters[key] !== 'match';
        const selected = group.options.find(option => option.value === filters[key])?.label ?? group.title;
        return <Chip key={key} label={active ? selected : group.title} active={active} menu
          accessibilityLabel={`${group.title}, ${selected}`} onPress={() => setMenu(key)} />;
      })}
    </View>
    {menu && <Sheet title={groups[menu].title} onClose={() => setMenu(undefined)}>
      {groups[menu].options.map(({ value, label }) => <Option key={value} label={label}
        selected={value === filters[menu]} onPress={() => {
          change({ ...filters, [menu]: value });
          setMenu(undefined);
        }} />)}
    </Sheet>}
  </>;
}
