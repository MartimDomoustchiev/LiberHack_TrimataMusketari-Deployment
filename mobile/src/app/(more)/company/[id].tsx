import { useLocalSearchParams } from 'expo-router';
import { ListingForm } from '@/features/company/ListingForm';

export default function EditListing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ListingForm id={typeof id === 'string' ? id : undefined} />;
}
