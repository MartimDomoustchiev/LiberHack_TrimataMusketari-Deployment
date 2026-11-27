import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { Action } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { CATEGORIES, CITIES, WORKPLACES, type Filters } from './listings';
import { cityName, strings } from './strings';
import { Chip, Option, Sheet, ui } from './ui';

type Menu = 'category' | 'city' | 'workplace' | 'schedule';

/** The board's filter chips; field, city, workplace and schedule open bottom sheets. */
export function BoardFilters({ filters: f, patch }: { filters: Filters; patch: (value: Partial<Filters>) => void }) {
  const { language } = useApp();
  const s = useFeatureStrings(strings);
  const [menu, setMenu] = useState<Menu>();
  const [city, setCity] = useState('');
  const close = () => setMenu(undefined);
  function choose(value: Partial<Filters>) {
    patch(value);
    close();
  }
  function open(next: Menu) {
    setCity(f.city);
    setMenu(next);
  }
  const scheduleLabel = f.part === f.full
    ? s.scheduleLabel
    : s.schedule[f.part ? 'part_time' : 'full_time'];
  const titles: Record<Menu, string> = {
    category: s.category, city: s.city, workplace: s.workplaceLabel, schedule: s.scheduleLabel,
  };

  return <>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
      <Chip menu label={f.category ? s.categories[f.category] : s.category} active={!!f.category}
        accessibilityLabel={`${s.category}: ${f.category ? s.categories[f.category] : s.allCategories}`}
        onPress={() => open('category')} />
      <Chip menu label={f.city ? cityName(language, f.city) : s.city} active={!!f.city}
        accessibilityLabel={`${s.city}: ${f.city ? cityName(language, f.city) : s.anywhere}`}
        onPress={() => open('city')} />
      <Chip menu label={f.workplace ? s.workplace[f.workplace] : s.workplaceLabel} active={!!f.workplace}
        accessibilityLabel={`${s.workplaceLabel}: ${f.workplace ? s.workplace[f.workplace] : s.anyWorkplace}`}
        onPress={() => open('workplace')} />
      <Chip label={s.paid} active={f.paid} onPress={() => patch({ paid: !f.paid })} />
      <Chip label={s.summer} active={f.summer} onPress={() => patch({ summer: !f.summer })} />
      <Chip menu label={scheduleLabel} active={f.part !== f.full}
        accessibilityLabel={`${s.scheduleLabel}: ${f.part === f.full ? s.anySchedule : scheduleLabel}`}
        onPress={() => open('schedule')} />
    </ScrollView>

    {menu && <Sheet title={titles[menu]} onClose={close}
      footer={menu === 'schedule' ? <Action label={s.done} onPress={close} /> : undefined}>
      {menu === 'category' && <>
        <Option label={s.allCategories} selected={!f.category} onPress={() => choose({ category: '' })} />
        {CATEGORIES.map(category => <Option key={category} label={s.categories[category]}
          selected={f.category === category} onPress={() => choose({ category })} />)}
      </>}
      {menu === 'city' && <>
        <View style={{ gap: 8, paddingBottom: 8 }}>
          <TextInput value={city} onChangeText={setCity} maxLength={60} accessibilityLabel={s.city}
            placeholder={s.cityPh} placeholderTextColor={theme.muted} style={ui.input}
            returnKeyType="search" onSubmitEditing={() => choose({ city: city.trim() })} />
          {!!city.trim() && city.trim() !== f.city &&
            <Action label={s.useCity} onPress={() => choose({ city: city.trim() })} />}
        </View>
        <Option label={s.anywhere} selected={!f.city} onPress={() => choose({ city: '' })} />
        {CITIES.map(value => <Option key={value} label={cityName(language, value)} selected={f.city === value}
          onPress={() => choose({ city: value })} />)}
      </>}
      {menu === 'workplace' && <>
        <Option label={s.anyWorkplace} selected={!f.workplace} onPress={() => choose({ workplace: '' })} />
        {WORKPLACES.map(workplace => <Option key={workplace} label={s.workplace[workplace]}
          selected={f.workplace === workplace} onPress={() => choose({ workplace })} />)}
      </>}
      {menu === 'schedule' && <>
        <Option multiple label={s.schedule.part_time} selected={f.part} onPress={() => patch({ part: !f.part })} />
        <Option multiple label={s.schedule.full_time} selected={f.full} onPress={() => patch({ full: !f.full })} />
      </>}
    </Sheet>}
  </>;
}
