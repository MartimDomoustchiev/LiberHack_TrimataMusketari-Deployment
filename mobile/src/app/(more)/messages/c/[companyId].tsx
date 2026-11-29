import { useLocalSearchParams } from 'expo-router';
import { CompanyThread } from '@/features/company/CompanyThread';

/** A candidate's conversation with a company (website: src/app/messages/c/[companyId]/page.tsx). */
export default function CandidateThread() {
  const { companyId } = useLocalSearchParams<{ companyId: string }>();
  return <CompanyThread companyId={String(companyId ?? '')} />;
}
