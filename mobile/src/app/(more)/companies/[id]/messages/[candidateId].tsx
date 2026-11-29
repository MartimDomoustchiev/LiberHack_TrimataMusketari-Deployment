import { useLocalSearchParams } from 'expo-router';
import { CompanyThread } from '@/features/company/CompanyThread';

/** An owner's conversation with one candidate about the company (website: src/app/companies/[id]/messages/[candidateId]). */
export default function OwnerThread() {
  const { id, candidateId } = useLocalSearchParams<{ id: string; candidateId: string }>();
  return <CompanyThread companyId={String(id ?? '')} candidateId={String(candidateId ?? '')} />;
}
